import "server-only";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { recordPaymentTransaction } from "@/lib/payment-transaction";
import { fetchTabbyPayment, refundTabbyPayment, type TabbyPayment } from "@/lib/tabby/client";

/**
 * استرداد مبلغ من دفعات تابي الخاصة بحجز.
 *
 * الحجز قد يحمل أكثر من دفعة (الأولى + فرق تمديد)، بينما `paymentGatewayRef` خانة
 * واحدة تحمل **آخر** جلسة، حتى لو لم تُدفع. لذلك تُقرأ الدفعات من دفتر الأستاذ،
 * ويُؤخذ المتاح في كل دفعة من تابي مباشرةً. دفعة واحدة تكفي المبلغ تُستخدم وحدها،
 * وإلا يُوزَّع على الدفعات من الأقدم للأحدث.
 */

export type TabbyBookingRefundResult =
  | { ok: true; externalRef: string }
  | { ok: false; error: string };

/** سعة أعمدة مرجع الاسترداد في قاعدة البيانات. */
const EXTERNAL_REF_MAX = 128;

/** يميّز سطر الاسترداد غير المكتمل في الدفتر — وجوده يوقف أي استرداد إلكتروني لاحق. */
const INCOMPLETE_REFUND_ACTOR = "تابي (استرداد غير مكتمل)";

/** المقارنة والتوزيع بالهللة (عدد صحيح) — لا كسور عائمة في توزيع المال. */
const toHalalas = (sar: number) => Math.round(sar * 100);
const toSar = (halalas: number) => halalas / 100;

async function tabbyPaymentIdsForBooking(bookingId: number): Promise<string[]> {
  const rows = await prisma.paymentTransaction.findMany({
    where: {
      bookingId,
      kind: { in: ["INITIAL_PAYMENT", "BALANCE_PAYMENT"] },
      method: "TABBY",
      gatewayRef: { not: null },
      status: { notIn: ["FAILED", "REVERSED"] },
    },
    orderBy: { id: "asc" },
    select: { gatewayRef: true },
  });
  const ids = [...new Set(rows.map((r) => r.gatewayRef?.trim()).filter((id): id is string => !!id))];
  if (ids.length > 0) return ids;

  // حجوزات بلا سطر في الدفتر: لا مرجع لها إلا العمود.
  const booking = await prisma.bookingRequest.findUnique({
    where: { id: bookingId },
    select: { paymentGatewayRef: true },
  });
  const legacy = booking?.paymentGatewayRef?.trim();
  return legacy ? [legacy] : [];
}

/**
 * يسترد من دفعة واحدة ويتأكد من النتيجة. فشل النداء لا يعني أن المال لم يتحرّك (قد
 * ينقطع الرد بعد التنفيذ)، فتُسأل تابي عن المسترد فعلياً قبل إعادة المحاولة —
 * والإعادة بنفس `reference_id` حتى لا يتكرر الاسترداد.
 */
async function refundOnePayment(args: {
  paymentId: string;
  halalas: number;
  refundedBeforeHalalas: number;
  referenceId: string;
}): Promise<string> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await refundTabbyPayment({
        paymentId: args.paymentId,
        amountSar: toSar(args.halalas),
        referenceId: args.referenceId,
      });
      return res.refundId;
    } catch (e) {
      lastError = e;
      console.error(`[tabby-refund] payment ${args.paymentId} attempt ${attempt} failed:`, e);
      const fresh = await fetchTabbyPayment(args.paymentId);
      if (toHalalas(fresh.refundedAmount) >= args.refundedBeforeHalalas + args.halalas) {
        return args.referenceId;
      }
    }
  }
  throw lastError;
}

function joinRefs(refs: string[]): string {
  const all = refs.join("+");
  if (all.length <= EXTERNAL_REF_MAX) return all;
  const suffix = `+${refs.length - 1}`;
  return refs[0].slice(0, EXTERNAL_REF_MAX - suffix.length) + suffix;
}

export async function refundTabbyBooking(
  bookingId: number,
  amountSar: number,
): Promise<TabbyBookingRefundResult> {
  const paymentIds = await tabbyPaymentIdsForBooking(bookingId);
  if (paymentIds.length === 0) {
    return { ok: false, error: "لا يوجد مرجع دفع من بوابة تابي لهذا الحجز." };
  }

  const incomplete = await prisma.paymentTransaction.findFirst({
    where: { bookingId, kind: "REFUND", status: "PENDING", actorName: INCOMPLETE_REFUND_ACTOR },
    select: { notes: true },
  });
  if (incomplete) {
    return {
      ok: false,
      error: incomplete.notes ?? "يوجد استرداد تابي غير مكتمل لهذا الحجز — أكمله من لوحة تابي.",
    };
  }

  const totalHalalas = toHalalas(amountSar);
  let payments: TabbyPayment[];
  try {
    payments = await Promise.all(paymentIds.map((id) => fetchTabbyPayment(id)));
  } catch (e) {
    console.error(`[tabby-refund] booking ${bookingId}: reading payments failed:`, e);
    return { ok: false, error: "تعذّر قراءة دفعات هذا الحجز من تابي. حاول لاحقاً." };
  }
  const refundable = payments
    // تابي لا تقبل الاسترداد إلا من دفعة محصَّلة (`CLOSED`).
    .filter((p) => p.status === "CLOSED")
    .map((p) => ({
      paymentId: p.id,
      refundedBeforeHalalas: toHalalas(p.refundedAmount),
      available: toHalalas(p.amount) - toHalalas(p.refundedAmount),
    }))
    .filter((p) => p.available > 0);

  // نداء واحد إن أمكن: لا احتمال لاسترداد نصف المبلغ.
  const single = refundable.find((p) => p.available >= totalHalalas);
  const plan: Array<{ paymentId: string; halalas: number; refundedBeforeHalalas: number }> = [];
  let left = totalHalalas;
  for (const p of single ? [single] : refundable) {
    const halalas = Math.min(left, p.available);
    if (halalas <= 0) break;
    plan.push({ paymentId: p.paymentId, halalas, refundedBeforeHalalas: p.refundedBeforeHalalas });
    left -= halalas;
  }

  // يُرفض قبل تحريك أي مال: استرداد جزء من المطلوب أسوأ من رفضه بوضوح.
  if (left > 0) {
    return {
      ok: false,
      error: `المتاح للاسترداد عبر تابي لهذا الحجز ${toSar(totalHalalas - left)} ر.س فقط، والمطلوب ${toSar(totalHalalas)} ر.س. استرد الباقي بوسيلة الدفع الأخرى وسجّله يدوياً.`,
    };
  }

  // المرجع فريد لكل عملية لا ثابت لكل حجز: الاسترداد الجزئي قد يتكرر، وتابي تعيد
  // الاسترداد القديم عند تكرار مرجعه فلا يصل المبلغ الجديد للعميل.
  const stamp = Date.now();
  const refs: string[] = [];
  let doneHalalas = 0;
  for (const part of plan) {
    try {
      refs.push(
        await refundOnePayment({
          ...part,
          referenceId: `refund-${bookingId}-${part.paymentId}-${stamp}`,
        }),
      );
      doneHalalas += part.halalas;
    } catch (e) {
      console.error(`[tabby-refund] booking ${bookingId}: payment ${part.paymentId} failed:`, e);
      if (doneHalalas === 0) {
        return {
          ok: false,
          error: "فشل تنفيذ الاسترداد عبر بوابة تابي. حاول لاحقاً أو تواصل مع الدعم.",
        };
      }
      // جزء من المال رجع فعلاً والمستدعي سيتراجع عن العملية. يُترك سطر PENDING في الدفتر
      // (خارج المجاميع) فيراه الموظف، ويمنع إعادة المحاولة من رد المبلغ نفسه مرتين.
      const detail =
        `استرداد تابي غير مكتمل: رجع للعميل ${toSar(doneHalalas)} ر.س من ${toSar(totalHalalas)} ر.س. ` +
        `أكمل الباقي من لوحة تابي ثم سجّل الاسترداد كاملاً يدوياً.`;
      try {
        await recordPaymentTransaction({
          bookingId,
          kind: "REFUND",
          status: "PENDING",
          amountSar: toSar(doneHalalas),
          method: "TABBY",
          actorKind: "GATEWAY",
          actorName: INCOMPLETE_REFUND_ACTOR,
          externalRef: joinRefs(refs),
          notes: detail,
        });
      } catch (err) {
        console.error(`[tabby-refund] booking ${bookingId}: recording incomplete refund failed:`, err);
      }
      await logActivity({
        kind: "BOOKING_REFUND",
        path: `/admin/bookings/${bookingId}/finance`,
        actorLabel: `بوابة تابي — استرداد غير مكتمل للحجز #${bookingId}`,
        detail,
      });
      return { ok: false, error: detail };
    }
  }

  return { ok: true, externalRef: joinRefs(refs) };
}
