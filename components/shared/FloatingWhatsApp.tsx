"use client";

import { usePathname } from "next/navigation";
import { useLocale } from "next-intl";
import { useSiteBranding } from "@/components/shared/SiteBrandingProvider";
import { SOCIAL_ICONS } from "@/components/home/SiteFooter";
import { whatsAppDigits } from "@/lib/social-links";

const DEFAULT_TEXT: Record<"ar" | "en", string> = {
  ar: "السلام عليكم، أرغب بالاستفسار عن خدمة تأجير السيارات",
  en: "Hello, I'd like to inquire about your car rental service",
};

/** صفحات فيها شريط ثابت أسفل الشاشة (إتمام الحجز والدفع) — نخفي الزر عشان ما يغطيه. */
const HIDDEN_PATH_RE = /\/fleet\/(checkout|payment)(\/|$)/;

/**
 * يحوّل المدخل (رقم فقط أو رابط wa.me/api.whatsapp.com) إلى رابط واتساب صالح،
 * ويضيف نص افتراضي للرسالة لو الرابط ما فيهوش `text`. أي رابط من نطاق تاني بيتهمل.
 */
function buildWhatsAppHref(raw: string, locale: "ar" | "en"): string | null {
  const value = raw.trim();
  if (!value) return null;

  let url: URL;
  const digits = whatsAppDigits(value);
  if (digits) {
    url = new URL(`https://wa.me/${digits}`);
  } else {
    try {
      url = new URL(value);
    } catch {
      return null;
    }
  }

  const isWhatsApp =
    url.protocol === "https:" && (url.hostname === "wa.me" || url.hostname === "api.whatsapp.com");
  if (!isWhatsApp) return null;

  if (!url.searchParams.has("text")) {
    url.searchParams.set("text", DEFAULT_TEXT[locale]);
  }
  return url.toString();
}

/**
 * زر واتساب عائم في الموقع العام. الرقم والتفعيل من لوحة الأدمن ← «روابط التواصل الاجتماعي»
 * ← واتساب (بيقبل رقم زي 9665xxxxxxxx أو رابط wa.me). لو معطّل أو فاضي الزر مش بيظهر.
 * ضغطته بتتسجّل في GoWeb كنوع whatsapp عن طريق GowebClickTracker (بيلقط روابط wa.me).
 */
export function FloatingWhatsApp() {
  const branding = useSiteBranding();
  const pathname = usePathname() ?? "";
  const locale = useLocale() === "en" ? "en" : "ar";

  const item = (branding.socialLinks ?? []).find((s) => s.platform === "whatsapp");
  if (!item?.enabled || HIDDEN_PATH_RE.test(pathname)) return null;

  const href = buildWhatsAppHref(item.url, locale);
  if (!href) return null;

  const Icon = SOCIAL_ICONS.whatsapp;
  const label = locale === "en" ? "Chat with us on WhatsApp" : "تواصل معنا عبر واتساب";

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      className="fixed bottom-5 end-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-[0_12px_30px_-8px_rgba(37,211,102,0.7)] ring-1 ring-white/20 transition-transform hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366] sm:bottom-7 sm:end-6"
    >
      <Icon className="h-7 w-7" />
    </a>
  );
}
