"use client";

import { useMemo, useState } from "react";
import type { CashBranchSummary, CashHistory } from "@/lib/check/api";
import { CheckCard, CheckError, Stat, dateTime, money } from "./ui";
import { useCheckQuery } from "./useCheckQuery";

const TYPE_LABEL: Record<string, string> = { feed: "تغذية", handover: "تسليم" };
const STATUS_LABEL: Record<string, string> = { pending: "معلّقة", accepted: "مقبولة", rejected: "مرفوضة" };
const STATUS_CLS: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  accepted: "bg-primary-container/50 text-on-primary-container",
  rejected: "bg-error/10 text-error",
};

export function CheckCash() {
  const [branch, setBranch] = useState("*");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  const summary = useCheckQuery<{ branches: CashBranchSummary[] }>("cash/summary");

  const historyPath = useMemo(() => {
    const p = new URLSearchParams({ branch, page: String(page), limit: "25" });
    if (type) p.set("type", type);
    if (status) p.set("status", status);
    return `cash/history?${p.toString()}`;
  }, [branch, type, status, page]);
  const history = useCheckQuery<CashHistory>(historyPath);

  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <CheckCard title="أرصدة الفروع">
        {summary.error ? (
          summary.error.status === 403 ? (
            <p className="text-sm text-on-surface-variant">أرصدة كل الفروع لحسابات المحاسبة والمشرفين فقط.</p>
          ) : (
            <CheckError error={summary.error} onRetry={summary.reload} />
          )
        ) : summary.loading ? (
          <p className="text-sm text-on-surface-variant">جارٍ التحميل…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-start text-sm">
              <thead>
                <tr className="border-b border-outline-variant/40 text-on-surface-variant">
                  <th className="px-3 py-2 font-bold">الفرع</th>
                  <th className="px-3 py-2 font-bold">الرصيد</th>
                  <th className="px-3 py-2 font-bold">الحالة</th>
                  <th className="px-3 py-2 font-bold">معلّق</th>
                  <th className="px-3 py-2 font-bold">مراجعة</th>
                </tr>
              </thead>
              <tbody>
                {(summary.data?.branches ?? []).map((b) => (
                  <tr key={b.id} className="border-b border-outline-variant/20 last:border-0">
                    <td className="px-3 py-2 font-bold">{b.name}</td>
                    <td className="px-3 py-2 tabular-nums" dir="ltr">{money(b.balance)}</td>
                    <td className="px-3 py-2">{b.status === "frozen" ? "مجمّدة" : "نشطة"}</td>
                    <td className="px-3 py-2 tabular-nums">{b.pendingRequests}</td>
                    <td className="px-3 py-2">{b.hasReviewIssue ? "⚠ يحتاج مراجعة" : "—"}</td>
                  </tr>
                ))}
                {summary.data && summary.data.branches.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-on-surface-variant">لا توجد فروع.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        )}
      </CheckCard>

      <CheckCard title="سجل العهدة">
        <div className="mb-4 flex flex-wrap gap-3 text-sm">
          <label className="flex items-center gap-2">
            <span className="text-on-surface-variant">الفرع</span>
            <select value={branch} onChange={(e) => reset(setBranch)(e.target.value)} className="rounded-lg border border-outline-variant/40 bg-white px-2 py-1.5">
              <option value="*">كل الفروع</option>
              {(summary.data?.branches ?? []).map((b) => (
                <option key={b.id} value={b.name}>{b.name}</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <span className="text-on-surface-variant">النوع</span>
            <select value={type} onChange={(e) => reset(setType)(e.target.value)} className="rounded-lg border border-outline-variant/40 bg-white px-2 py-1.5">
              <option value="">الكل</option>
              <option value="feed">تغذية</option>
              <option value="handover">تسليم</option>
            </select>
          </label>
          <label className="flex items-center gap-2">
            <span className="text-on-surface-variant">الحالة</span>
            <select value={status} onChange={(e) => reset(setStatus)(e.target.value)} className="rounded-lg border border-outline-variant/40 bg-white px-2 py-1.5">
              <option value="">الكل</option>
              <option value="pending">معلّقة</option>
              <option value="accepted">مقبولة</option>
              <option value="rejected">مرفوضة</option>
            </select>
          </label>
        </div>

        {history.error ? (
          <CheckError error={history.error} onRetry={history.reload} />
        ) : (
          <>
            {history.data ? (
              <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="تغذية مقبولة" value={money(history.data.summary.feedAcceptedTotal)} />
                <Stat label="تسليم مقبول" value={money(history.data.summary.handoverAcceptedTotal)} />
                <Stat label="معلّق" value={money(history.data.summary.pendingTotal)} tone={history.data.summary.pendingTotal ? "warn" : undefined} />
                <Stat label="للمراجعة" value={history.data.summary.reviewCount} tone={history.data.summary.reviewCount ? "bad" : undefined} />
              </div>
            ) : null}

            <div className={`overflow-x-auto ${history.loading ? "opacity-60" : ""}`}>
              <table className="w-full min-w-[820px] text-start text-sm">
                <thead>
                  <tr className="border-b border-outline-variant/40 text-on-surface-variant">
                    <th className="px-3 py-2 font-bold">#</th>
                    <th className="px-3 py-2 font-bold">الفرع</th>
                    <th className="px-3 py-2 font-bold">النوع</th>
                    <th className="px-3 py-2 font-bold">المبلغ</th>
                    <th className="px-3 py-2 font-bold">من</th>
                    <th className="px-3 py-2 font-bold">إلى</th>
                    <th className="px-3 py-2 font-bold">الحالة</th>
                    <th className="px-3 py-2 font-bold">التاريخ</th>
                  </tr>
                </thead>
                <tbody>
                  {(history.data?.items ?? []).map((t) => (
                    <tr key={t.id} className="border-b border-outline-variant/20 align-top last:border-0">
                      <td className="px-3 py-2 tabular-nums" dir="ltr">{t.id}</td>
                      <td className="px-3 py-2">{t.branch}</td>
                      <td className="px-3 py-2">{TYPE_LABEL[t.type] ?? t.type}</td>
                      <td className="px-3 py-2 font-bold tabular-nums" dir="ltr">{money(t.amount)}</td>
                      <td className="px-3 py-2">{t.sender?.name ?? "—"}</td>
                      <td className="px-3 py-2">{t.receiver?.name ?? "—"}</td>
                      <td className="px-3 py-2">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_CLS[t.status] ?? ""}`}>
                          {STATUS_LABEL[t.status] ?? t.status}
                        </span>
                        {t.requiresReview ? <span className="ms-1 text-xs text-error">⚠ مراجعة</span> : null}
                        {t.rejectionReason ? <div className="mt-1 text-xs text-on-surface-variant">{t.rejectionReason}</div> : null}
                      </td>
                      <td className="px-3 py-2 text-xs text-on-surface-variant">{dateTime(t.createdAt)}</td>
                    </tr>
                  ))}
                  {history.data && history.data.items.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-3 py-8 text-center text-on-surface-variant">لا توجد عمليات.</td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>

            {history.data && history.data.totalPages > 1 ? (
              <div className="mt-4 flex items-center justify-between text-sm">
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-outline-variant/40 px-3 py-1.5 disabled:opacity-40">
                  السابق
                </button>
                <span className="tabular-nums">{history.data.page} / {history.data.totalPages}</span>
                <button type="button" disabled={page >= history.data.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-outline-variant/40 px-3 py-1.5 disabled:opacity-40">
                  التالي
                </button>
              </div>
            ) : null}
          </>
        )}
      </CheckCard>
    </div>
  );
}
