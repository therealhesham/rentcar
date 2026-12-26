import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { CheckCash } from "@/components/admincheck/CheckCash";

export default function AdminCheckCashPage() {
  return (
    <>
      <AdminPageHeader title="عهدة الفروع" description="أرصدة الفروع وسجل عمليات التغذية والتسليم." backHref="/admincheck" />
      <CheckCash />
    </>
  );
}
