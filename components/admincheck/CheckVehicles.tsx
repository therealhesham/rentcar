"use client";

import { useState, type FormEvent } from "react";
import type { VehicleDetail, VehicleHit } from "@/lib/check/api";
import { VehicleDamages } from "./VehicleDamages";
import { CheckCard, CheckError, dateTime } from "./ui";
import { useCheckQuery } from "./useCheckQuery";

export function CheckVehicles() {
  const [input, setInput] = useState("");
  const [term, setTerm] = useState("");
  const [plate, setPlate] = useState<string | null>(null);

  const hits = useCheckQuery<{ items: VehicleHit[] }>(term.length >= 2 ? `vehicles/lookup?q=${encodeURIComponent(term)}` : null);
  const detail = useCheckQuery<VehicleDetail>(plate ? `vehicles/by-plate?plate=${encodeURIComponent(plate)}` : null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setPlate(null);
    setTerm(input.trim());
  };

  return (
    <div className="space-y-5">
      <CheckCard>
        <form onSubmit={submit} className="flex flex-wrap gap-3">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="جزء من رقم اللوحة (حرفان على الأقل)"
            className="min-w-[240px] flex-1 rounded-xl border border-outline-variant/40 bg-white px-3 py-2 text-sm"
            dir="auto"
          />
          <button type="submit" disabled={input.trim().length < 2} className="rounded-xl bg-primary px-5 py-2 text-sm font-bold text-on-primary disabled:opacity-50">
            بحث
          </button>
        </form>
      </CheckCard>

      {hits.error ? <CheckError error={hits.error} onRetry={hits.reload} /> : null}
      {term.length >= 2 && hits.data ? (
        <CheckCard title={`النتائج (${hits.data.items.length})`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-start text-sm">
              <thead>
                <tr className="border-b border-outline-variant/40 text-on-surface-variant">
                  <th className="px-3 py-2 font-bold">اللوحة</th>
                  <th className="px-3 py-2 font-bold">الموديل</th>
                  <th className="px-3 py-2 font-bold">اللون</th>
                  <th className="px-3 py-2 font-bold">الحالة</th>
                  <th className="px-3 py-2 font-bold">الفرع</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {hits.data.items.map((v) => (
                  <tr key={v.id} className="border-b border-outline-variant/20 last:border-0">
                    <td className="px-3 py-2 font-bold" dir="auto">{v.plate}</td>
                    <td className="px-3 py-2">{v.carModel || "—"}</td>
                    <td className="px-3 py-2">{v.color ?? "—"}</td>
                    <td className="px-3 py-2">{v.statusLabel}</td>
                    <td className="px-3 py-2">{v.currentBranch ?? "—"}</td>
                    <td className="px-3 py-2 text-end">
                      <button type="button" onClick={() => setPlate(v.plate)} className="rounded-lg border border-primary/40 px-3 py-1 text-xs font-bold text-primary hover:bg-primary/5">
                        التفاصيل
                      </button>
                    </td>
                  </tr>
                ))}
                {hits.data.items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-on-surface-variant">لا توجد نتائج.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </CheckCard>
      ) : null}

      {plate ? (
        detail.error ? (
          <CheckError error={detail.error} onRetry={detail.reload} />
        ) : detail.data ? (
          <CheckCard title={`تفاصيل ${detail.data.plate}`}>
            <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <Item label="الموديل" value={detail.data.carModel || "—"} />
              <Item label="الحالة" value={detail.data.statusLabel} />
              <Item label="الفرع الحالي" value={detail.data.currentBranch ?? "—"} />
              <Item label="اللون" value={detail.data.color ?? "—"} />
            </dl>
            {detail.data.openMovement ? (
              <div className="mt-4 rounded-xl bg-amber-50 p-3 text-sm">
                <p className="mb-2 font-extrabold text-amber-800">حركة مفتوحة (خارج الفرع)</p>
                <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Item label="رقم العقد" value={detail.data.openMovement.contractNumber ?? "—"} />
                  <Item label="العميل" value={detail.data.openMovement.clientName ?? "—"} />
                  <Item label="فتحت في" value={dateTime(detail.data.openMovement.openedAt)} />
                  <Item label="فرع الخروج" value={detail.data.openMovement.branchOut ?? "—"} />
                  <Item label="عدّاد الخروج" value={detail.data.openMovement.meterReadingOut ?? "—"} />
                  <Item label="الوقود عند الخروج" value={detail.data.openMovement.fuelLevelOut ?? "—"} />
                </dl>
              </div>
            ) : (
              <p className="mt-4 text-sm text-on-surface-variant">لا توجد حركة مفتوحة لهذه السيارة.</p>
            )}
          </CheckCard>
        ) : (
          <p className="text-sm text-on-surface-variant">جارٍ التحميل…</p>
        )
      ) : null}

      {plate && detail.data ? <VehicleDamages key={plate} plate={plate} /> : null}
    </div>
  );
}

function Item({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-on-surface-variant">{label}</dt>
      <dd className="font-bold">{value}</dd>
    </div>
  );
}
