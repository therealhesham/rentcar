"use client";

import { useActionState } from "react";
import { deletePaymentLinkAction } from "@/app/admin/payment-link-actions";

export function DeletePaymentLinkButton({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState(deletePaymentLinkAction, null);

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm("حذف الرابط؟ لن يستطيع العميل الدفع من خلاله.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        className="whitespace-nowrap rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-60"
      >
        {pending ? "جاري الحذف…" : "حذف"}
      </button>
      {state && !state.ok ? (
        <p role="alert" className="mt-1 max-w-[220px] text-xs font-bold text-red-700">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
