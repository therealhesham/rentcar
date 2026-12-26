import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { CHECK_ROLE_LABELS } from "@/lib/check/api";

/**
 * دور الموظف في نظام التشييك (عمود `AdminEmployee.checkRole`) — يقرؤه خادم التشييك في كل طلب،
 * وبدونه يرفض فتح /admincheck حتى لو كانت صلاحية الصفحة ممنوحة (عدا مدير النظام).
 *
 * العمود غير مضاف إلى prisma/schema.prisma عمداً: قاعدة النسخة غير المربوطة بالتشييك لا تحتويه،
 * وإضافته للسكيما تُدخله في كل استعلام على AdminEmployee (ومنها تسجيل الدخول) فيفشل هناك.
 * لذلك نقرؤه ونكتبه هنا فقط، وفقط عندما تكون النسخة مربوطة (CHECK_API_INTERNAL_URL).
 */
export function isCheckLinked(): boolean {
  return Boolean(process.env.CHECK_API_INTERNAL_URL?.trim());
}

/** أدوار التشييك الحالية: معرّف الموظف ← الدور. خريطة فارغة لو النسخة غير مربوطة. */
export async function getEmployeeCheckRoles(): Promise<Map<number, string>> {
  if (!isCheckLinked()) return new Map();
  const rows = await prisma.$queryRaw<{ id: number; checkRole: string }[]>`
    SELECT id, checkRole FROM AdminEmployee WHERE checkRole IS NOT NULL
  `;
  return new Map(rows.map((r) => [Number(r.id), r.checkRole]));
}

/**
 * يقرأ حقل `checkRole` من الفورم. `undefined` = لا تلمس القيمة الحالية (النسخة غير مربوطة أو الحقل
 * غير موجود في الفورم)، و`null` = بلا دور.
 */
export function parseCheckRole(
  formData: FormData,
): { ok: true; value: string | null | undefined } | { ok: false; error: string } {
  const raw = formData.get("checkRole");
  if (raw === null || !isCheckLinked()) return { ok: true, value: undefined };
  const value = String(raw).trim();
  if (!value) return { ok: true, value: null };
  if (!Object.hasOwn(CHECK_ROLE_LABELS, value)) return { ok: false, error: "دور التشييك غير صالح." };
  return { ok: true, value };
}

export async function setEmployeeCheckRole(
  tx: Prisma.TransactionClient,
  employeeId: number,
  role: string | null | undefined,
): Promise<void> {
  if (role === undefined) return;
  await tx.$executeRaw`UPDATE AdminEmployee SET checkRole = ${role} WHERE id = ${employeeId}`;
}
