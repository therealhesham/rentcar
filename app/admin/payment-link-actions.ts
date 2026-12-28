"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity-log";
import { requireSuperAdminForAction } from "@/lib/admin-access";
import { createGeideaPaymentLink, deleteGeideaPaymentLink } from "@/lib/geidea/payment-links";
import { e164ToLocalNine } from "@/lib/normalize-saudi-phone";
import {
  PAYMENT_LINK_DESCRIPTION_MAX,
  PAYMENT_LINK_MAX_AMOUNT_SAR,
  PAYMENT_LINK_NAME_MAX,
  PAYMENT_LINK_VALID_DAYS,
} from "@/lib/payment-link-options";

const PAGE_PATH = "/admin/payment-links";

export type CreatePaymentLinkState =
  | {
      ok: true;
      url: string;
      amountSar: number;
      customerName: string;
      language: "ar" | "en";
      /** 9665XXXXXXXX لفتح واتساب مباشرةً، أو null إن أُدخل بريد فقط. */
      whatsappPhone: string | null;
    }
  | { ok: false; error: string };

function errorDetail(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export async function createPaymentLinkAction(
  _prev: CreatePaymentLinkState | null,
  formData: FormData,
): Promise<CreatePaymentLinkState> {
  const auth = await requireSuperAdminForAction();
  if (!auth.ok) return { ok: false, error: auth.error };

  const text = (name: string) => String(formData.get(name) ?? "").trim();

  const amountRaw = text("amountSar");
  const amountSar = Number(amountRaw);
  if (!/^\d+(\.\d{1,2})?$/.test(amountRaw) || amountSar <= 0) {
    return { ok: false, error: "أدخل مبلغاً صحيحاً أكبر من صفر (بحد أقصى خانتين عشريتين)." };
  }
  if (amountSar > PAYMENT_LINK_MAX_AMOUNT_SAR) {
    return { ok: false, error: "المبلغ أكبر من الحد المسموح — راجع الأصفار." };
  }

  const customerName = text("customerName").slice(0, PAYMENT_LINK_NAME_MAX);
  if (!customerName) return { ok: false, error: "اسم العميل مطلوب." };

  const description = text("description").slice(0, PAYMENT_LINK_DESCRIPTION_MAX);
  if (!description) return { ok: false, error: "اكتب سبب الدفعة — يظهر للعميل في صفحة الدفع." };

  const phoneRaw = text("phone");
  const phoneLocalNine = phoneRaw
    ? e164ToLocalNine(phoneRaw.replace(/[\s-]/g, "").replace(/^0(?=5)/, ""))
    : null;
  if (phoneRaw && !phoneLocalNine) {
    return { ok: false, error: "رقم الجوال غير صحيح — مثال: 05XXXXXXXX. للأرقام غير السعودية استخدم البريد." };
  }
  const email = text("email") || null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "البريد الإلكتروني غير صحيح." };
  }
  if (!phoneLocalNine && !email) {
    return { ok: false, error: "أدخل جوال العميل أو بريده — جيديا تشترط أحدهما." };
  }

  const validDays = Number(text("validDays"));
  if (!(PAYMENT_LINK_VALID_DAYS as readonly number[]).includes(validDays)) {
    return { ok: false, error: "مدة الصلاحية غير صحيحة." };
  }
  const language = text("language") === "en" ? "en" : "ar";

  try {
    const link = await createGeideaPaymentLink({
      amountSar,
      description,
      customerName,
      phoneLocalNine,
      email,
      validDays,
      language,
    });
    await logActivity({
      kind: "PAYMENT_LINK_CREATED",
      path: PAGE_PATH,
      actorLabel: auth.session.displayName,
      detail: `${amountSar} ر.س — ${customerName} — ${link.id}`,
    });
    revalidatePath(PAGE_PATH);
    return {
      ok: true,
      url: link.url,
      amountSar,
      customerName,
      language,
      whatsappPhone: phoneLocalNine ? `966${phoneLocalNine}` : null,
    };
  } catch (e) {
    console.error("[payment-links] create failed:", errorDetail(e));
    return {
      ok: false,
      error: `تعذّر إنشاء الرابط. راجع القائمة بالأسفل قبل إعادة المحاولة. التفاصيل: ${errorDetail(e)}`,
    };
  }
}

export type DeletePaymentLinkState = { ok: boolean; error?: string };

export async function deletePaymentLinkAction(
  _prev: DeletePaymentLinkState | null,
  formData: FormData,
): Promise<DeletePaymentLinkState> {
  const auth = await requireSuperAdminForAction();
  if (!auth.ok) return { ok: false, error: auth.error };

  const id = String(formData.get("id") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: "معرّف الرابط غير صحيح." };

  try {
    await deleteGeideaPaymentLink(id);
  } catch (e) {
    console.error("[payment-links] delete failed:", errorDetail(e));
    return { ok: false, error: `تعذّر الحذف: ${errorDetail(e)}` };
  }
  await logActivity({
    kind: "PAYMENT_LINK_DELETED",
    path: PAGE_PATH,
    actorLabel: auth.session.displayName,
    detail: id,
  });
  revalidatePath(PAGE_PATH);
  return { ok: true };
}
