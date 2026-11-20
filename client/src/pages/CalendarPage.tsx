import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, CalendarPlus, Download, Link2, ChevronDown, Cake, Printer } from "lucide-react";
import { api } from "../api/client";
import type { Person } from "../api/types";
import { useAuth } from "../state/AuthContext";
import { useMenuAlign } from "../lib/useMenuAlign";
import { Avatar } from "../components/Avatar";
import { EmptyState } from "../components/EmptyState";
import { useToast } from "../components/Toast";
import { ageOn, formatBirthDate, parseBirthDate, turnsLabel } from "../lib/dates";
import { printList } from "../lib/print";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function useClickOutside(onOutside: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onOutside();
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onOutside]);
  return ref;
}

interface Cell {
  day: number | null;
  inMonth: boolean;
}

export function CalendarPage() {
  const { me } = useAuth();
  const { toast } = useToast();
  const people = useQuery({ queryKey: ["people", "all"], queryFn: () => api.people() });

  const now = new Date();
  const [view, setView] = useState({ year: now.getFullYear(), month: now.getMonth() });
  const [menuOpen, setMenuOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const menuRef = useClickOutside(() => setMenuOpen(false));
  const { btnRef: importBtnRef, align: importAlign, open: openImportMenu } = useMenuAlign(288); // w-72

  // The month grid keeps its natural size; the birthday list is pinned to the
  // same height and scrolls internally instead of stretching the grid.
  const calRef = useRef<HTMLDivElement>(null);
  const [calH, setCalH] = useState(0);
  useEffect(() => {
    const el = calRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setCalH(el.offsetHeight));
    ro.observe(el);
    setCalH(el.offsetHeight);
    return () => ro.disconnect();
  }, []);

  const withBirthdays = useMemo(
    () => (people.data ?? []).filter((p) => p.birthDate),
    [people.data],
  );

  // People grouped by "month-day" of their birthday.
  const byDay = useMemo(() => {
    const map = new Map<string, Person[]>();
    for (const p of withBirthdays) {
      const { month, day } = parseBirthDate(p.birthDate);
      if (!month || !day) continue;
      const key = `${month}-${day}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(p);
    }
    return map;
  }, [withBirthdays]);

  const cells = useMemo<Cell[]>(() => {
    const first = new Date(view.year, view.month, 1).getDay();
    const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
    const out: Cell[] = [];
    for (let i = 0; i < first; i++) out.push({ day: null, inMonth: false });
    for (let d = 1; d <= daysInMonth; d++) out.push({ day: d, inMonth: true });
    while (out.length % 7 !== 0) out.push({ day: null, inMonth: false });
    return out;
  }, [view]);

  const monthBirthdays = useMemo(() => {
    const items: Array<{ person: Person; day: number; age: number | null }> = [];
    for (const p of withBirthdays) {
      const { month, day } = parseBirthDate(p.birthDate);
      if (month !== view.month + 1 || !day) continue;
      const age = ageOn(p.birthDate, new Date(view.year, view.month, day));
      items.push({ person: p, day, age });
    }
    items.sort((a, b) => a.day - b.day || a.person.name.localeCompare(b.person.name));
    return items;
  }, [withBirthdays, view]);

  const monthLabel = new Date(view.year, view.month, 1).toLocaleString("en-US", {
    month: "long",
    year: "numeric",
  });

  const shift = (delta: number) =>
    setView((v) => {
      const d = new Date(v.year, v.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  const goToday = () => setView({ year: now.getFullYear(), month: now.getMonth() });
  const isToday = (d: number) =>
    d === now.getDate() && view.month === now.getMonth() && view.year === now.getFullYear();

  const downloadIcs = async () => {
    if (!me?.token) return;
    try {
      setImporting(true);
      const res = await fetch(api.icsAllUrl(me.token), { credentials: "same-origin" });
      if (!res.ok) throw new Error("bad response");
      const text = await res.text();
      const blob = new Blob([text], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "family-birthdays.ics";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast("success", "Calendar file downloaded — open it in your calendar app");
    } catch {
      toast("error", "Could not download the calendar file");
    } finally {
      setImporting(false);
      setMenuOpen(false);
    }
  };

  const copyLink = async () => {
    if (!me?.token) return;
    try {
      await navigator.clipboard.writeText(api.icsAllUrl(me.token));
      toast("success", "Subscription link copied to clipboard");
    } catch {
      toast("error", "Could not copy to clipboard");
    }
    setMenuOpen(false);
  };

  const printMonth = () => {
    if (monthBirthdays.length === 0) return;
    printList(
      `Birthdays — ${monthLabel}`,
      monthBirthdays.map(({ person, age }) => ({
        heading: person.name,
        sub: `${formatBirthDate(person.birthDate)} · ${turnsLabel(age)}`,
      })),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Calendar</h1>
          <p className="text-sm font-semibold text-ink-faint">
            {monthBirthdays.length === 0
              ? "No birthdays this month"
              : `${monthBirthdays.length} birthday${monthBirthdays.length === 1 ? "" : "s"} in ${monthLabel}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-line bg-surface">
            <button
              onClick={() => shift(-1)}
              aria-label="Previous month"
              className="flex h-11 w-11 items-center justify-center text-ink-soft transition hover:text-primary-deep"
            >
              <ChevronLeft size={20} />
            </button>
            <span className="min-w-28 px-1 text-center text-sm font-bold sm:min-w-40">{monthLabel}</span>
            <button
              onClick={() => shift(1)}
              aria-label="Next month"
              className="flex h-11 w-11 items-center justify-center text-ink-soft transition hover:text-primary-deep"
            >
              <ChevronRight size={20} />
            </button>
          </div>
          <button
            onClick={goToday}
            className="h-11 rounded-xl border border-line bg-surface px-3.5 text-sm font-bold text-ink-soft transition hover:border-primary/40 hover:text-primary-deep"
          >
            Today
          </button>
          <div className="relative" ref={menuRef}>
            <button
              ref={importBtnRef}
              onClick={() => {
                if (!menuOpen) openImportMenu();
                setMenuOpen((o) => !o);
              }}
              aria-expanded={menuOpen}
              aria-label="Import to calendar"
              className="flex h-11 items-center gap-2 rounded-xl bg-primary px-3.5 text-sm font-bold text-white transition hover:bg-primary-deep disabled:opacity-60 sm:px-4"
            >
              <CalendarPlus size={17} />
              <span className="hidden sm:inline">Import to calendar</span>
              <ChevronDown size={14} className="hidden opacity-70 sm:inline" />
            </button>
            {menuOpen && (
              <div
                className={`absolute ${importAlign === "left" ? "left-0" : "right-0"} z-20 mt-2 w-60 overflow-hidden rounded-xl border border-line bg-surface shadow-xl sm:w-72`}
              >
                <button
                  onClick={() => void downloadIcs()}
                  disabled={importing}
                  className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm font-semibold text-ink-soft transition hover:bg-cream disabled:opacity-60"
                >
                  <Download size={16} className="shrink-0" />
                  {importing ? "Preparing…" : "Download .ics file"}
                </button>
                <p className="px-4 pb-2 text-xs font-semibold leading-relaxed text-ink-faint">
                  Opens in Apple, Google, and Outlook calendars.
                </p>
                <button
                  onClick={() => void copyLink()}
                  className="flex w-full items-center gap-2.5 border-t border-line-soft px-4 py-3 text-left text-sm font-semibold text-ink-soft transition hover:bg-cream"
                >
                  <Link2 size={16} className="shrink-0" />
                  Copy subscription link
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
        {/* Month grid */}
        <div ref={calRef} className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="grid grid-cols-7 border-b border-line bg-cream-deep/50">
            {WEEKDAYS.map((w) => (
              <div key={w} className="px-1 py-2 text-center text-xs font-extrabold uppercase tracking-wide text-ink-faint">
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {cells.map((cell, i) => {
              if (!cell.inMonth || cell.day === null) {
                return <div key={i} className="min-h-20 border-b border-r border-line-soft bg-cream/40" />;
              }
              const list = byDay.get(`${view.month + 1}-${cell.day}`) ?? [];
              const today = isToday(cell.day);
              return (
                <div
                  key={i}
                  className={`relative min-h-20 border-b border-r border-line-soft p-1.5 ${
                    today ? "bg-warn-soft/40" : ""
                  }`}
                >
                  <div className="flex justify-end">
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold ${
                        today ? "bg-warn text-white" : "text-ink-soft"
                      }`}
                    >
                      {cell.day}
                    </span>
                  </div>
                  <div className="mt-1 space-y-1">
                    {list.slice(0, 3).map((p) => (
                      <Link
                        key={p.id}
                        to={`/people/${p.id}`}
                        className="block truncate rounded-md bg-festive-soft px-1.5 py-0.5 text-xs font-bold text-festive-deep transition hover:bg-festive hover:text-white"
                        title={p.name}
                      >
                        {p.name}
                      </Link>
                    ))}
                    {list.length > 3 && (
                      <div className="px-1.5 text-xs font-extrabold text-ink-faint">+{list.length - 3} more</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Month list */}
        <div
          className="flex flex-col rounded-2xl border border-line bg-surface"
          style={{ height: calH > 0 ? calH : undefined, maxHeight: calH > 0 ? undefined : 560 }}
        >
          <div className="flex shrink-0 items-center gap-2 border-b border-line px-4 py-3">
            <Cake size={17} className="text-festive" />
            <h2 className="min-w-0 truncate text-sm font-extrabold uppercase tracking-wide text-ink-faint">
              Birthdays in {monthLabel}
            </h2>
            <span className="shrink-0 rounded-md bg-cream-deep px-1.5 py-0.5 text-xs font-extrabold text-ink-faint">
              {monthBirthdays.length}
            </span>
            <button
              onClick={printMonth}
              disabled={monthBirthdays.length === 0}
              aria-label="Print birthdays"
              title="Print this month's birthdays"
              className="ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink-soft transition hover:border-primary/40 hover:text-primary-deep disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Printer size={18} />
            </button>
          </div>
          {monthBirthdays.length === 0 ? (
            <div className="p-4">
              <EmptyState
                icon={<Cake size={20} />}
                title="Nothing this month"
                hint="Nobody has a birthday in this month."
              />
            </div>
          ) : (
            <ul className="min-h-0 flex-1 divide-y divide-line-soft overflow-y-auto">
              {monthBirthdays.map(({ person, day, age }) => (
                <li key={person.id}>
                  <Link
                    to={`/people/${person.id}`}
                    className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-cream"
                  >
                    <Avatar name={person.name} photo={person.photo} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold">{person.name}</div>
                      <div className="text-xs font-semibold text-ink-faint">
                        Day {day}
                        {age !== null && ` · ${turnsLabel(age)}`}
                      </div>
                    </div>
                    {person.number != null && (
                      <span className="shrink-0 rounded-md bg-cream-deep px-1.5 py-0.5 text-xs font-extrabold text-ink-faint">
                        #{person.number}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
