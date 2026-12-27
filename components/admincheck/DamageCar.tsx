"use client";

import { useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent, type SVGProps } from "react";
import type { VehicleDamage } from "@/lib/check/api";
import { CAR_VIEWS, VIEW_BOX, VIEW_KEYS, VIEW_LABELS, countByView, turn, type Decor, type ViewKey } from "@/lib/check/car-views";
import { damageKind, partGroup, partLabel } from "@/lib/check/damage-parts";

// ألوان تطبيق الموظفين حرفياً (theme.ts و CarTurntable.tsx) حتى تتطابق الرسمتان، لا ألوان لوحة الإدارة.
const INK = "#1F3B5C";
const LINE = "#A9C0D8";
const STAGE = "#EDF3F9";
const DAMAGED = { fill: "#F3E0B5", stroke: "#A8690F" };
const GROUP_FILL: Record<string, string> = { glass: "#C7DAEC", wheel: "#5F7C9B", light: "#FFF9E8", mirror: "#E4ECF4" };
const DECOR: Record<Decor["kind"], SVGProps<SVGPathElement>> = {
  glass: { fill: "#C7DAEC" },
  dark: { fill: "#8CA3BA" },
  plate: { fill: "#FFFFFF", stroke: LINE, strokeWidth: 1 },
  line: { fill: "none", stroke: LINE, strokeWidth: 1.2, strokeLinecap: "round" },
  handle: { fill: "none", stroke: INK, strokeWidth: 2, strokeLinecap: "round" },
  rim: { fill: STAGE },
};

/** زاوية الحافة عند تبديل المنظر، وأقل سحب (px) يبدّله. */
const EDGE = 84;
const SWIPE = 44;
const DRAG_START = 8;

const rotate = (deg: number) => `perspective(900px) rotateY(${deg}deg)`;
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** العلامات على جزء واحد، مفروشة أفقياً حتى لا تتراكب. ما زاد عن ثلاث يُختصر رقماً. */
function PartMarks({ at, items }: { at: [number, number]; items: VehicleDamage[] }) {
  const shown = items.length > 3 ? items.slice(0, 2) : items;
  const extra = items.length - shown.length;
  const slots = shown.length + (extra ? 1 : 0);
  const x = (i: number) => at[0] + (i - (slots - 1) / 2) * 13;
  return (
    <>
      {shown.map((d, i) => (
        <circle key={d.id} cx={x(i)} cy={at[1]} r={4.5} fill="#fff" stroke={damageKind(d.kind).color} strokeWidth={2.5} />
      ))}
      {extra ? (
        <>
          <circle cx={x(slots - 1)} cy={at[1]} r={6} fill="#1B2733" />
          <text x={x(slots - 1)} y={at[1] + 3} fontSize={8} fontWeight={700} fill="#fff" textAnchor="middle" direction="ltr">
            {`+${extra}`}
          </text>
        </>
      ) : null}
    </>
  );
}

function CarDrawing({ view, items, selectedPart, onSelectPart }: { view: ViewKey; items: VehicleDamage[]; selectedPart: string | null; onSelectPart: (code: string) => void }) {
  const { parts, decor, outline } = CAR_VIEWS[view];
  const side = view === "left" || view === "right";
  const on = (code: string) => items.filter((d) => d.partCode === code);

  return (
    <svg viewBox={`0 0 ${VIEW_BOX.width} ${VIEW_BOX.height}`} className="block h-auto w-full" role="group" aria-label={`رسمة السيارة، منظر ${VIEW_LABELS[view]}`}>
      {view === "top" ? null : <ellipse cx={160} cy={side ? 141 : 146} rx={side ? 150 : 104} ry={5} fill={INK} fillOpacity={0.09} />}
      <path d={outline} fill="#fff" />
      {parts.map((p) => {
        const here = on(p.code);
        if (here.length === 0) {
          return (
            <path key={p.code} d={p.d} fill={GROUP_FILL[partGroup(p.code) ?? ""] ?? "#fff"} stroke={LINE} strokeWidth={1} strokeLinejoin="round">
              <title>{partLabel(p.code)}</title>
            </path>
          );
        }
        const active = selectedPart === p.code;
        return (
          <path
            key={p.code}
            d={p.d}
            fill={DAMAGED.fill}
            stroke={DAMAGED.stroke}
            strokeWidth={active ? 3 : 1.6}
            strokeLinejoin="round"
            role="button"
            tabIndex={0}
            aria-pressed={active}
            aria-label={`${partLabel(p.code)}: ${here.map((d) => damageKind(d.kind).label).join("، ")}`}
            onClick={() => onSelectPart(p.code)}
            onKeyDown={(e: KeyboardEvent) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              onSelectPart(p.code);
            }}
            className="cursor-pointer outline-none focus-visible:stroke-black"
          >
            <title>{partLabel(p.code)}</title>
          </path>
        );
      })}
      <g pointerEvents="none">
        {decor.map((x, i) => (
          <path key={i} d={x.d} {...DECOR[x.kind]} />
        ))}
        <path d={outline} fill="none" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
      </g>
      {/* مساحة ضغط أكبر من الرسم للأجزاء الرفيعة، للمتضرر منها فقط */}
      {parts.map((p) =>
        p.hit && on(p.code).length > 0 ? (
          <rect key={p.code} x={p.hit[0]} y={p.hit[1]} width={p.hit[2]} height={p.hit[3]} fill="#fff" fillOpacity={0} onClick={() => onSelectPart(p.code)} className="cursor-pointer">
            <title>{partLabel(p.code)}</title>
          </rect>
        ) : null,
      )}
      <g pointerEvents="none">
        {parts.map((p) => {
          const here = on(p.code);
          return here.length ? <PartMarks key={p.code} at={p.at} items={here} /> : null;
        })}
      </g>
    </svg>
  );
}

type Props = {
  view: ViewKey;
  onChangeView: (view: ViewKey) => void;
  items: VehicleDamage[];
  selectedPart: string | null;
  onSelectPart: (code: string) => void;
};

/** نفس سيارة تطبيق الموظفين: تدور بالسحب بين خمسة مناظر، والجزء المتضرر يتلوّن ويُضغط. */
export function DamageCar({ view, onChangeView, items, selectedPart, onSelectPart }: Props) {
  const car = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; active: boolean } | null>(null);
  const direction = useRef<1 | -1>(1);
  const shownView = useRef(view);
  const counts = countByView(items.map((d) => d.partCode));

  // المنظر الجديد يدخل من الحافة المقابلة لاتجاه الدوران
  useLayoutEffect(() => {
    if (shownView.current === view) return;
    shownView.current = view;
    const el = car.current;
    if (!el) return;
    el.getAnimations().forEach((a) => a.cancel());
    el.style.transform = "";
    if (!reducedMotion()) el.animate([{ transform: rotate(-direction.current * EDGE) }, { transform: rotate(0) }], { duration: 220, easing: "ease-out" });
  }, [view]);

  const goTo = (next: ViewKey, dir: 1 | -1) => {
    direction.current = dir;
    const el = car.current;
    if (!el || reducedMotion()) {
      if (el) el.style.transform = "";
      onChangeView(next);
      return;
    }
    const from = el.style.transform || rotate(0);
    el.getAnimations().forEach((a) => a.cancel());
    el.animate([{ transform: from }, { transform: rotate(dir * EDGE) }], { duration: 130, easing: "ease-in", fill: "forwards" }).finished.then(
      () => onChangeView(next),
      () => undefined, // أُلغيت بحركة أحدث
    );
  };

  const settle = () => {
    const el = car.current;
    if (!el || !el.style.transform) return;
    const from = el.style.transform;
    el.style.transform = "";
    if (!reducedMotion()) el.animate([{ transform: from }, { transform: rotate(0) }], { duration: 160, easing: "ease-out" });
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button === 0) drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, active: false };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (!d.active) {
      if (Math.abs(dx) < DRAG_START || Math.abs(dx) < Math.abs(e.clientY - d.y)) return;
      // الالتقاط بعد بدء السحب فقط: الضغطة العادية تصل للجزء، ونهاية السحب لا تُحسب ضغطة عليه
      d.active = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (car.current && !reducedMotion()) car.current.style.transform = rotate(Math.max(-70, Math.min(70, dx * 0.4)));
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.active) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) < SWIPE) return settle();
    const dir = dx > 0 ? 1 : -1;
    goTo(turn(view, dir), dir);
  };

  return (
    <div className="space-y-3">
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          drag.current = null;
          settle();
        }}
        className="cursor-grab touch-pan-y select-none overflow-hidden rounded-3xl px-1.5 py-3.5 active:cursor-grabbing"
        style={{ backgroundColor: STAGE }}
      >
        <div ref={car}>
          <CarDrawing view={view} items={items} selectedPart={selectedPart} onSelectPart={onSelectPart} />
        </div>
      </div>

      <div className="flex gap-1">
        {VIEW_KEYS.map((k) => {
          const on = k === view;
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              aria-label={`${VIEW_LABELS[k]}${counts[k] ? `، عدد الأضرار ${counts[k]}` : ""}`}
              onClick={() => {
                if (!on) goTo(k, VIEW_KEYS.indexOf(k) > VIEW_KEYS.indexOf(view) ? 1 : -1);
              }}
              className={`flex min-h-14 flex-1 flex-col items-center gap-1 rounded-2xl py-1.5 text-xs ${counts[k] ? "justify-start" : "justify-center"} ${on ? "font-bold" : "font-medium hover:bg-black/5"}`}
              style={on ? { backgroundColor: "#E6EEF7", color: INK } : { color: "#5C6B7A" }}
            >
              <span className="whitespace-nowrap">{VIEW_LABELS[k]}</span>
              {counts[k] ? (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums" style={{ backgroundColor: DAMAGED.fill, color: DAMAGED.stroke }}>
                  {counts[k]}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <p className="flex items-center justify-center gap-2 text-xs" style={{ color: "#5C6B7A" }}>
        <span className="h-3 w-[18px] rounded border-[1.5px]" style={{ backgroundColor: DAMAGED.fill, borderColor: DAMAGED.stroke }} />
        جزء عليه ضرر قائم
      </p>
    </div>
  );
}
