import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { CheckVehicles } from "@/components/admincheck/CheckVehicles";

export default function AdminCheckVehiclesPage() {
  return (
    <>
      <AdminPageHeader title="مركبات التشييك" description="ابحث بالوحة لمعرفة حالة السيارة وحركتها المفتوحة." backHref="/admincheck" />
      <CheckVehicles />
    </>
  );
}
