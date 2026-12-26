/**
 * وجهة الأدمن بعد تسجيل الدخول. بلا أي استيراد من node أو Prisma ليعمل داخل middleware (Edge).
 *
 * القاعدة: الصلاحيات تُمنح للوظيفة من شاشة الوظائف. من وظيفته فيها "/admincheck" ولا تحوي أي صفحة
 * تأجير يُحوَّل إلى لوحة التشييك. ومن يملك الاثنين يبقى في /admin ويرى مجموعة "التشييك" في القائمة.
 * مدير النظام يبقى دائماً في /admin.
 */
export const ADMIN_CHECK_HOME = "/admincheck";

/** صلاحية صفحة من لوحة التشييك (نفس شرط خادم التشييك عند قبول كوكي الأدمن). */
export function isCheckPermission(permission: string): boolean {
  return permission === ADMIN_CHECK_HOME || permission.startsWith(`${ADMIN_CHECK_HOME}/`);
}

/** هل هي صلاحية صفحة تأجير؟ (القدرات الخاصة مثل CANCEL_OVERRIDE ليست صفحات فلا تُحتسب). */
function isRentalPagePermission(permission: string): boolean {
  return permission.startsWith("/admin/") && !isCheckPermission(permission);
}

/** مسار الهبوط البديل عن /admin، أو null لو يبقى في /admin. */
export function resolveAdminLanding(session: { isSuperAdmin: boolean; permissions: string[] }): string | null {
  if (session.isSuperAdmin) return null;
  if (!session.permissions.includes(ADMIN_CHECK_HOME)) return null;
  return session.permissions.some(isRentalPagePermission) ? null : ADMIN_CHECK_HOME;
}
