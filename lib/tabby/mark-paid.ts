import "server-only";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activity-log";
import {
  isGatewayPaymentAlreadyRecorded,
  recordPaymentTransaction,
} from "@/lib/payment-transaction";
import { sendAdminEmailForNewBooking } from "@/lib/booking-received-notification";
import { sendBookingInvoiceEmailAfterPayment } from "@/lib/booking-invoice-email";
import { sendNewBookingNotificationEmails } from "@/lib/booking-notification-email";
import { sendBookingCompletionWhatsAppAfterPayment } from "@/lib/evolution-whatsapp";
import { fetchTabbyPayment, captureTabbyPayment, type TabbyPayment } from "@/lib/tabby/client";

/** يستخرج رقم الحجز من referenceId بصيغة booking-{id}-{ts}. */
export function bookingIdFromTabbyReference(ref: string | null): number | null {
  const m = /^booking-(\d+)-\d+$/.exec(ref ?? "");
  if (!m) return null;
  const id = Number(m[1]);
  return Number.isInteger(id) && id >= 1 ? id : null;
}

/** وقت إنشاء الجلسة بالمللي ثانية، من نفس المرجع booking-{id}-{ts}. */
function sessionStartedAtFromTabbyReference(ref: string | null): number | null {
  const m = /^booking-\d+-(\d+)$/.exec(ref ?? "");
  return m ? Number(m[1]) : null;
}

/** الطلب مدفوع أو مصرح به لدى تابي بعملة صحيحة. */
export function isTabbyPaymentAuthorized(payment: TabbyPayment): boolean {
  const status = payment.status.trim().toUpperCase();
  return (
    (status === "AUTHORIZED" || status === "CLOSED") &&
    payment.currency.trim().toUpperCase() === "SAR" &&
    payment.amount > 0
  );
}

/**
 * يعلّم الحجز مدفوعاً من طلب تابي مؤكَّد (تم جلبه خادم‑لخادم).
 * التحديث idempotent (compare-and-swap).
 */
export async function markBookingPaidFromTabbyPayment(
  bookingId: number,
  payment: TabbyPayment,
  source: "webhook" | "reconcile",
): Promise<{ updated: boolean }> {
  // إدراج سطر الدفعة الأولى في دفتر الأستاذ ذرّياً مع تحديث الحجز.
  const applied = await prisma.$transaction(async (tx) => {
    const updated = await tx.bookingRequest.updateMany({
      where: {
        id: bookingId,
        kind: "DIRECT",
        // حالات ما بعد الاسترداد مستثناة عمداً: البوابة تُطلق إشعاراً عند الاسترداد
        // أيضاً، والدفعة تبقى لديها `CLOSED`/`Paid` — فكان `not: "PAID"` وحده يمرّر
        // ذلك الإشعار فيُعاد تعليم الحجز مدفوعاً بسطر دفتر مكرر ورسالة تأكيد للعميل
        // بعد استرداده (حدث فعلاً على الحجز #244).
        paymentStatus: { notIn: ["PAID", "REFUNDED", "PARTIAL_REFUND", "NO_REFUND"] },
      },
      data: {
        paymentStatus: "PAID",
        paidAt: new Date(),
        paidAmountSar: payment.amount,
        paymentGatewayRef: payment.id,
        balanceDueAtBranchSar: null,
        paymentMethod: "TABBY",
      },
    });
    if (updated.count === 0) return false;
    await recordPaymentTransaction(
      {
        bookingId,
        kind: "INITIAL_PAYMENT",
        amountSar: payment.amount,
        method: "TABBY",
        actorKind: "GATEWAY",
        actorName: `تابي (${source === "webhook" ? "إشعار" : "مصالحة"})`,
        gatewayRef: payment.id,
        sessionRef: payment.orderReferenceId || payment.id,
      },
      tx,
    );
    return true;
  });

  if (!applied) return { updated: false };

  await logActivity({
    kind: "BOOKING_PAYMENT",
    path: `/fleet/payment/${bookingId}`,
    actorLabel: `بوابة تابي (${source === "webhook" ? "إشعار" : "مصالحة"}) — دفعة ${payment.amount} ر.س (${payment.id})`,
  });

  // غير مُنتظَرة عمداً: تابي بتشترط رد سريع على الـwebhook (200)، وإرسال ٤ إشعارات
  // بالتتابع كان ممكن يأخّر الرد. الحجز اتحدّث فعلاً فوق (transaction) قبل هنا.
  void sendBookingInvoiceEmailAfterPayment(bookingId).catch((e) =>
    console.error(`[tabby-${source}] invoice email:`, e),
  );
  void sendAdminEmailForNewBooking(bookingId).catch((e) =>
    console.error(`[tabby-${source}] admin email:`, e),
  );
  void sendNewBookingNotificationEmails(bookingId).catch((e) =>
    console.error(`[tabby-${source}] staff notification email:`, e),
  );
  void sendBookingCompletionWhatsAppAfterPayment(bookingId).catch((e) =>
    console.error(`[tabby-${source}] whatsapp:`, e),
  );

  return { updated: true };
}

/**
 * دفعة رصيد (فرق تمديد) عبر تابي لحجز مدفوع سابقاً.
 */
export async function markBookingBalancePaidFromTabbyPayment(
  bookingId: number,
  payment: TabbyPayment,
  source: "webhook" | "reconcile",
): Promise<{ updated: boolean }> {
  const row = await prisma.bookingRequest.findUnique({
    where: { id: bookingId },
    select: {
      paymentStatus: true,
      paidAt: true,
      paidAmountSar: true,
      balanceDueAtBranchSar: true,
      paymentSessionRef: true,
      paymentGatewayRef: true,
    },
  });
  if (!row) return { updated: false };
  if (row.paymentStatus.trim().toUpperCase() !== "PAID") return { updated: false };
  const balance = row.balanceDueAtBranchSar ?? 0;
  if (balance <= 0) return { updated: false };

  // إنشاء جلسة الفرق يكتب معرّفها في `paymentGatewayRef` قبل الدفع، فمطابقته هنا لا
  // تعني أن الدفعة سُجِّلت. جلسة بدأت بعد سداد الحجز لا يمكن أن تكون دفعته الأولى،
  // فيُكتفى لها بدفتر الأستاذ؛ وما قبله يبقى محمياً بالعمود (حجوزات بلا سطر دفتر).
  const sessionStartedAt = sessionStartedAtFromTabbyReference(payment.orderReferenceId);
  const isBalanceSession =
    row.paidAt != null && sessionStartedAt != null && sessionStartedAt > row.paidAt.getTime();
  const legacyGatewayRef = isBalanceSession ? null : row.paymentGatewayRef;

  const newBalance = Math.max(0, Math.round((balance - payment.amount) * 100) / 100);
  const applied = await prisma.$transaction(async (tx) => {
    // دفعة تابي واحدة = دفعة واحدة فقط — لا تُسجَّل الدفعة الأولى مرة ثانية كسداد فرق.
    if (await isGatewayPaymentAlreadyRecorded(bookingId, payment.id, legacyGatewayRef, tx)) {
      console.warn(
        `[tabby-${source}] booking ${bookingId}: payment ${payment.id} already recorded — skipped duplicate balance payment`,
      );
      return false;
    }
    const updated = await tx.bookingRequest.updateMany({
      where: {
        id: bookingId,
        paymentStatus: "PAID",
        balanceDueAtBranchSar: row.balanceDueAtBranchSar,
      },
      data: {
        paidAmountSar: (row.paidAmountSar ?? 0) + payment.amount,
        balanceDueAtBranchSar: newBalance > 0 ? newBalance : null,
        ...(row.paymentGatewayRef ? {} : { paymentGatewayRef: payment.id }),
      },
    });
    if (updated.count === 0) return false;
    await recordPaymentTransaction(
      {
        bookingId,
        kind: "BALANCE_PAYMENT",
        amountSar: payment.amount,
        method: "TABBY",
        actorKind: "GATEWAY",
        actorName: `تابي (${source === "webhook" ? "إشعار" : "مصالحة"})`,
        gatewayRef: payment.id,
        sessionRef: payment.orderReferenceId || payment.id,
        notes: "سداد فرق تمديد",
      },
      tx,
    );
    return true;
  });
  if (!applied) return { updated: false };

  await logActivity({
    kind: "BOOKING_PAYMENT",
    path: `/fleet/payment/${bookingId}`,
    actorLabel: `بوابة تابي (${source === "webhook" ? "إشعار" : "مصالحة"}) — دفعة فرق تمديد ${payment.amount} ر.س (${payment.id})`,
  });
  return { updated: true };
}

/**
 * يحصّل دفعة `AUTHORIZED` ويُرجعها بعد التأكد أنها صارت `CLOSED` لدى تابي.
 * يرمي خطأً إن لم يتأكد التحصيل، فلا يُسجَّل حجز مدفوعاً ومبلغه لم يُحصَّل.
 */
async function captureAuthorizedTabbyPayment(
  bookingId: number,
  payment: TabbyPayment,
  source: "webhook" | "reconcile",
): Promise<TabbyPayment> {
  try {
    const res = await captureTabbyPayment({
      paymentId: payment.id,
      amountSar: payment.amount,
      referenceId: `capture-${bookingId}`,
    });
    if (res.status === "CLOSED") return { ...payment, status: "CLOSED" };
  } catch (e) {
    console.error(`[tabby-${source}] capture failed:`, e);
  }

  // فشل الطلب لا يعني فشل التحصيل: قد ينقطع الرد بعد التنفيذ، أو يسبقنا إشعار
  // متزامن. لذلك تُسأل تابي عن الحالة الفعلية قبل الحكم.
  const fresh = await fetchTabbyPayment(payment.id);
  if (fresh.status !== "CLOSED") {
    throw new Error(
      `Tabby capture not confirmed: booking ${bookingId}, payment ${payment.id}, status ${fresh.status}`,
    );
  }
  return fresh;
}

/**
 * يطبّق طلب تابي مؤكَّداً على الحجز حسب حالته.
 * يرمي خطأً إن تعذّر التحصيل — الحجز يبقى كما هو حتى تنجح محاولة لاحقة.
 */
export async function applyAuthorizedTabbyPaymentToBooking(
  bookingId: number,
  payment: TabbyPayment,
  source: "webhook" | "reconcile",
): Promise<{ updated: boolean }> {
  // إذا كان المبلغ AUTHORIZED، نقوم بعمل capture له أولاً
  const captured =
    payment.status === "AUTHORIZED"
      ? await captureAuthorizedTabbyPayment(bookingId, payment, source)
      : payment;

  const row = await prisma.bookingRequest.findUnique({
    where: { id: bookingId },
    select: { paymentStatus: true },
  });
  if (!row) return { updated: false };
  if (row.paymentStatus.trim().toUpperCase() === "PAID") {
    return markBookingBalancePaidFromTabbyPayment(bookingId, captured, source);
  }
  return markBookingPaidFromTabbyPayment(bookingId, captured, source);
}

/**
 * مصالحة عند عودة العميل من صفحة تابي — تغطي تأخّر الـ webhook أو تعطّله.
 * يُستعلم بـ `paymentGatewayRef` (معرّف الدفعة لدى تابي) لا بـ `paymentSessionRef`:
 * الأخير مرجعنا نحن، وتابي لا تجلب الدفعة به.
 */
export async function reconcilePendingTabbyPaymentById(
  bookingRequestId: number,
): Promise<boolean> {
  try {
    const { isTabbyConfigured } = await import("@/lib/tabby/client");
    if (!isTabbyConfigured()) return false;

    const booking = await prisma.bookingRequest.findUnique({
      where: { id: bookingRequestId },
      select: {
        paymentStatus: true,
        paymentMethod: true,
        paymentGatewayRef: true,
        balanceDueAtBranchSar: true,
      },
    });
    if (!booking?.paymentGatewayRef) return false;
    // `paymentGatewayRef` عمود مشترك بين البوابات — لا تُسأل تابي عن معرّف بوابة أخرى.
    if ((booking.paymentMethod ?? "").trim().toUpperCase() !== "TABBY") return false;

    const ps = booking.paymentStatus.trim().toUpperCase();
    const awaitingFirstPayment = ps === "PENDING";
    const awaitingBalancePayment = ps === "PAID" && (booking.balanceDueAtBranchSar ?? 0) > 0;
    if (!awaitingFirstPayment && !awaitingBalancePayment) return false;

    const payment = await fetchTabbyPayment(booking.paymentGatewayRef);
    if (!isTabbyPaymentAuthorized(payment)) return false;
    // نفس حارسَي الـ webhook: الدفعة تخص هذا الحجز، ولم يُسترد منها شيء.
    if (bookingIdFromTabbyReference(payment.orderReferenceId) !== bookingRequestId) return false;
    if (payment.refundedAmount > 0) return false;
    const res = await applyAuthorizedTabbyPaymentToBooking(bookingRequestId, payment, "reconcile");
    return res.updated;
  } catch (e) {
    console.error("[tabby-reconcile] failed:", e);
    return false;
  }
}
