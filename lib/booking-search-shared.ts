import { computeBookingDays } from "@/lib/booking-days";
import { formatDailyBookingDurationFromIso } from "@/lib/booking-duration-display";
import { parseHmToMinutes } from "@/lib/branch-opening-hours";

export type RentalTab = "daily" | "weekly" | "monthly" | "monthly_packages";

/** لا يوجد سعر أسبوعي مستقل — تبويب «أسبوعي» يُسعَّر كإجمالي 7 أيام بالسعر اليومي. */
export const WEEKLY_TAB_DAYS = 7;
export type ModeTab = "pickup" | "delivery";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** قيمة حقول `datetime-local` بالتوقيت المحلي */
export function toDatetimeLocalValue(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function addLocalDays(base: Date, days: number): Date {
  const d = new Date(base.getTime());
  d.setDate(d.getDate() + days);
  return d;
}

/** شهر تقويمي كامل؛ إن لم يوجد نفس يوم الشهر يُضبط على آخر يوم الشهر السابق */
export function addLocalCalendarMonths(base: Date, months: number): Date {
  const d = new Date(base.getTime());
  const day = d.getDate();
  d.setMonth(d.getMonth() + months);
  if (d.getDate() !== day) {
    d.setDate(0);
  }
  return d;
}

export function computeAutoDropoff(pickup: Date, rental: RentalTab): Date | null {
  if (rental === "weekly") return addLocalDays(pickup, 7);
  if (rental === "monthly" || rental === "monthly_packages") {
    return addLocalCalendarMonths(pickup, 1);
  }
  return null;
}

export function validateRentalMinDays(rental: RentalTab, days: number): string | null {
  if (rental === "weekly" && days < 7) {
    return "نوع الأسبوعي يتطلّب مدة لا تقل عن 7 أيام بين الاستلام والتسليم.";
  }
  if (rental === "monthly_packages" && days < 28) {
    return "الباقات الشهرية تتطلّب مدة لا تقل عن 28 يوماً بين الاستلام والتسليم.";
  }
  if (rental === "monthly" && days < 28) {
    return "نوع الشهري يتطلّب مدة لا تقل عن 28 يوماً بين الاستلام والتسليم.";
  }
  return null;
}

export function computeDaysPreview(pickupDt: string, dropoffDt: string): number | null {
  if (!pickupDt || !dropoffDt) return null;
  const p = new Date(pickupDt);
  const d = new Date(dropoffDt);
  if (Number.isNaN(p.getTime()) || Number.isNaN(d.getTime())) return null;
  return computeBookingDays(p, d);
}

/** معاينة مدة الحجز اليومي: «3 أيام» أو «3 أيام + 2 ساعات». */
export function computeDailyDurationPreview(
  pickupDt: string,
  dropoffDt: string,
): string | null {
  return formatDailyBookingDurationFromIso(pickupDt, dropoffDt);
}

/** مقطع مساعدة تحت عنوان «تاريخ التسليم» في نماذج البحث */
export function rentalDropoffHint(rental: RentalTab): string | undefined {
  if (rental === "weekly") return "";
  if (rental === "monthly") return "";
  if (rental === "monthly_packages") {
    return "الباقات من 3 أشهر فما فوق؛ نهاية البحث تُحسب من يوم البداية والمدة التي اخترتها.";
  }
  return undefined;
}

/** عرض تواريخ الـ widget: YYYY-MM-DD → DD-MM-YY */
export function formatYmdAsDdMmYy(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return "";
  const [, y, mo, d] = m;
  return `${d}-${mo}-${y.slice(-2)}`;
}

/** من قيمة `datetime-local` (YYYY-MM-DDTHH:mm) → DD-MM-YY • HH:mm */
export function formatDatetimeLocalAsDdMmYyTime(isoLocal: string): string {
  const t = isoLocal.trim();
  if (t.length < 10) return "";
  const ddmmyy = formatYmdAsDdMmYy(t.slice(0, 10));
  if (!ddmmyy) return "";
  const ti = t.indexOf("T");
  if (ti === -1) return ddmmyy;
  const timePart = t.slice(ti + 1, ti + 6);
  if (timePart.length < 5) return ddmmyy;
  return `${ddmmyy} • ${timePart}`;
}

/** يُفسَّر DD-MM-YY أو DD-MM-YYYY (أو بشرطة مائلة) → YYYY-MM-DD */
export function parseDdMmYyToYmd(text: string): string | null {
  const cleaned = text.trim().replace(/\//g, "-").replace(/\s+/g, "");
  const m = /^(\d{1,2})-(\d{1,2})-(\d{2}|\d{4})$/.exec(cleaned);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  let year = Number(m[3]);
  if (m[3].length === 2) year += 2000;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const cal = new Date(year, month - 1, day);
  if (cal.getFullYear() !== year || cal.getMonth() !== month - 1 || cal.getDate() !== day) {
    return null;
  }
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

/**
 * يضيف الشرطات تلقائياً أثناء كتابة تاريخ DD-MM-YY: كيبورد الأرقام على الآيفون بلا
 * شرطة، فكان من يكتب `010130` يُرفض عند التأكيد. يقبل الأرقام العربية و`/` و`.`،
 * ولا يعيد إضافة الشرطة أثناء الحذف حتى لا يعلق المؤشر عندها.
 */
export function maskDdMmYyInput(raw: string, previous = ""): string {
  const v = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[/.\s]/g, "-")
    .replace(/[^\d-]/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-/, "");
  if (v.length < previous.length && previous.startsWith(v)) return v;

  const digitsOnly = /^(\d{2})(\d{0,2})(\d{0,4})\d*$/.exec(v);
  if (digitsOnly) {
    const [, day, month, year] = digitsOnly;
    return month.length === 2 ? `${day}-${month}-${year}` : `${day}-${month}`;
  }
  const dayThenMonth = /^(\d{1,2})-(\d{2})(\d{0,4})\d*$/.exec(v);
  if (dayThenMonth) return `${dayThenMonth[1]}-${dayThenMonth[2]}-${dayThenMonth[3]}`;
  return v.replace(/^(\d{1,2}-\d{1,2}-\d{4}).*$/, "$1");
}

/** خطوة منتقي الوقت بالدقائق — تُستخدم في TimePickerPopover وفي ضبط وقت التسليم. */
export const TIME_SLOT_STEP_MINUTES = 30;

/**
 * أول سلوت بعد `hm` — لدفع وقت التسليم للأمام عندما يقع في نفس يوم الاستلام
 * وبنفس وقته أو قبله. يُرجع null إن لم يبقَ سلوت في نفس اليوم.
 */
export function nextTimeSlotAfter(hm: string): string | null {
  const minutes = parseHmToMinutes(hm);
  if (minutes == null) return null;
  const next =
    (Math.floor(minutes / TIME_SLOT_STEP_MINUTES) + 1) * TIME_SLOT_STEP_MINUTES;
  if (next > 24 * 60 - TIME_SLOT_STEP_MINUTES) return null;
  return `${pad2(Math.floor(next / 60))}:${pad2(next % 60)}`;
}

/**
 * وقت التسليم بعد منع تطابقه مع وقت الاستلام (أو سبقه) في نفس اليوم.
 * يُعاد كما هو إذا اختلف اليوم أو كان الوقت لاحقاً فعلاً.
 */
export function resolveDropoffTimeHm(
  pickupYmd: string,
  dropoffYmd: string,
  pickupHm: string,
  dropoffHm: string,
): string {
  if (!pickupYmd || !dropoffYmd || pickupYmd !== dropoffYmd) return dropoffHm;
  const p = parseHmToMinutes(pickupHm);
  const d = parseHmToMinutes(dropoffHm);
  if (p == null || d == null || d > p) return dropoffHm;
  return nextTimeSlotAfter(pickupHm) ?? dropoffHm;
}

/** يدمج تاريخ YYYY-MM-DD ووقت HH:mm (من حقل time) لقيمة نفس شكل `datetime-local` */
export function composeDatetimeLocal(ymd: string, hm: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const tm = /^(\d{1,2}):(\d{2})$/.exec(hm.trim());
  if (!tm) return null;
  const hh = Number(tm[1]);
  const mm = Number(tm[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return `${ymd}T${pad2(hh)}:${pad2(mm)}`;
}

/** لمزامنة حقول العرض من قيمة datetime-local داخلية */
export function draftFromDatetimeLocal(iso: string): { dateDdMmYy: string; hm: string } {
  if (!iso || iso.length < 10) return { dateDdMmYy: "", hm: "09:00" };
  const ymd = iso.slice(0, 10);
  const hm = iso.includes("T") && iso.length >= 16 ? iso.slice(11, 16) : "09:00";
  const dateDdMmYy = formatYmdAsDdMmYy(ymd);
  return { dateDdMmYy: dateDdMmYy || "", hm };
}
