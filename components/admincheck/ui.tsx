import type { ReactNode } from "react";
import type { CheckApiError } from "@/lib/check/api";

export function CheckError({ error, onRetry }: { error: CheckApiError; onRetry?: () => void }) {
  return (
    <div className="rounded-2xl border border-error/30 bg-error/5 p-4 text-sm text-error" role="alert">
      <p className="font-bold">{error.message}</p>
      {error.status === 401 ? <p className="mt-1">انتهت الجلسة، سجّل الدخول من جديد.</p> : null}
      {error.status === 403 ? <p className="mt-1">لا تملك صلاحية هذه البيانات في نظام التشييك.</p> : null}
      {onRetry ? (
        <button type="button" onClick={onRetry} className="mt-2 rounded-lg border border-error/40 px-3 py-1 text-xs font-bold">
          إعادة المحاولة
        </button>
      ) : null}
    </div>
  );
}

export function CheckCard({ title, children, className = "" }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-outline-variant/30 bg-surface-container-low p-4 ${className}`}>
      {title ? <h2 className="mb-3 text-sm font-extrabold text-on-surface-variant">{title}</h2> : null}
      {children}
    </section>
  );
}

export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: "warn" | "bad" }) {
  const cls = tone === "bad" ? "text-error" : tone === "warn" ? "text-amber-700" : "text-on-surface";
  return (
    <div className="rounded-xl bg-surface-container p-3">
      <div className="text-xs text-on-surface-variant">{label}</div>
      <div className={`mt-1 text-xl font-extrabold tabular-nums ${cls}`}>{value}</div>
    </div>
  );
}

export const money = (n: number) =>
  new Intl.NumberFormat("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n);

export const dateTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" }) : "—";
