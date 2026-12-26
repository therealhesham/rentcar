/**
 * كروكي السيارة في لوحة التشييك: الأجزاء ومساراتها وأنواع الأضرار.
 * منقول من check-car-api (src/checks/damage-parts.ts) وهو المرجع: الأكواد والمسارات والـ viewBox يجب أن تبقى مطابقة له،
 * لأن موضع العلامة (posX/posY من 0 إلى 1) محسوب على هذا الـ viewBox.
 */
export const SKETCH_VIEWBOX = { width: 200, height: 420 } as const;

export type PartDef = { code: string; label: string; path: string };

const rect = (x1: number, y1: number, x2: number, y2: number) => `M${x1} ${y1} H${x2} V${y2} H${x1} Z`;
const poly = (...points: [number, number][]) => `M${points.map(([x, y]) => `${x} ${y}`).join(" L")} Z`;

/** السيارة من الأعلى، المقدمة لأعلى. */
export const DAMAGE_PARTS: readonly PartDef[] = [
  { code: "front_bumper", label: "الصدام الأمامي", path: rect(46, 10, 154, 40) },
  { code: "left_headlight", label: "الإضاءة الأمامية اليسرى", path: rect(46, 42, 74, 60) },
  { code: "right_headlight", label: "الإضاءة الأمامية اليمنى", path: rect(126, 42, 154, 60) },
  { code: "hood", label: "الكبوت", path: rect(52, 62, 148, 150) },
  { code: "windshield", label: "الزجاج الأمامي", path: poly([56, 152], [144, 152], [138, 196], [62, 196]) },
  { code: "roof", label: "السقف", path: rect(62, 198, 138, 264) },
  { code: "rear_windshield", label: "الزجاج الخلفي", path: poly([62, 266], [138, 266], [144, 308], [56, 308]) },
  { code: "trunk_lid", label: "غطاء الصندوق", path: rect(52, 310, 148, 350) },
  { code: "left_taillight", label: "الإضاءة الخلفية اليسرى", path: rect(46, 352, 74, 370) },
  { code: "right_taillight", label: "الإضاءة الخلفية اليمنى", path: rect(126, 352, 154, 370) },
  { code: "rear_bumper", label: "الصدام الخلفي", path: rect(46, 372, 154, 404) },

  { code: "front_left_fender", label: "الرفرف الأمامي الأيسر", path: rect(30, 62, 50, 150) },
  { code: "front_left_door", label: "الباب الأمامي الأيسر", path: rect(30, 152, 50, 228) },
  { code: "rear_left_door", label: "الباب الخلفي الأيسر", path: rect(30, 230, 50, 308) },
  { code: "rear_left_fender", label: "الرفرف الخلفي الأيسر", path: rect(30, 310, 50, 372) },
  { code: "front_right_fender", label: "الرفرف الأمامي الأيمن", path: rect(150, 62, 170, 150) },
  { code: "front_right_door", label: "الباب الأمامي الأيمن", path: rect(150, 152, 170, 228) },
  { code: "rear_right_door", label: "الباب الخلفي الأيمن", path: rect(150, 230, 170, 308) },
  { code: "rear_right_fender", label: "الرفرف الخلفي الأيمن", path: rect(150, 310, 170, 372) },

  { code: "left_mirror", label: "المرآة اليسرى", path: rect(14, 150, 28, 172) },
  { code: "right_mirror", label: "المرآة اليمنى", path: rect(172, 150, 186, 172) },

  { code: "front_left_wheel", label: "الإطار الأمامي الأيسر", path: rect(14, 70, 28, 120) },
  { code: "rear_left_wheel", label: "الإطار الخلفي الأيسر", path: rect(14, 300, 28, 350) },
  { code: "front_right_wheel", label: "الإطار الأمامي الأيمن", path: rect(172, 70, 186, 120) },
  { code: "rear_right_wheel", label: "الإطار الخلفي الأيمن", path: rect(172, 300, 186, 350) },
];

const PART_LABELS = new Map(DAMAGE_PARTS.map((p) => [p.code, p.label]));
export const partLabel = (code: string) => PART_LABELS.get(code) ?? code;

export const DAMAGE_KINDS: Record<string, { label: string; color: string }> = {
  scratch: { label: "خدش", color: "#b45309" },
  break: { label: "كسر", color: "#b91c1c" },
  dent: { label: "انبعاج (طعج)", color: "#1d4ed8" },
  dirt: { label: "غبرة أو اتساخ", color: "#57534e" },
};
export const damageKind = (kind: string) => DAMAGE_KINDS[kind] ?? { label: kind, color: "#57534e" };

export const DAMAGE_ORIGIN_LABELS: Record<string, string> = {
  checkout: "تشييك خروج",
  checkin: "تشييك دخول",
  manual: "تسجيل يدوي",
};
