import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Cake, CalendarDays, Crown, Flame, Sprout, TrendingUp, Users } from "lucide-react";
import { api } from "../api/client";
import type { Person } from "../api/types";
import { MONTHS, ageOn, parseBirthDate } from "../lib/dates";

interface Stats {
  total: number;
  withBirthday: number;
  withAge: number;
  oldest: { person: Person; age: number } | null;
  youngest: { person: Person; age: number } | null;
  avgAge: number | null;
  monthCounts: number[];
  monthAge: number[];
  busiestMonth: number | null; // 0-based
  heaviestMonth: number | null; // 0-based
}

function computeStats(people: Person[]): Stats {
  const now = new Date();
  const ageOf = (p: Person) => ageOn(p.birthDate, now);

  // Age-based stats only count living people.
  const living = people.filter((p) => !p.deceased);

  const withAge = living
    .map((p) => ({ person: p, age: ageOf(p) }))
    .filter((x): x is { person: Person; age: number } => x.age !== null);

  let oldest: Stats["oldest"] = null;
  let youngest: Stats["youngest"] = null;
  let ageSum = 0;
  for (const { person, age } of withAge) {
    ageSum += age;
    if (!oldest || age > oldest.age) oldest = { person, age };
    if (!youngest || age < youngest.age) youngest = { person, age };
  }

  const monthCounts = new Array<number>(12).fill(0);
  const monthAge = new Array<number>(12).fill(0);
  let withBirthday = 0;
  for (const p of people) {
    const { month } = parseBirthDate(p.birthDate);
    if (!month) continue;
    withBirthday++;
    monthCounts[month - 1]++;
    if (p.deceased) continue; // combined age counts living people only
    const age = ageOf(p);
    if (age !== null) monthAge[month - 1] += age;
  }

  const argmax = (arr: number[]): number | null => {
    let best: number | null = null;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] > 0 && (best === null || arr[i] > arr[best])) best = i;
    }
    return best;
  };

  return {
    total: people.length,
    withBirthday,
    withAge: withAge.length,
    oldest,
    youngest,
    avgAge: withAge.length ? Math.round(ageSum / withAge.length) : null,
    monthCounts,
    monthAge,
    busiestMonth: argmax(monthCounts),
    heaviestMonth: argmax(monthAge),
  };
}

function StatCard({
  icon,
  label,
  value,
  sub,
  accent = "primary",
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  accent?: "primary" | "festive" | "warn";
}) {
  const tones = {
    primary: "bg-primary-soft text-primary",
    festive: "bg-festive-soft text-festive",
    warn: "bg-warn-soft text-warn",
  } as const;
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4">
      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${tones[accent]}`}>
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-xs font-extrabold uppercase tracking-wide text-ink-faint">{label}</div>
        <div className="truncate font-display text-lg font-bold leading-tight">{value}</div>
        {sub && <div className="truncate text-xs font-semibold text-ink-faint">{sub}</div>}
      </div>
    </div>
  );
}

function MonthBars({
  title,
  icon,
  values,
  highlight,
  highlightLabel,
  format,
  tone,
}: {
  title: string;
  icon: React.ReactNode;
  values: number[];
  highlight: number | null;
  highlightLabel: string;
  format: (v: number) => string;
  tone: "primary" | "festive";
}) {
  const max = Math.max(...values, 1);
  const bar = tone === "primary" ? "bg-primary" : "bg-festive";
  const ring = tone === "primary" ? "ring-primary/40" : "ring-festive/40";
  return (
    <div className="rounded-2xl border border-line bg-surface p-5">
      <h2 className="mb-4 flex items-center gap-2 text-base font-bold">
        {icon}
        {title}
      </h2>
      <div className="space-y-1.5">
        {MONTHS.map((name, i) => {
          const v = values[i];
          const pct = Math.round((v / max) * 100);
          const isHi = highlight === i;
          return (
            <div key={name} className="flex items-center gap-3">
              <span className={`w-24 shrink-0 text-sm font-semibold ${isHi ? "text-ink" : "text-ink-soft"}`}>
                {name}
              </span>
              <div className="h-6 flex-1 overflow-hidden rounded-md bg-cream-deep">
                <div
                  className={`h-full rounded-md ${bar} transition-all`}
                  style={{ width: `${v === 0 ? 0 : Math.max(pct, 4)}%` }}
                />
              </div>
              <span
                className={`w-16 shrink-0 text-right text-sm font-extrabold ${
                  isHi ? "text-ink" : "text-ink-faint"
                }`}
              >
                {format(v)}
              </span>
              {isHi && (
                <span className={`shrink-0 rounded-full bg-cream-deep px-2 py-0.5 text-[11px] font-extrabold text-ink-faint ring-1 ${ring}`}>
                  {highlightLabel}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function StatsPage() {
  const peopleQuery = useQuery({ queryKey: ["people"], queryFn: () => api.people() });
  const stats = useMemo(() => computeStats(peopleQuery.data ?? []), [peopleQuery.data]);

  if (!peopleQuery.data) {
    return (
      <div className="flex h-64 items-center justify-center text-sm font-bold text-ink-faint">
        Loading stats…
      </div>
    );
  }

  const busiestName = stats.busiestMonth !== null ? MONTHS[stats.busiestMonth] : null;
  const heaviestName = stats.heaviestMonth !== null ? MONTHS[stats.heaviestMonth] : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Family Stats</h1>
        <p className="text-sm font-semibold text-ink-faint">
          {stats.total} people · {stats.withBirthday} with a birthday · {stats.withAge} with a known age
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          icon={<Users size={20} />}
          label="Family size"
          value={String(stats.total)}
          sub="people in the tree"
        />
        <StatCard
          icon={<Crown size={20} />}
          label="Oldest"
          value={stats.oldest ? `${stats.oldest.age} yrs` : "—"}
          sub={stats.oldest?.person.name}
          accent="warn"
        />
        <StatCard
          icon={<Sprout size={20} />}
          label="Youngest"
          value={stats.youngest ? `${stats.youngest.age} yrs` : "—"}
          sub={stats.youngest?.person.name}
          accent="festive"
        />
        <StatCard
          icon={<TrendingUp size={20} />}
          label="Average age"
          value={stats.avgAge !== null ? `${stats.avgAge} yrs` : "—"}
          sub="of those with a birth year"
        />
        <StatCard
          icon={<Cake size={20} />}
          label="Busiest month"
          value={busiestName ?? "—"}
          sub={busiestName ? `${stats.monthCounts[stats.busiestMonth!]} birthdays` : undefined}
          accent="festive"
        />
        <StatCard
          icon={<Flame size={20} />}
          label="Heaviest month"
          value={heaviestName ?? "—"}
          sub={
            heaviestName
              ? `${stats.monthAge[stats.heaviestMonth!]} combined years`
              : undefined
          }
          accent="warn"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <MonthBars
          title="Birthdays by month"
          icon={<CalendarDays size={18} className="text-primary" />}
          values={stats.monthCounts}
          highlight={stats.busiestMonth}
          highlightLabel="most"
          format={(v) => String(v)}
          tone="primary"
        />
        <MonthBars
          title="Combined age by month"
          icon={<Flame size={18} className="text-festive" />}
          values={stats.monthAge}
          highlight={stats.heaviestMonth}
          highlightLabel="oldest"
          format={(v) => String(v)}
          tone="festive"
        />
      </div>
    </div>
  );
}
