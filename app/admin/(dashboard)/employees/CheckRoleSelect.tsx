import { CHECK_ROLE_LABELS } from "@/lib/check/api";

export function CheckRoleSelect({ defaultValue }: { defaultValue?: string | null }) {
  return (
    <label className="mb-3 block text-sm font-medium">
      دور التشييك
      <select
        name="checkRole"
        defaultValue={defaultValue ?? ""}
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
  );
}
