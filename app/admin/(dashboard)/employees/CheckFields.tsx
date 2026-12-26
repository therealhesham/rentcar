import { CHECK_ROLE_LABELS } from "@/lib/check/api";

/** حقول الموظف في نظام التشييك: الدور والفروع. */
export function CheckFields({
  branchOptions,
  role,
  branches = [],
}: {
  branchOptions: string[];
  role?: string | null;
  branches?: string[];
}) {
  // فرع محفوظ للموظف لم يعد في جدول الفروع يبقى ظاهراً، فلا يضيع بصمت عند الحفظ
  const options = [...new Set([...branchOptions, ...branches])];
  const selected = new Set(branches);

  return (
    <>
      <label className="mb-3 block text-sm font-medium">
        دور التشييك
        <select
          name="checkRole"
          defaultValue={role ?? ""}
          className="mt-2 w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-4 py-2.5 text-on-surface outline-none ring-primary/30 focus:ring-2"
        >
          <option value="">— بدون دور —</option>
          {Object.entries(CHECK_ROLE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-xs font-normal text-on-surface-variant">
          مطلوب مع صلاحية «لوحة التشييك» لفتحها — ويحدد ما يراه الموظف داخلها
        </span>
      </label>

      <fieldset className="mb-3">
        <legend className="text-sm font-medium">فروع التشييك</legend>
        <input type="hidden" name="checkBranchesPresent" value="1" />
        {options.length === 0 ? (
          <p className="mt-2 text-xs text-on-surface-variant">لا توجد فروع في نظام التشييك بعد.</p>
        ) : (
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {options.map((name) => (
              <label
                key={name}
                className="flex cursor-pointer items-center gap-2 rounded-lg border border-outline-variant/40 bg-white p-2.5 text-sm hover:bg-surface-container-low"
              >
                <input
                  type="checkbox"
                  name="checkBranches"
                  value={name}
                  defaultChecked={selected.has(name)}
                  className="h-4 w-4 rounded border-outline text-primary focus:ring-primary"
                />
                <span className="font-medium text-on-surface">{name}</span>
              </label>
            ))}
          </div>
        )}
        <p className="mt-1 text-xs text-on-surface-variant">
          لازمة لدور «موظف»: يعمل على فروعه المختارة فقط. باقي الأدوار ترى كل الفروع.
        </p>
      </fieldset>
    </>
  );
}
