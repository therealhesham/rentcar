import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { CheckHome } from "@/components/admincheck/CheckHome";

export default function AdminCheckHomePage() {
  return (
    <>
      <AdminPageHeader title="لوحة التشييك" description="نظرة سريعة على عهدة الفروع وحسابك في نظام التشييك." />
      <CheckHome />
    </>
  );
}
