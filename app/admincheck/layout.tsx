import type { Viewport } from "next";
import { AdminLayoutClient } from "@/components/admin/AdminLayoutClient";
import { getAdminNavGroupsForSession } from "@/lib/admin-access";
import { requireAdminPage } from "@/lib/admin-page";
import { getSiteBranding } from "@/lib/site-settings";
// لكل مجلد جذر في app/ جذره الخاص (html/body): /admincheck يعيد استعمال جذر /admin نفسه بدل نسخه.
import AdminRootLayout, { generateMetadata } from "../admin/layout";

export const dynamic = "force-dynamic";

export { generateMetadata };

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#003749",
};

/** إطار لوحة التشييك: نفس إطار لوحة الإدارة (الجلسة والقائمة) والصلاحية يفحصها middleware لكل صفحة. */
export default async function AdminCheckLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await requireAdminPage();
  const navGroups = getAdminNavGroupsForSession(session);
  const branding = await getSiteBranding();

  return (
    <AdminRootLayout>
      <AdminLayoutClient session={session} navGroups={navGroups} branding={branding}>
        {children}
      </AdminLayoutClient>
    </AdminRootLayout>
  );
}
