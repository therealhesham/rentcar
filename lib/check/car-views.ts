/**
 * مناظر السيارة الخمسة، منقولة من تطبيق الموظفين (check-car-mobile/src/features/checks/car-views.ts) وهو المرجع.
 * عدّل الرسم هناك ثم انسخه إلى هنا حتى تبقى الرسمتان متطابقتين.
 */

export const VIEW_BOX = { width: 320, height: 160 } as const;

/** ترتيب الدوران: السحب يميناً ينقل للمنظر التالي (من الأمام يظهر يمين السيارة على يسار الناظر). */
export const VIEW_KEYS = ["front", "right", "back", "left", "top"] as const;
export type ViewKey = (typeof VIEW_KEYS)[number];

export const VIEW_LABELS: Record<ViewKey, string> = { front: "الأمام", right: "اليمين", back: "الخلف", left: "اليسار", top: "من فوق" };

export interface PartShape {
  code: string;
  d: string;
  /** موضع العلامة داخل هذا المنظر */
  at: [number, number];
  /** مساحة ضغط أكبر من الرسم للأجزاء الرفيعة: x, y, width, height */
  hit?: [number, number, number, number];
}

export interface Decor {
  d: string;
  kind: "glass" | "dark" | "plate" | "line" | "handle" | "rim";
}

export interface CarView {
  parts: PartShape[];
  /** تفاصيل لا تستقبل الضغط (زجاج الأبواب يتبع الباب: لا كود له في الكتالوج) */
  decor: Decor[];
  outline: string;
}

type Axis = "x" | "y";
const ARG_COUNT: Record<string, number> = { M: 2, L: 2, C: 6, Q: 4, A: 7, Z: 0 };

/** يعكس مساراً حول منتصف المنظر، أفقياً (x) أو رأسياً (y). */
export function mirrorPath(d: string, axis: Axis = "x"): string {
  const size = axis === "x" ? VIEW_BOX.width : VIEW_BOX.height;
  const odd = axis === "x" ? 0 : 1;
  const tokens = d.match(/[A-Za-z]|-?\d+(?:\.\d+)?/g) ?? [];
  const out: string[] = [];
  for (let i = 0; i < tokens.length; ) {
    const cmd = tokens[i++];
    const count = ARG_COUNT[cmd];
    if (count === undefined) throw new Error(`unsupported path command: ${cmd}`);
    const n = tokens.slice(i, i + count).map(Number);
    i += count;
    const flip = (v: number) => Math.round((size - v) * 100) / 100;
    if (cmd === "A") {
      n[4] = n[4] ? 0 : 1; // اتجاه القوس ينعكس
      n[5 + odd] = flip(n[5 + odd]);
    } else {
      for (let k = odd; k < n.length; k += 2) n[k] = flip(n[k]);
    }
    out.push([cmd, ...n].join(" "));
  }
  return out.join(" ");
}

const otherSide = (code: string) => (code.includes("right") ? code.replace("right", "left") : code.replace("left", "right"));

function mirrorPart(p: PartShape, axis: Axis = "x"): PartShape {
  const { width, height } = VIEW_BOX;
  return {
    code: otherSide(p.code),
    d: mirrorPath(p.d, axis),
    at: axis === "x" ? [width - p.at[0], p.at[1]] : [p.at[0], height - p.at[1]],
    hit: p.hit && (axis === "x" ? [width - p.hit[0] - p.hit[2], p.hit[1], p.hit[2], p.hit[3]] : [p.hit[0], height - p.hit[1] - p.hit[3], p.hit[2], p.hit[3]]),
  };
}

const both = (parts: PartShape[], axis: Axis = "x") => parts.flatMap((p) => [p, mirrorPart(p, axis)]);
const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy} A${r} ${r} 0 1 1 ${cx + r} ${cy} A${r} ${r} 0 1 1 ${cx - r} ${cy} Z`;

// ───────────────────────── الجانب الأيمن (المقدمة لليمين)
const RIGHT: CarView = {
  parts: [
    { code: "trunk_lid", d: "M62 66 C46 67 30 69 18 73 L15 80 C36 76 56 75 76 75 L74 67 Z", at: [44, 72], hit: [18, 56, 42, 20] },
    { code: "rear_windshield", d: "M62 66 C76 50 96 36 118 30 L122 38 C102 43 86 54 74 67 Z", at: [90, 48] },
    { code: "roof", d: "M118 30 C136 25 168 24 186 31 L180 39 C164 32 138 33 122 38 Z", at: [152, 30], hit: [116, 12, 72, 24] },
    { code: "windshield", d: "M186 31 C202 38 218 50 232 65 L222 66 C210 54 196 45 180 39 Z", at: [207, 48] },
    { code: "hood", d: "M222 66 L232 65 C256 66 282 71 298 80 L284 82 C270 77 250 74 223 73 Z", at: [262, 73], hit: [236, 54, 50, 22] },
    { code: "rear_right_fender", d: "M36 77 C50 75.5 62 75 76 75 L80 78 C96 84 104 98 106 118 L103 118 A27 27 0 0 0 49 118 L40 118 L36 93 Z", at: [66, 84] },
    { code: "rear_right_door", d: "M150 34 C140 33.5 130 35 122 38 C102 43 86 54 74 67 L80 78 C96 84 104 98 106 118 L150 118 Z", at: [128, 98] },
    { code: "front_right_door", d: "M150 34 C162 33 172 35 180 39 C196 45 210 54 222 66 L220 84 C218 98 216 110 212 118 L150 118 Z", at: [180, 98] },
    { code: "front_right_fender", d: "M223 73 C250 74 270 77 284 82 L284 93 L280 118 L275 118 A27 27 0 0 0 221 118 L212 118 C216 110 218 98 220 84 Z", at: [250, 83] },
    { code: "right_taillight", d: "M15 80 C22 78.5 30 77.5 36 77 L36 93 L12 93 C12 88 13 84 15 80 Z", at: [24, 86], hit: [2, 76, 34, 17] },
    { code: "rear_bumper", d: "M12 93 L36 93 L40 118 L20 118 C12 118 10 110 10 104 C10 100 11 96 12 93 Z", at: [24, 106], hit: [2, 93, 36, 32] },
    { code: "right_headlight", d: "M284 82 L298 80 C304 83 307 87 309 93 L284 93 Z", at: [296, 87], hit: [284, 76, 34, 17] },
    { code: "front_bumper", d: "M284 93 L309 93 C311 98 311 104 310 108 Q309 118 301 118 L280 118 Z", at: [297, 106], hit: [282, 93, 36, 32] },
    { code: "rear_right_wheel", d: circle(76, 118, 22), at: [76, 118] },
    { code: "front_right_wheel", d: circle(248, 118, 22), at: [248, 118] },
    { code: "right_mirror", d: "M208 60 L198 60 Q191 60 191 67 Q191 74 198 74 L206 74 Q212 74 212 67 Q212 62 208 60 Z", at: [202, 67], hit: [186, 54, 30, 24] },
  ],
  decor: [
    { kind: "glass", d: "M155 40 C165 39 173 41 179 45 C191 50 201 57 210 67 L155 69 Z" },
    { kind: "glass", d: "M145 40 C135 40 127 42 122 44 C107 49 95 57 85 69 L145 69 Z" },
    { kind: "handle", d: "M156 81 L169 81" },
    { kind: "handle", d: "M100 81 L113 81" },
    { kind: "rim", d: circle(76, 118, 12) },
    { kind: "rim", d: circle(248, 118, 12) },
  ],
  outline:
    "M62 66 C76 50 96 36 118 30 C136 25 168 24 186 31 C202 38 218 50 232 65 C256 66 282 71 298 80 C308 85 312 96 310 108 Q309 118 301 118 L275 118 A27 27 0 0 0 221 118 L103 118 A27 27 0 0 0 49 118 L20 118 C12 118 10 110 10 104 C10 92 12 80 18 73 C30 69 46 67 62 66 Z",
};

const LEFT: CarView = {
  parts: RIGHT.parts.map((p) => ({ ...mirrorPart(p), code: p.code.includes("right") ? otherSide(p.code) : p.code })),
  decor: RIGHT.decor.map((x) => ({ ...x, d: mirrorPath(x.d) })),
  outline: mirrorPath(RIGHT.outline),
};

// ───────────────────────── الأمام (يمين السيارة على يسار الناظر)
const ROOF_END_ON: PartShape = { code: "roof", d: "M112 26 C128 20 192 20 208 26 L211.5 33 C192 28 128 28 108.5 33 Z", at: [160, 26], hit: [104, 8, 112, 22] };

const FRONT: CarView = {
  parts: [
    ...both([{ code: "front_right_wheel", d: "M74 124 L98 124 L98 139 Q98 146 91 146 L81 146 Q74 146 74 139 Z", at: [86, 139], hit: [66, 131, 40, 22] }]),
    ROOF_END_ON,
    { code: "windshield", d: "M108.5 33 C128 28 192 28 211.5 33 L228 66 C200 61 120 61 92 66 Z", at: [160, 47] },
    { code: "hood", d: "M92 66 C120 61 200 61 228 66 L238 84 C214 93 106 93 82 84 Z", at: [160, 77] },
    ...both([
      { code: "front_right_fender", d: "M92 66 L82 84 L74 82 C78 74 84 68 92 66 Z", at: [81, 77], hit: [68, 71, 18, 12] },
      { code: "right_mirror", d: "M90 58 L66 52 Q57 52 57 60 Q57 69 66 69 L86 67 Z", at: [70, 60], hit: [48, 44, 42, 27] },
    ]),
    { code: "front_bumper", d: "M73 98 C82 101 96 103 110 102 L114 90 C146 92 174 92 206 90 L210 102 C224 103 238 101 247 98 L250 118 C250 128 246 130 238 130 L82 130 C74 130 70 128 70 118 Z", at: [160, 119] },
    ...both([{ code: "right_headlight", d: "M74 82 L82 84 C92 88 104 90 114 90 L110 102 C96 103 82 101 72 98 C71.5 92 72 86 74 82 Z", at: [91, 94], hit: [64, 84, 50, 21] }]),
  ],
  decor: [
    { kind: "dark", d: "M122 95 C146 97 174 97 198 95 L193 107 C174 109 146 109 127 107 Z" },
    { kind: "plate", d: "M137 113 L183 113 L183 125 L137 125 Z" },
    { kind: "line", d: "M112 70 C108 76 105 82 104 88" },
    { kind: "line", d: "M208 70 C212 76 215 82 216 88" },
  ],
  outline: "M112 26 C128 20 192 20 208 26 L228 66 C236 68 242 74 246 82 C249 90 250 104 250 118 C250 128 246 130 238 130 L82 130 C74 130 70 128 70 118 C70 104 71 90 74 82 C78 74 84 68 92 66 Z",
};

// ───────────────────────── الخلف (يسار السيارة على يسار الناظر)
const BACK: CarView = {
  parts: [
    ...both([{ code: "rear_left_wheel", d: "M74 124 L98 124 L98 139 Q98 146 91 146 L81 146 Q74 146 74 139 Z", at: [86, 139], hit: [66, 131, 40, 22] }]),
    ROOF_END_ON,
    { code: "rear_windshield", d: "M108.5 33 C128 28 192 28 211.5 33 L224 62 C200 58 120 58 96 62 Z", at: [160, 45] },
    ...both([
      { code: "rear_left_fender", d: "M96 62 L92 72 C88 72 82 73 76 76 C80 69 88 63 96 62 Z", at: [86, 69], hit: [70, 58, 22, 15] },
      { code: "left_mirror", d: "M95 55 L72 50 Q64 50 64 57 Q64 65 72 65 L88 63 Z", at: [76, 57], hit: [54, 42, 38, 16] },
    ]),
    { code: "trunk_lid", d: "M96 62 C120 58 200 58 224 62 L228 72 L206 76 L204 99 L116 99 L114 76 L92 72 Z", at: [160, 70] },
    { code: "rear_bumper", d: "M72 91 C84 93 100 94 116 92 L116 99 L204 99 L204 92 C220 94 236 93 248 91 L250 118 C250 128 246 130 238 130 L82 130 C74 130 70 128 70 118 Z", at: [160, 114] },
    ...both([{ code: "left_taillight", d: "M76 76 C82 73 88 72 92 72 L114 76 L116 92 C100 94 84 93 72 91 C72 86 73 80 76 76 Z", at: [94, 83], hit: [62, 74, 54, 20] }]),
  ],
  decor: [
    { kind: "plate", d: "M136 81 L184 81 L184 94 L136 94 Z" },
    { kind: "line", d: "M88 122 L232 122" },
  ],
  outline: "M112 26 C128 20 192 20 208 26 L224 62 C234 64 242 70 246 78 C249 88 250 104 250 118 C250 128 246 130 238 130 L82 130 C74 130 70 128 70 118 C70 104 71 88 74 78 C78 70 86 64 96 62 Z",
};

// ───────────────────────── من فوق (المقدمة لليسار، فيمين السيارة لأعلى)
const TOP: CarView = {
  parts: [
    ...both([{ code: "right_mirror", d: "M117 28 L113 17 Q115 12 121 13 L131 19 L131 28 Z", at: [122, 20], hit: [104, 4, 36, 23] }], "y"),
    { code: "front_bumper", d: "M36 33 C18 42 12 60 12 80 C12 100 18 118 36 127 L42 114 C33 104 30 92 30 80 C30 68 33 56 42 46 Z", at: [21, 80], hit: [2, 52, 28, 56] },
    { code: "hood", d: "M57 42 C42 46 30 60 30 80 C30 100 42 114 57 118 L112 116 C106 104 104 92 104 80 C104 68 106 56 112 44 Z", at: [68, 80] },
    { code: "windshield", d: "M112 44 C106 56 104 68 104 80 C104 92 106 104 112 116 L140 108 C137 98 136 90 136 80 C136 70 137 62 140 52 Z", at: [120, 80] },
    { code: "roof", d: "M140 52 C137 62 136 70 136 80 C136 90 137 98 140 108 L206 108 C209 98 210 90 210 80 C210 70 209 62 206 52 Z", at: [173, 80] },
    { code: "rear_windshield", d: "M206 52 C209 62 210 70 210 80 C210 90 209 98 206 108 L238 115 C242 104 243 92 243 80 C243 68 242 56 238 45 Z", at: [227, 80] },
    { code: "trunk_lid", d: "M238 45 C242 56 243 68 243 80 C243 92 242 104 238 115 L286 113 C293 104 296 92 296 80 C296 68 293 56 286 47 Z", at: [268, 80] },
    { code: "rear_bumper", d: "M300 41 C307 52 308 66 308 80 C308 94 307 108 300 119 L286 113 C293 104 296 92 296 80 C296 68 293 56 286 47 Z", at: [302, 80], hit: [296, 52, 22, 56] },
    ...both(
      [
        { code: "front_right_fender", d: "M60 29 C78 27 96 27 108 27 L112 44 L57 42 Z", at: [86, 35] },
        { code: "front_right_door", d: "M108 27 L170 27 L170 52 L140 52 L112 44 Z", at: [146, 35] },
        { code: "rear_right_door", d: "M170 27 L224 27 L238 45 L206 52 L170 52 Z", at: [198, 35] },
        { code: "rear_right_fender", d: "M224 27 C244 27 262 28 274 31 L273 45.5 L238 45 Z", at: [252, 36] },
        { code: "right_headlight", d: "M36 33 C44 30 52 29 60 29 L57 42 C51 43 46 45 42 48 Z", at: [49, 36], hit: [28, 16, 30, 28] },
        { code: "right_taillight", d: "M274 31 C286 31 295 34 300 41 L286 47 L273 45.5 Z", at: [286, 39], hit: [274, 16, 34, 30] },
      ],
      "y",
    ),
  ],
  decor: [
    { kind: "glass", d: "M126 42 L166 42 L166 48 L142 48 Z" },
    { kind: "glass", d: "M174 42 L226 42 L205 48 L174 48 Z" },
    { kind: "glass", d: mirrorPath("M126 42 L166 42 L166 48 L142 48 Z", "y") },
    { kind: "glass", d: mirrorPath("M174 42 L226 42 L205 48 L174 48 Z", "y") },
    { kind: "line", d: "M52 62 C66 58 82 56 98 56" },
    { kind: "line", d: "M52 98 C66 102 82 104 98 104" },
  ],
  outline:
    "M36 33 C44 30 52 29 60 29 C78 27 96 27 108 27 L224 27 C244 27 262 28 274 31 C286 31 295 34 300 41 C307 52 308 66 308 80 C308 94 307 108 300 119 C295 126 286 129 274 129 C262 132 244 133 224 133 L108 133 C96 133 78 133 60 131 C52 131 44 130 36 127 C18 118 12 100 12 80 C12 60 18 42 36 33 Z",
};

export const CAR_VIEWS: Record<ViewKey, CarView> = { front: FRONT, right: RIGHT, back: BACK, left: LEFT, top: TOP };

const HOME: Record<string, ViewKey> = {
  front_bumper: "front",
  left_headlight: "front",
  right_headlight: "front",
  hood: "front",
  windshield: "front",
  roof: "top",
  rear_windshield: "back",
  trunk_lid: "back",
  left_taillight: "back",
  right_taillight: "back",
  rear_bumper: "back",
};

/** أوضح منظر للجزء. الضرر يُحسب في عدّاد هذا المنظر وحده حتى لا يتكرر، وإن كان الجزء يتلوّن في كل منظر يظهر فيه. */
export function homeView(code: string): ViewKey {
  return HOME[code] ?? (code.includes("right") ? "right" : "left");
}

/** ينتقل في حلقة: +1 التالي، -1 السابق. */
export function turn(view: ViewKey, step: 1 | -1): ViewKey {
  return VIEW_KEYS[(VIEW_KEYS.indexOf(view) + step + VIEW_KEYS.length) % VIEW_KEYS.length];
}

export function countByView(codes: string[]): Record<ViewKey, number> {
  const out: Record<ViewKey, number> = { front: 0, right: 0, back: 0, left: 0, top: 0 };
  for (const c of codes) out[homeView(c)] += 1;
  return out;
}
