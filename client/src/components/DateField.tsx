import { MONTHS, type DateParts } from "../lib/dates";

const defaultInputCls =
  "h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm font-semibold text-ink placeholder:font-normal placeholder:text-ink-faint focus:border-primary/50";

/**
 * A three-part date field: Month (dropdown) · Day (number) · Year (number).
 * Used for every date in the app so entry is consistent. Each part is optional
 * (leave blank for unknown) unless `requireMonth` is set, which forces a month.
 */
export function DateField({
  value,
  onChange,
  label,
  inputCls = defaultInputCls,
  requireMonth = false,
}: {
  value: DateParts;
  onChange: (next: DateParts) => void;
  /** Prefix for the field aria-labels, e.g. "Birth" → "Birth month". */
  label: string;
  inputCls?: string;
  requireMonth?: boolean;
}) {
  return (
    <div className="grid grid-cols-3 gap-3">
      <select
        aria-label={`${label} month`}
        className={inputCls}
        value={value.month}
        onChange={(e) => onChange({ ...value, month: e.target.value })}
      >
        <option value="" disabled={requireMonth}>
          Month
        </option>
        {MONTHS.map((m, i) => (
          <option key={m} value={String(i + 1).padStart(2, "0")}>
            {m}
          </option>
        ))}
      </select>
      <input
        aria-label={`${label} day`}
        className={inputCls}
        inputMode="numeric"
        maxLength={2}
        value={value.day}
        onChange={(e) => onChange({ ...value, day: e.target.value.replace(/\D/g, "").slice(0, 2) })}
        placeholder="Day"
      />
      <input
        aria-label={`${label} year`}
        className={inputCls}
        inputMode="numeric"
        maxLength={4}
        value={value.year}
        onChange={(e) => onChange({ ...value, year: e.target.value.replace(/\D/g, "") })}
        placeholder="Year"
      />
    </div>
  );
}
