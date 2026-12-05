import "server-only";

import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { BOOKING_EVENTS } from "@/lib/booking-audit";
import { sendGowebCheckoutOrder, sendGowebLead } from "@/lib/goweb-crm";
import { getStoredGowebSource } from "@/lib/goweb-source";

/**
 * إرسال الحجوزات إلى GoWeb كـ lead — مرة واحدة لكل حجز، لحظة ما الحجز «يستقر»
 * (نفس لحظة إيميل الموظفين: فوراً للاستفسارات والكاش، وبعد تأكيد الدفع للإلكتروني).
 *
 * بدون تغيير في قاعدة البيانات — كل الحالة في BookingLog:
 *  - GOWEB_SOURCE : مصدر الحملة (من كوكي _source) متسجّل لحظة إنشاء الحجز، لأن الدفع
 *                   الإلكتروني بيتأكد غالباً من webhook مفيهوش كوكيز الزائر.
 *  - GOWEB_SYNCED : علامة منع التكرار (بتتشال لو الإرسال فشل عشان نعيد المحاولة).
 */
const SOURCE_EVENT = BOOKING_EVENTS.GOWEB_SOURCE;
const SYNCED_EVENT = BOOKING_EVENTS.GOWEB_SYNCED;

/** يسجّل مصدر الحملة الحالي للزائر مع الحجز (لو فيه مصدر). لا يرمي أخطاء. */
export async function recordBookingGowebSource(bookingId: number): Promise<void> {
  try {
    const source = await getStoredGowebSource();
    if (!source) return;
    await prisma.bookingLog.create({
      data: { bookingId, event: SOURCE_EVENT, actorKind: "SYSTEM", actorName: "System", notes: source },
    });
  } catch (e) {
    console.error("[booking-crm-sync] تعذّر تسجيل مصدر الحجز", e);
  }
}

const CAR_TYPE_LABELS: Record<string, string> = {
  sedan: "سيدان",
  suv: "دفع رباعي",
  sports: "رياضية",
};

function paymentLabel(status: string, method: string | null): string {
  const s = status.trim().toUpperCase();
  if (s === "PAID") return "مدفوع";
  if (s === "PENDING") return method?.trim() ? "بانتظار الدفع" : "غير محدد";
  if (s === "REFUNDED") return "مسترد";
  return s;
}

function riyadhDate(d: Date): string {
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" });
}

/** best-effort بعد رد المستخدم، ولو خارج سياق طلب (سكريبت/مصالحة) يشتغل مباشرة. */
function runAfterResponse(fn: () => Promise<unknown>): void {
  try {
    after(fn);
  } catch {
    void fn().catch(() => undefined);
  }
}

async function claimSync(bookingId: number): Promise<boolean> {
  const existing = await prisma.bookingLog.findFirst({
    where: { bookingId, event: SYNCED_EVENT },
    select: { id: true },
  });
  if (existing) return false;
  await prisma.bookingLog.create({
    data: { bookingId, event: SYNCED_EVENT, actorKind: "SYSTEM", actorName: "System" },
  });
  return true;
}

async function runSync(bookingId: number): Promise<void> {
  const row = await prisma.bookingRequest.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      kind: true,
      fullName: true,
      phone: true,
      contactEmail: true,
      carType: true,
      carModel: { select: { name: true, brand: { select: { name: true } } } },
      pickupDate: true,
      numberOfDays: true,
      paymentStatus: true,
      paymentMethod: true,
      paidAmountSar: true,
      snapshotTotalAmountSar: true,
      pickupBranch: { select: { name: true } },
      returnBranch: { select: { name: true } },
    },
  });
  if (!row) return;

  const logs = await prisma.bookingLog.findMany({
    where: { bookingId, event: { in: ["BOOKING_CREATED", SOURCE_EVENT] } },
    select: { event: true, actorKind: true, notes: true },
  });
  // حجوزات الموظفين (مكتب/هاتف) مش leads تسويقية — نتخطاها.
  if (logs.some((l) => l.event === "BOOKING_CREATED" && l.actorKind === "ADMIN")) return;
  const sourceIdentifier = logs.find((l) => l.event === SOURCE_EVENT)?.notes ?? null;

  if (!(await claimSync(bookingId))) return;

  const kindLabel = row.kind === "DIRECT" ? "حجز مباشر" : "طلب استفسار";
  const car = row.carModel
    ? `${row.carModel.brand?.name ?? ""} ${row.carModel.name}`.trim()
    : CAR_TYPE_LABELS[row.carType] ?? row.carType;
  const branch = row.pickupBranch?.name?.trim() || row.returnBranch?.name?.trim() || "—";
  const pickup = riyadhDate(row.pickupDate);
  const amount = row.paidAmountSar ?? row.snapshotTotalAmountSar;
  const amountLabel = amount != null ? `${Math.round(amount * 100) / 100} ر.س` : "—";
  const pay = paymentLabel(row.paymentStatus, row.paymentMethod);

  const subject = `${kindLabel} #${row.id} — ${car} — ${branch} — ${pickup} (${row.numberOfDays} يوم) — ${amountLabel} — ${pay}`.slice(
    0,
    250,
  );
  const message = [
    `رقم الحجز: #${row.id}`,
    `النوع: ${kindLabel}`,
    `السيارة: ${car}`,
    `الفرع: ${branch}`,
    `تاريخ الاستلام: ${pickup}`,
    `المدة: ${row.numberOfDays} يوم`,
    `المبلغ: ${amountLabel}`,
    `حالة الدفع: ${pay}`,
  ].join("\n");

  // الدفع الكامل فقط → POST /checkout-order («حجز مدفوع» وعميل فعلي)؛ أي حاجة تانية → lead عادي عبر /order.
  // (GoWeb بيعتبر أي طلب paid مكتمل الدفع ومتبقّيه صفر حتى لو paid_amount أقل من amount، وبيرفع العميل لـ «فعلي».)
  const isPaid = row.paymentStatus.trim().toUpperCase() === "PAID";
  const total = row.snapshotTotalAmountSar ?? row.paidAmountSar;
  const paidAmount = row.paidAmountSar;
  const fullyPaid =
    isPaid && total != null && total > 0 && paidAmount != null && paidAmount >= total - 0.01;

  let ok: boolean;
  if (process.env.GOWEB_USE_CHECKOUT_ORDER === "1" && fullyPaid) {
    const result = await sendGowebCheckoutOrder({
      name: row.fullName,
      phone: row.phone,
      email: row.contactEmail,
      // reservation + amount/paid_amount → «حجز مدفوع» (بيظهر في جدول الحجوزات)؛ status=paid بيعمل طلب بدون سجل حجز.
      status: "reservation",
      amount: total,
      paidAmount,
      description: `${subject}\n${message}`,
      locale: "ar",
      sourceIdentifier,
    });
    ok = result.ok;
  } else {
    const partialNote =
      isPaid && !fullyPaid && paidAmount != null && total != null
        ? `\nالمدفوع: ${Math.round(paidAmount * 100) / 100} من ${Math.round(total * 100) / 100} ر.س (دفع جزئي)`
        : "";
    ok = await sendGowebLead({
      name: row.fullName,
      phone: row.phone,
      email: row.contactEmail,
      subject,
      message: message + partialNote,
      locale: "ar",
      sourceIdentifier,
    });
  }

  // فشل (GoWeb واقع، رقم غير سعودي...) → نشيل العلامة عشان محاولة لاحقة تقدر تعيد الإرسال.
  if (!ok) {
    await prisma.bookingLog.deleteMany({ where: { bookingId, event: SYNCED_EVENT } });
  }
}

/**
 * يبعت الحجز للـ CRM لو لسه ما اتبعتش. آمن للاستدعاء المتكرر (webhook + مصالحة صفحة الدفع)،
 * ولا يرمي أي خطأ — فشل الـ CRM ما يفشّلش الحجز.
 */
export function syncBookingToGoweb(bookingId: number): void {
  runAfterResponse(async () => {
    try {
      await runSync(bookingId);
    } catch (e) {
      console.error(`[booking-crm-sync] فشل مزامنة الحجز #${bookingId} مع GoWeb`, e);
    }
  });
}
