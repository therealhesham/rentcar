"use client";

import { useState } from "react";
import type { VehicleDamage } from "@/lib/check/api";
import { DAMAGE_ORIGIN_LABELS, DAMAGE_PARTS, SKETCH_VIEWBOX, damageKind, partLabel } from "@/lib/check/damage-parts";
import { CheckCard, CheckError, dateTime } from "./ui";
import { useCheckQuery } from "./useCheckQuery";

/** الأضرار القائمة على السيارة: علاماتها على الكروكي وقائمتها. اختيار ضرر من أيهما يبرزه في الآخر. */
export function VehicleDamages({ plate }: { plate: string }) {
  const { data, error, reload } = useCheckQuery<{ items: VehicleDamage[] }>(`vehicles/damages?plate=${encodeURIComponent(plate)}`);
  const [selected, setSelected] = useState<number | null>(null);

  if (error) return <CheckError error={error} onRetry={reload} />;
  if (!data) return <p className="text-sm text-on-surface-variant">جارٍ تحميل الأضرار…</p>;

  const { items } = data;
  const toggle = (id: number) => setSelected((s) => (s === id ? null : id));

  return (
    <CheckCard title={`الأضرار القائمة (${items.length})`}>
      <div className="grid gap-5 md:grid-cols-[220px_1fr]">
        <Sketch items={items} selected={selected} onSelect={toggle} />
        {items.length === 0 ? (
          <p className="text-sm text-on-surface-variant">لا توجد أضرار قائمة مسجّلة على هذه السيارة.</p>
        ) : (
          <ol className="space-y-3">
            {items.map((d, i) => (
              <DamageRow key={d.id} damage={d} number={i + 1} selected={selected === d.id} onSelect={() => toggle(d.id)} />
            ))}
          </ol>
        )}
      </div>
    </CheckCard>
  );
}

function Sketch({ items, selected, onSelect }: { items: VehicleDamage[]; selected: number | null; onSelect: (id: number) => void }) {
  const { width, height } = SKETCH_VIEWBOX;
  const damaged = new Set(items.map((d) => d.partCode));
  // العلامة المختارة تُرسم أخيراً لتظهر فوق ما يجاورها
  const markers = items.map((damage, i) => ({ damage, number: i + 1 })).sort((a, b) => Number(a.damage.id === selected) - Number(b.damage.id === selected));

  return (
    // dir=ltr: يسار الكروكي هو يسار السيارة دائماً، والأرقام داخل العلامات تتوسط كما هي
    <figure dir="ltr" className="mx-auto w-full max-w-[220px]">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="group" aria-label="كروكي السيارة من الأعلى ومواضع الأضرار">
        {DAMAGE_PARTS.map((p) => (
          <path
            key={p.code}
            d={p.path}
            strokeWidth={1}
            strokeLinejoin="round"
            className={damaged.has(p.code) ? "fill-amber-100 stroke-amber-600" : "fill-white stroke-outline-variant"}
          >
            <title>{p.label}</title>
          </path>
        ))}
        {markers.map(({ damage: d, number }) => {
          const kind = damageKind(d.kind);
          const active = selected === d.id;
          return (
            <g
              key={d.id}
              transform={`translate(${d.posX * width} ${d.posY * height})`}
              role="button"
              tabIndex={0}
              aria-pressed={active}
              aria-label={`${number}: ${partLabel(d.partCode)}، ${kind.label}`}
              onClick={() => onSelect(d.id)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                onSelect(d.id);
              }}
              className="cursor-pointer outline-none [&:focus-visible>circle]:stroke-black"
            >
              <circle r={active ? 11 : 8} fill={kind.color} stroke="#fff" strokeWidth={2} />
              <text textAnchor="middle" dominantBaseline="central" fontSize={active ? 11 : 9} fontWeight={700} fill="#fff">
                {number}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption dir="rtl" className="mt-2 text-center text-xs text-on-surface-variant">
        منظر من الأعلى، مقدمة السيارة لأعلى
      </figcaption>
    </figure>
  );
}

function DamageRow({ damage: d, number, selected, onSelect }: { damage: VehicleDamage; number: number; selected: boolean; onSelect: () => void }) {
  const kind = damageKind(d.kind);
  return (
    <li className={`rounded-xl border p-3 text-sm ${selected ? "border-primary bg-primary/5" : "border-outline-variant/30 bg-white"}`}>
      <button type="button" onClick={onSelect} aria-pressed={selected} className="flex w-full items-center gap-3 text-start">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ backgroundColor: kind.color }}>
          {number}
        </span>
        <span className="font-bold">
          {partLabel(d.partCode)}: {kind.label}
        </span>
      </button>
      {d.description ? <p className="mt-2 whitespace-pre-wrap break-words">{d.description}</p> : null}
      <p className="mt-1 text-xs text-on-surface-variant">
        {DAMAGE_ORIGIN_LABELS[d.origin] ?? d.origin} · {d.recordedByName} · {dateTime(d.recordedAt)}
      </p>
      {d.photos.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-2">
          {d.photos.map((url, i) => (
            <li key={url}>
              <a href={url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg border border-outline-variant/40">
                {/* eslint-disable-next-line @next/next/no-img-element -- صور التشييك في حاوية أخرى غير مضافة إلى remotePatterns */}
                <img src={url} alt={`صورة ${i + 1} للضرر ${number}`} loading="lazy" className="h-20 w-20 object-cover" />
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}
