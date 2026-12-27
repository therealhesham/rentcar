/**
 * أجزاء السيارة وأنواع الأضرار في لوحة التشييك.
 * منقول من check-car-api (src/checks/damage-parts.ts) وهو المرجع: الأكواد يجب أن تبقى مطابقة له.
 * الرسمة نفسها في car-views.ts.
 */
export type PartGroup = "body" | "glass" | "bumper" | "mirror" | "wheel" | "light";
export type PartDef = { code: string; label: string; group: PartGroup };

export const DAMAGE_PARTS: readonly PartDef[] = [
  { code: "front_bumper", label: "الصدام الأمامي", group: "bumper" },
  { code: "left_headlight", label: "الإضاءة الأمامية اليسرى", group: "light" },
  { code: "right_headlight", label: "الإضاءة الأمامية اليمنى", group: "light" },
  { code: "hood", label: "الكبوت", group: "body" },
  { code: "windshield", label: "الزجاج الأمامي", group: "glass" },
  { code: "roof", label: "السقف", group: "body" },
  { code: "rear_windshield", label: "الزجاج الخلفي", group: "glass" },
  { code: "trunk_lid", label: "غطاء الصندوق", group: "body" },
  { code: "left_taillight", label: "الإضاءة الخلفية اليسرى", group: "light" },
  { code: "right_taillight", label: "الإضاءة الخلفية اليمنى", group: "light" },
  { code: "rear_bumper", label: "الصدام الخلفي", group: "bumper" },

  { code: "front_left_fender", label: "الرفرف الأمامي الأيسر", group: "body" },
  { code: "front_left_door", label: "الباب الأمامي الأيسر", group: "body" },
  { code: "rear_left_door", label: "الباب الخلفي الأيسر", group: "body" },
  { code: "rear_left_fender", label: "الرفرف الخلفي الأيسر", group: "body" },
  { code: "front_right_fender", label: "الرفرف الأمامي الأيمن", group: "body" },
  { code: "front_right_door", label: "الباب الأمامي الأيمن", group: "body" },
  { code: "rear_right_door", label: "الباب الخلفي الأيمن", group: "body" },
  { code: "rear_right_fender", label: "الرفرف الخلفي الأيمن", group: "body" },

  { code: "left_mirror", label: "المرآة اليسرى", group: "mirror" },
  { code: "right_mirror", label: "المرآة اليمنى", group: "mirror" },

  { code: "front_left_wheel", label: "الإطار الأمامي الأيسر", group: "wheel" },
  { code: "rear_left_wheel", label: "الإطار الخلفي الأيسر", group: "wheel" },
  { code: "front_right_wheel", label: "الإطار الأمامي الأيمن", group: "wheel" },
  { code: "rear_right_wheel", label: "الإطار الخلفي الأيمن", group: "wheel" },
];

const PART_BY_CODE = new Map(DAMAGE_PARTS.map((p) => [p.code, p]));
export const partLabel = (code: string) => PART_BY_CODE.get(code)?.label ?? code;
export const partGroup = (code: string) => PART_BY_CODE.get(code)?.group;

/** نفس ألوان تطبيق الموظفين (CarTurntable.tsx) */
export const DAMAGE_KINDS: Record<string, { label: string; color: string }> = {
  scratch: { label: "خدش", color: "#D9962B" },
  break: { label: "كسر", color: "#BF4538" },
  dent: { label: "انبعاج (طعج)", color: "#7A5BB5" },
  dirt: { label: "غبرة أو اتساخ", color: "#74808C" },
};
export const damageKind = (kind: string) => DAMAGE_KINDS[kind] ?? { label: kind, color: "#74808C" };

export const DAMAGE_ORIGIN_LABELS: Record<string, string> = {
  checkout: "تشييك خروج",
  checkin: "تشييك دخول",
  manual: "تسجيل يدوي",
};
