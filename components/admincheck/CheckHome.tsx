"use client";

import Link from "next/link";
import { CHECK_ROLE_LABELS, type CashBranchSummary, type CheckMe } from "@/lib/check/api";
import { CheckCard, CheckError, Stat, money } from "./ui";
import { useCheckQuery } from "./useCheckQuery";

export function CheckHome() {
  const me = useCheckQuery<CheckMe>("admin/me");
  // الملخص يحتاج صلاحية مراجعة عهدة كل الفروع؛ رفضه (403) لا يعطّل الصفحة.
  const cash = useCheckQuery<{ branches: CashBranchSummary[] }>("cash/summary");

  if (me.error) return <CheckError error={me.error} onRetry={me.reload} />;

  const user = me.data?.user;
  const branches = cash.data?.branches ?? [];
  const total = branches.reduce((s, b) => s + b.balance, 0);
  const pending = branches.reduce((s, b) => s + b.pendingRequests, 0);
  const issues = branches.filter((b) => b.hasReviewIssue).length;

  return (
    <div className="space-y-5">
      <CheckCard title="حسابي في التشييك">
        {me.loading || !user ? (
          <p className="text-sm text-on-surface-variant">جارٍ التحميل…</p>
        ) : (
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-on-surface-variant">الاسم</dt>
              <dd className="font-bold">{user.name ?? `موظف ${user.id}`}</dd>
            </div>
            <div>
              <dt className="text-xs text-on-surface-variant">الدور</dt>
              <dd className="font-bold">{CHECK_ROLE_LABELS[user.role] ?? user.role}</dd>
            </div>
            <div>
              <dt className="text-xs text-on-surface-variant">الفروع</dt>
              <dd className="font-bold">{user.branches.length ? user.branches.join("، ") : "كل الفروع"}</dd>
            </div>
          </dl>
        )}
      </CheckCard>

      <CheckCard title="عهدة الفروع">
        {cash.error ? (
          cash.error.status === 403 ? (
            <p className="text-sm text-on-surface-variant">ملخص العهدة لحسابات المحاسبة والمشرفين فقط.</p>
          ) : (
            <CheckError error={cash.error} onRetry={cash.reload} />
          )
        ) : cash.loading ? (
          <p className="text-sm text-on-surface-variant">جارٍ التحميل…</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="عدد الفروع" value={branches.length} />
            <Stat label="إجمالي الأرصدة" value={money(total)} />
            <Stat label="عمليات معلّقة" value={pending} tone={pending ? "warn" : undefined} />
            <Stat label="فروع بها إشكال" value={issues} tone={issues ? "bad" : undefined} />
          </div>
        )}
      </CheckCard>

      <div className="flex flex-wrap gap-3">
        <Link href="/admincheck/cash" className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-on-primary">
          عهدة الفروع
        </Link>
        <Link
          href="/admincheck/vehicles"
          className="rounded-xl border border-primary/40 px-4 py-2 text-sm font-bold text-primary hover:bg-primary/5"
        >
          مركبات التشييك
        </Link>
      </div>
    </div>
  );
}
