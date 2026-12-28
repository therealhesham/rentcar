"use client";

import { useState, useTransition, type FormEvent } from "react";
import {
  createPaymentLinkAction,
  type CreatePaymentLinkState,
} from "@/app/admin/payment-link-actions";
import {
  PAYMENT_LINK_DEFAULT_DAYS,
  PAYMENT_LINK_DESCRIPTION_MAX,
  PAYMENT_LINK_MAX_AMOUNT_SAR,
  PAYMENT_LINK_NAME_MAX,
  PAYMENT_LINK_VALID_DAYS,
} from "@/lib/payment-link-options";
import { CopyLinkButton } from "./CopyLinkButton";

const INPUT =
  "w-full rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-3 py-2.5 text-sm text-on-surface";
const LABEL = "mb-1.5 block text-sm font-bold text-on-surface";

function whatsappHref(r: Extract<CreatePaymentLinkState, { ok: true }>): string {
  const message =
    r.language === "en"
      ? `Hello ${r.customerName}, here is your payment link for SAR ${r.amountSar}:\n${r.url}`
      : `مرحباً ${r.customerName}، رابط دفع مبلغ ${r.amountSar} ر.س:\n${r.url}`;
  return `https://wa.me/${r.whatsappPhone ?? ""}?text=${encodeURIComponent(message)}`;
}

export function PaymentLinkForm() {
  const [result, setResult] = useState<CreatePaymentLinkState | null>(null);
  const [pending, startTransition] = useTransition();

  // onSubmit بدل action: الأخير يفرّغ الحقول بعد كل إرسال حتى عند الخطأ.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setResult(null);
    startTransition(async () => {
      let res: CreatePaymentLinkState;
      try {
        res = await createPaymentLinkAction(null, data);
      } catch {
        res = {
          ok: false,
          error: "انقطع الاتصال. حدّث الصفحة وراجع القائمة قبل إعادة المحاولة حتى لا يتكرر الرابط.",
        };
      }
      setResult(res);
      if (res.ok) form.reset();
    });
  }

  return (
    <div className="max-w-3xl space-y-5">
      <form method="post" onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="pl-amount" className={LABEL}>المبلغ (ر.س)</label>
          <input
            id="pl-amount"
            name="amountSar"
            type="number"
            inputMode="decimal"
            min="0.01"
            max={PAYMENT_LINK_MAX_AMOUNT_SAR}
            step="0.01"
            required
            dir="ltr"
            className={INPUT}
          />
        </div>
        <div>
          <label htmlFor="pl-name" className={LABEL}>اسم العميل</label>
          <input id="pl-name" name="customerName" required maxLength={PAYMENT_LINK_NAME_MAX} className={INPUT} />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="pl-description" className={LABEL}>سبب الدفعة (يظهر للعميل)</label>
          <input
            id="pl-description"
            name="description"
            required
            maxLength={PAYMENT_LINK_DESCRIPTION_MAX}
            placeholder="مثال: فرق تمديد حجز رقم 1234"
            className={INPUT}
          />
        </div>
        <div>
          <label htmlFor="pl-phone" className={LABEL}>جوال العميل</label>
          <input id="pl-phone" name="phone" type="tel" dir="ltr" placeholder="05XXXXXXXX" className={INPUT} />
        </div>
        <div>
          <label htmlFor="pl-email" className={LABEL}>البريد الإلكتروني</label>
          <input id="pl-email" name="email" type="email" dir="ltr" className={INPUT} />
        </div>
        <p className="-mt-2 text-xs text-on-surface-variant sm:col-span-2">
          يكفي الجوال أو البريد.
        </p>
        <div>
          <label htmlFor="pl-days" className={LABEL}>صلاحية الرابط</label>
          <select id="pl-days" name="validDays" defaultValue={PAYMENT_LINK_DEFAULT_DAYS} className={INPUT}>
            {PAYMENT_LINK_VALID_DAYS.map((d) => (
              <option key={d} value={d}>
                {d === 1 ? "يوم واحد" : d <= 10 ? `${d} أيام` : `${d} يوماً`}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="pl-language" className={LABEL}>لغة صفحة الدفع</label>
          <select id="pl-language" name="language" defaultValue="ar" className={INPUT}>
            <option value="ar">العربية</option>
            <option value="en">English</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={pending}
            className="rounded-xl bg-primary px-6 py-2.5 text-sm font-bold text-on-primary transition-opacity disabled:opacity-60"
          >
            {pending ? "جاري الإنشاء…" : "إنشاء رابط الدفع"}
          </button>
        </div>
      </form>

      {result && !result.ok ? (
        <p role="alert" className="rounded-lg bg-error-container/30 px-3 py-2 text-sm font-bold text-error">
          {result.error}
        </p>
      ) : null}

      {result?.ok ? (
        <div role="status" className="space-y-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4">
          <p className="text-sm font-extrabold text-emerald-900">
            الرابط جاهز — {result.amountSar} ر.س للعميل {result.customerName}
          </p>
          <p dir="ltr" className="select-all break-all rounded-lg bg-white px-3 py-2 text-sm text-on-surface">
            {result.url}
          </p>
          <div className="flex flex-wrap gap-2">
            <CopyLinkButton url={result.url} />
            <a
              href={whatsappHref(result)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800"
            >
              إرسال بواتساب
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
