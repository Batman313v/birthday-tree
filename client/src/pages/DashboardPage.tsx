import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Cake, CalendarDays, Plus, Users } from "lucide-react";
import { api } from "../api/client";
import type { BirthdayItem } from "../api/types";
import { useAuth } from "../state/AuthContext";
import { Avatar } from "../components/Avatar";
import { EmptyState } from "../components/EmptyState";
import { PersonForm } from "../components/PersonForm";
import { Modal } from "../components/Modal";
import { nextBirthdayOf } from "../lib/birthday";
import { daysUntilLabel, formatBirthDate, formatShortDate, turnsLabel } from "../lib/dates";

function BirthdayRow({ item, showDate = true }: { item: BirthdayItem; showDate?: boolean }) {
  const { person } = item;
  const today = item.daysUntil === 0;
  const soon = item.daysUntil > 0 && item.daysUntil <= 7;
  return (
    <Link
      to={`/people/${person.id}`}
      className="flex min-h-16 items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-3 transition hover:border-primary/40 hover:shadow-sm"
    >
      <Avatar name={person.name} photo={person.photo} size="md" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-bold">{person.name}</span>
          {person.number != null && (
            <span className="shrink-0 rounded-md bg-cream-deep px-1.5 py-0.5 text-xs font-extrabold text-ink-faint">
              #{person.number}
            </span>
          )}
        </div>
        <div className="mt-0.5 text-xs font-semibold text-ink-faint">
          {turnsLabel(item.age)}
          {showDate && ` · ${formatShortDate(item.date)}`}
        </div>
      </div>
      <span
        className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold ${
          today
            ? "bg-warn-soft text-warn"
            : soon
              ? "bg-festive-soft text-festive-deep"
              : "bg-cream-deep text-ink-faint"
        }`}
      >
        {daysUntilLabel(item.daysUntil)}
      </span>
    </Link>
  );
}

export function DashboardPage() {
  const { isAdmin } = useAuth();
  const [adding, setAdding] = useState(false);
  const [range, setRange] = useState(60);
  const birthdays = useQuery({ queryKey: ["birthdays"], queryFn: () => api.birthdays() });

  // "Today" / "upcoming" is computed here, in the viewer's own time zone: the
  // server only knows which people have birthdays, not whose day it is.
  const items = useMemo<BirthdayItem[]>(() => {
    if (!birthdays.data) return [];
    const out: BirthdayItem[] = [];
    for (const person of birthdays.data.people) {
      const nb = nextBirthdayOf(person.birthDate);
      if (!nb || nb.daysUntil > range) continue;
      out.push({
        person,
        daysUntil: nb.daysUntil,
        age: nb.age,
        date: nb.date,
        label: formatBirthDate(person.birthDate),
      });
    }
    out.sort((a, b) => a.daysUntil - b.daysUntil || a.person.name.localeCompare(b.person.name));
    return out;
  }, [birthdays.data, range]);

  const today = items.filter((i) => i.daysUntil === 0);
  const upcoming = items.filter((i) => i.daysUntil > 0);
  const groups = new Map<string, BirthdayItem[]>();
  for (const item of upcoming) {
    const key = item.date.slice(0, 7); // YYYY-MM
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(item);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Birthdays</h1>
          <p className="text-sm font-semibold text-ink-faint">
            {birthdays.data ? `${today.length + upcoming.length} upcoming in ${range} days` : "Loading…"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="range" className="sr-only">Window</label>
          <select
            id="range"
            value={range}
            onChange={(e) => setRange(Number(e.target.value))}
            className="h-11 rounded-xl border border-line bg-surface px-3 text-sm font-bold text-ink-soft"
          >
            <option value={30}>Next 30 days</option>
            <option value={60}>Next 60 days</option>
            <option value={90}>Next 90 days</option>
          </select>
          {isAdmin && (
            <button
              onClick={() => setAdding(true)}
              className="flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-white transition hover:bg-primary-deep"
            >
              <Plus size={17} />
              Add person
            </button>
          )}
        </div>
      </div>

      {birthdays.data && today.length > 0 && (
        <section aria-label="Birthdays today">
          <h2 className="mb-2.5 flex items-center gap-2 text-base font-bold text-warn">
            <Cake size={18} />
            Today — {turnsLabel(today[0].age)}!
          </h2>
          <div className="space-y-2">
            {today.map((item) => (
              <BirthdayRow key={item.person.id} item={item} />
            ))}
          </div>
        </section>
      )}

      {upcoming.length > 0 ? (
        <section aria-label="Upcoming birthdays" className="space-y-5">
          {[...groups.entries()].map(([ym, items]) => (
            <div key={ym}>
              <h2 className="mb-2 flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-ink-faint">
                <CalendarDays size={15} />
                {new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1).toLocaleString("en-US", {
                  month: "long",
                  year: "numeric",
                })}
              </h2>
              <div className="space-y-2">
                {items.map((item) => (
                  <BirthdayRow key={item.person.id} item={item} />
                ))}
              </div>
            </div>
          ))}
        </section>
      ) : (
        !birthdays.isLoading && (
          <EmptyState
            icon={<Cake size={22} />}
            title="No upcoming birthdays"
            hint={`Nobody has a birthday in the next ${range} days. Add birth dates to people to see them here.`}
          />
        )
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Link
          to="/tree"
          className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 transition hover:border-primary/40"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <Users size={20} />
          </div>
          <div>
            <div className="font-bold">Open the family tree</div>
            <div className="text-xs font-semibold text-ink-faint">See everyone and how they're related</div>
          </div>
        </Link>
        <Link
          to="/people"
          className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 transition hover:border-primary/40"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-festive-soft text-festive">
            <Cake size={20} />
          </div>
          <div>
            <div className="font-bold">Browse all people</div>
            <div className="text-xs font-semibold text-ink-faint">Search by name or family number</div>
          </div>
        </Link>
      </div>

      {adding && (
        <Modal title="Add a person" onClose={() => setAdding(false)} wide>
          <PersonForm initial={null} nextNumber={birthdays.data?.nextNumber ?? 1} onClose={() => setAdding(false)} />
        </Modal>
      )}
    </div>
  );
}
