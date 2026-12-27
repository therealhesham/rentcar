"use client";

import { useEffect, useRef, useState } from "react";
import type { VehicleDamage } from "@/lib/check/api";
import { homeView, type ViewKey } from "@/lib/check/car-views";
import { DAMAGE_ORIGIN_LABELS, damageKind, partLabel } from "@/lib/check/damage-parts";
import { DamageCar } from "./DamageCar";
import { CheckCard, CheckError, dateTime } from "./ui";
import { useCheckQuery } from "./useCheckQuery";

/** الأضرار القائمة على السيارة: الرسمة الدوّارة وقائمتها. اختيار جزء من أيهما يبرزه في الآخر. */
export function VehicleDamages({ plate }: { plate: string }) {
  const { data, error, reload } = useCheckQuery<{ items: VehicleDamage[] }>(`vehicles/damages?plate=${encodeURIComponent(plate)}`);
  const [view, setView] = useState<ViewKey>("front");
  const [selectedPart, setSelectedPart] = useState<string | null>(null);

  if (error) return <CheckError error={error} onRetry={reload} />;
  if (!data) return <p className="text-sm text-on-surface-variant">جارٍ تحميل الأضرار…</p>;

  const { items } = data;
  const toggle = (part: string) => setSelectedPart((s) => (s === part ? null : part));

  return (
    <CheckCard title={`الأضرار القائمة (${items.length})`}>
      <p className="mb-3 text-xs text-on-surface-variant">اسحب السيارة يميناً أو يساراً لتدويرها، واضغط على الجزء المتلوّن لعرض أضراره.</p>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(320px,420px)_1fr]">
        <DamageCar view={view} onChangeView={setView} items={items} selectedPart={selectedPart} onSelectPart={toggle} />
        {items.length === 0 ? (
          <p className="text-sm text-on-surface-variant">لا توجد أضرار قائمة مسجّلة على هذه السيارة.</p>
        ) : (
          <ol className="space-y-3">
            {items.map((d, i) => (
              <DamageRow
                key={d.id}
                damage={d}
                number={i + 1}
                selected={selectedPart === d.partCode}
                onSelect={() => {
                  if (selectedPart !== d.partCode) setView(homeView(d.partCode));
                  toggle(d.partCode);
                }}
              />
            ))}
          </ol>
        )}
      </div>
    </CheckCard>
  );
}

function DamageRow({ damage: d, number, selected, onSelect }: { damage: VehicleDamage; number: number; selected: boolean; onSelect: () => void }) {
  const kind = damageKind(d.kind);
  const ref = useRef<HTMLLIElement>(null);

  // الاختيار من الرسمة قد يكون لصف خارج الشاشة
  useEffect(() => {
    if (selected) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);

  return (
    <li
      ref={ref}
      className={`rounded-xl border p-3 text-sm ${selected ? "border-primary bg-primary/5" : "border-outline-variant/30 bg-white"}`}
    >
      <button type="button" onClick={onSelect} aria-pressed={selected} className="flex w-full items-center gap-3 text-start">
        {/* نفس علامة الرسمة: حلقة بلون نوع الضرر */}
        <span className="h-3.5 w-3.5 shrink-0 rounded-full border-[3px] bg-white" style={{ borderColor: kind.color }} />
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
