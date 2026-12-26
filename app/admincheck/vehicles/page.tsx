import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { CheckVehicles } from "@/components/admincheck/CheckVehicles";

export default function AdminCheckVehiclesPage() {
  return (
    <>
      <AdminPageHeader title="مركبات التشييك" description="ابحث باللوحة لمعرفة حالة السيارة وحركتها المفتوحة وأضرارها القائمة." backHref="/admincheck" />
      <CheckVehicles />
    </>
  );
}
