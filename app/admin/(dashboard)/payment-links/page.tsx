import { redirect } from "next/navigation";
import { AdminCard } from "@/components/admin/AdminCard";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { getAdminSession } from "@/lib/admin-auth";
import { isGeideaConfigured } from "@/lib/geidea/client";
import {
  listGeideaPaymentLinks,
  type GeideaPaymentLink,
  type GeideaPaymentLinkState,
} from "@/lib/geidea/payment-links";
import { CopyLinkButton } from "./CopyLinkButton";
import { DeletePaymentLinkButton } from "./DeletePaymentLinkButton";
import { PaymentLinkForm } from "./PaymentLinkForm";

export const dynamic = "force-dynamic";

const STATE_META: Record<GeideaPaymentLinkState, { label: string; tone: string }> = {
  PAID: { label: "مدفوع", tone: "bg-emerald-100 text-emerald-800" },
  EXPIRED: { label: "منتهي", tone: "bg-surface-container text-on-surface-variant" },
  OPEN: { label: "بانتظار الدفع", tone: "bg-amber-100 text-amber-800" },
  OTHER: { label: "", tone: "bg-sky-100 text-sky-800" },
};

const dateTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Riyadh",
  dateStyle: "short",
  timeStyle: "short",
});

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : dateTime.format(d);
}

function money(n: number): string {
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function LinkRow({ link }: { link: GeideaPaymentLink }) {
  const meta = STATE_META[link.state];
  return (
    <tr className="border-t border-outline-variant/15 align-top">
      <td className="px-4 py-3">
        <span className="block font-bold text-on-surface">{link.customerName ?? "—"}</span>
        {link.customerContact ? (
          <span dir="ltr" className="block text-end text-xs text-on-surface-variant">
            {link.customerContact}
          </span>
        ) : null}
      </td>
      <td className="max-w-[260px] px-4 py-3 text-on-surface-variant">{link.description ?? "—"}</td>
      <td className="whitespace-nowrap px-4 py-3 font-extrabold text-on-surface">
        {money(link.amount)} {link.currency === "SAR" ? "ر.س" : link.currency}
      </td>
      <td className="px-4 py-3">
        <span
          className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-black ${meta.tone}`}
        >
          {meta.label || link.rawStatus || "—"}
        </span>
      </td>
      <td dir="ltr" className="whitespace-nowrap px-4 py-3 text-end text-xs text-on-surface-variant">
        {formatDate(link.createdAt)}
      </td>
      <td dir="ltr" className="whitespace-nowrap px-4 py-3 text-end text-xs text-on-surface-variant">
        {formatDate(link.expiresAt)}
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          {link.url && link.state !== "PAID" && link.state !== "EXPIRED" ? (
            <CopyLinkButton url={link.url} />
          ) : null}
          {link.canDelete ? <DeletePaymentLinkButton id={link.id} /> : null}
        </div>
      </td>
    </tr>
  );
}

export default async function AdminPaymentLinksPage() {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");
  if (!session.isSuperAdmin) redirect("/admin");

  const configured = isGeideaConfigured();
  let links: GeideaPaymentLink[] | null = null;
  let loadError: string | null = null;
  if (configured) {
    try {
      links = await listGeideaPaymentLinks();
    } catch (e) {
      loadError = e instanceof Error ? e.message : "تعذّر جلب الروابط من جيديا.";
    }
  }

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="روابط الدفع"
        description="أنشئ رابط دفع عبر جيديا وأرسله للعميل. الدفعة لا ترتبط بحجز ولا تُسجَّل في دفتر الحركات المالية تلقائياً."
        backHref="/admin"
        backLabel="لوحة التحكم"
      />

      {!configured ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm font-bold text-amber-900">
          بوابة جيديا غير مهيّأة — أضف <code>GEIDEA_PUBLIC_KEY</code> و<code>GEIDEA_API_PASSWORD</code> في البيئة.
        </div>
      ) : (
        <>
          <AdminCard title="رابط جديد">
            <PaymentLinkForm />
          </AdminCard>

          {loadError ? (
            <div className="rounded-2xl border border-red-300 bg-red-50 px-5 py-4 text-sm font-bold text-red-900">
              تعذّر جلب قائمة الروابط: {loadError}
            </div>
          ) : null}

          {links ? (
            <AdminCard
              title="روابط آخر ٣٠ يوماً"
              description="مباشرةً من جيديا، وتشمل الروابط المنشأة من بوابة جيديا نفسها. المواعيد بتوقيت السعودية."
              noPadding
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-start text-sm">
                  <thead>
                    <tr className="bg-surface-container text-xs font-extrabold text-on-surface-variant">
                      <th className="px-4 py-3 text-start">العميل</th>
                      <th className="px-4 py-3 text-start">سبب الدفعة</th>
                      <th className="px-4 py-3 text-start">المبلغ</th>
                      <th className="px-4 py-3 text-start">الحالة</th>
                      <th className="px-4 py-3 text-start">أُنشئ</th>
                      <th className="px-4 py-3 text-start">ينتهي</th>
                      <th className="px-4 py-3 text-start">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {links.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-4 py-10 text-center text-sm font-bold text-on-surface-variant"
                        >
                          لا توجد روابط بعد.
                        </td>
                      </tr>
                    ) : (
                      links.map((link) => <LinkRow key={link.id} link={link} />)
                    )}
                  </tbody>
                </table>
              </div>
            </AdminCard>
          ) : null}
        </>
      )}
    </div>
  );
}
