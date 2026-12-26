import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { CHECK_ROLE_LABELS } from "@/lib/check/api";

/**
 * بيانات الموظف في نظام التشييك (عمودا `AdminEmployee.checkRole` و`checkBranches`) — يقرؤها خادم
 * التشييك في كل طلب، وبدون الدور يرفض فتح /admincheck حتى لو كانت صلاحية الصفحة ممنوحة (عدا مدير النظام).
 *
 * العمودان وجدول `branches` غير مضافة إلى prisma/schema.prisma عمداً: قاعدة النسخة غير المربوطة
 * بالتشييك لا تحتويها، وإضافة العمودين للسكيما تُدخلهما في كل استعلام على AdminEmployee (ومنها
 * تسجيل الدخول) فيفشل هناك. لذلك نقرؤها ونكتبها هنا فقط، وفقط عندما تكون النسخة مربوطة
 * (CHECK_API_INTERNAL_URL).
 */
function isCheckLinked(): boolean {
  return Boolean(process.env.CHECK_API_INTERNAL_URL?.trim());
}

export type EmployeeCheckProfile = { role: string | null; branches: string[] };

/** حجم عمود `checkBranches`. */
const MAX_BRANCHES_LENGTH = 255;

/** الفروع محفوظة كأسماء مفصولة بفواصل (نفس قراءة خادم التشييك). */
function parseBranchNames(raw: string | null): string[] {
  return (raw ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
}

/** أسماء فروع التشييك (جدول `branches`، منفصل عن فروع التأجير)، أو null لو النسخة غير مربوطة. */
export async function getCheckBranchNames(): Promise<string[] | null> {
  if (!isCheckLinked()) return null;
  const rows = await prisma.$queryRaw<{ name: string }[]>`
    SELECT DISTINCT branch_name AS name FROM branches ORDER BY branch_name
  `;
  // اسم فيه فاصلة لا يمكن حفظه في عمود مفصول بفواصل
  return rows.map((r) => r.name.trim()).filter((name) => name && !name.includes(","));
}

/** بيانات التشييك الحالية: معرّف الموظف ← الدور والفروع. خريطة فارغة لو النسخة غير مربوطة. */
export async function getEmployeeCheckProfiles(): Promise<Map<number, EmployeeCheckProfile>> {
  if (!isCheckLinked()) return new Map();
  const rows = await prisma.$queryRaw<
    { id: number; checkRole: string | null; checkBranches: string | null }[]
  >`
    SELECT id, checkRole, checkBranches FROM AdminEmployee
    WHERE checkRole IS NOT NULL OR checkBranches IS NOT NULL
  `;
  return new Map(
    rows.map((r) => [Number(r.id), { role: r.checkRole, branches: parseBranchNames(r.checkBranches) }]),
  );
}

/** `undefined` في أي حقل = لا تلمس القيمة الحالية، و`null` = امسحها. */
export type CheckFieldsUpdate = { role?: string | null; branches?: string | null };

/**
 * يقرأ حقول التشييك من الفورم ويتحقق منها. حقل غير موجود في الفورم (أو نسخة غير مربوطة) لا يُلمس.
 * `employeeId` للتعديل فقط: فرع محفوظ للموظف ثم حُذف من جدول الفروع يبقى مقبولاً حتى يُلغى اختياره.
 */
export async function parseCheckFields(
  formData: FormData,
  employeeId?: number,
): Promise<{ ok: true; value: CheckFieldsUpdate } | { ok: false; error: string }> {
  const value: CheckFieldsUpdate = {};
  if (!isCheckLinked()) return { ok: true, value };

  const rawRole = formData.get("checkRole");
  if (rawRole !== null) {
    const role = String(rawRole).trim();
    if (role && !Object.hasOwn(CHECK_ROLE_LABELS, role)) {
      return { ok: false, error: "دور التشييك غير صالح." };
    }
    value.role = role || null;
  }

  // مربعات الاختيار غير المحددة لا تُرسَل، فالحقل المخفي يميّز «بلا فروع» عن «الحقل غير موجود»
  if (formData.get("checkBranchesPresent") !== null) {
    const names = [...new Set(formData.getAll("checkBranches").map((v) => String(v).trim()).filter(Boolean))];
    if (names.length > 0) {
      const allowed = new Set(await getCheckBranchNames());
      if (employeeId !== undefined) {
        const [row] = await prisma.$queryRaw<{ checkBranches: string | null }[]>`
          SELECT checkBranches FROM AdminEmployee WHERE id = ${employeeId}
        `;
        for (const name of parseBranchNames(row?.checkBranches ?? null)) allowed.add(name);
      }
      if (names.some((name) => !allowed.has(name))) {
        return { ok: false, error: "أحد فروع التشييك غير موجود. حدّث الصفحة وحاول مرة أخرى." };
      }
    }
    const joined = names.join(",");
    if (joined.length > MAX_BRANCHES_LENGTH) {
      return { ok: false, error: "عدد فروع التشييك المختارة أكبر من المسموح." };
    }
    value.branches = joined || null;
  }

  return { ok: true, value };
}

export async function setEmployeeCheckFields(
  tx: Prisma.TransactionClient,
  employeeId: number,
  { role, branches }: CheckFieldsUpdate,
): Promise<void> {
  if (role !== undefined) {
    await tx.$executeRaw`UPDATE AdminEmployee SET checkRole = ${role} WHERE id = ${employeeId}`;
  }
  if (branches !== undefined) {
    await tx.$executeRaw`UPDATE AdminEmployee SET checkBranches = ${branches} WHERE id = ${employeeId}`;
  }
}
