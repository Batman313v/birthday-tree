import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Filter, ListChecks, Plus, Printer, Search, Users } from "lucide-react";
import { api } from "../api/client";
import type { Person } from "../api/types";
import { useAuth } from "../state/AuthContext";
import { Avatar } from "../components/Avatar";
import { EmptyState } from "../components/EmptyState";
import { Modal } from "../components/Modal";
import { PersonForm } from "../components/PersonForm";
import { formatBirthDate, daysUntilLabel, turnsLabel } from "../lib/dates";
import { nextBirthdayOf } from "../lib/birthday";
import { printList } from "../lib/print";

type Sort = "name" | "number" | "birthday";
type MissingField = "birthDate" | "phone" | "email" | "address" | "photo" | "number" | "parents";

const MISSING_FIELDS: Array<{ value: MissingField; label: string }> = [
  { value: "birthDate", label: "Missing birthday" },
  { value: "phone", label: "Missing phone" },
  { value: "email", label: "Missing email" },
  { value: "address", label: "Missing address" },
  { value: "photo", label: "Missing photo" },
  { value: "number", label: "Missing number" },
  { value: "parents", label: "Missing parents" },
];

const MISSING_LABELS: Record<MissingField, string> = {
  birthDate: "a birthday",
  phone: "a phone number",
  email: "an email",
  address: "an address",
  photo: "a photo",
  number: "a family number",
  parents: "parents",
};

function isMissing(p: Person, field: MissingField): boolean {
  if (field === "parents") return (p.parentCount ?? 1) === 0;
  const v = p[field];
  if (v === null) return true;
  return typeof v === "string" && v.trim() === "";
}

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

const SORT_KEY = "family-people-sort";

function loadSort(): Sort {
  const saved = localStorage.getItem(SORT_KEY);
  return saved === "name" || saved === "number" || saved === "birthday" ? saved : "name";
}

export function PeoplePage() {
  const { isAdmin } = useAuth();
  const [search, setSearch] = useState("");
  const [sort, setSortState] = useState<Sort>(loadSort);
  const [missingFields, setMissingFields] = useState<Set<MissingField>>(new Set());
  const [filterOpen, setFilterOpen] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [adding, setAdding] = useState(false);
  const filterRef = useClickOutside(() => setFilterOpen(false));

  const setSort = (value: Sort) => {
    setSortState(value);
    localStorage.setItem(SORT_KEY, value);
  };

  const query = useQuery({
    queryKey: ["people", "list", search, sort],
    queryFn: () => api.people({ search: search || undefined, sort, dir: "asc" }),
  });

  const people = query.data ?? [];

  // Client-side filter on the already-loaded list; search/sort stay server-side.
  // A person matches when they are missing ANY of the selected fields.
  const filtered = useMemo(() => {
    if (missingFields.size === 0) return people;
    return people.filter((p) => [...missingFields].some((f) => isMissing(p, f)));
  }, [people, missingFields]);

  const nextNumber = useMemo(() => {
    const max = people.reduce((m, p) => Math.max(m, p.number ?? 0), 0);
    return max + 1;
  }, [people]);

  // Selected people that actually have an address — only these get printed.
  const printableCount = useMemo(
    () => people.filter((p) => selected.has(p.id) && p.address !== null && p.address.trim() !== "").length,
    [people, selected],
  );

  const toggleMissing = (field: MissingField) => {
    setMissingFields((prev) => {
      const next = new Set(prev);
      if (next.has(field)) next.delete(field);
      else next.add(field);
      return next;
    });
  };

  const toggleSelected = (id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const printMailingList = () => {
    const rows = people
      .filter((p) => selected.has(p.id) && p.address !== null && p.address.trim() !== "")
      .map((p) => ({ heading: p.name, sub: p.address! }));
    if (rows.length === 0) return;
    printList("Mailing List", rows);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">People</h1>
          <p className="text-sm font-semibold text-ink-faint">
            {query.isLoading
              ? "Loading…"
              : missingFields.size === 0
                ? `${people.length} family member${people.length === 1 ? "" : "s"}`
                : missingFields.size === 1
                  ? `${filtered.length} of ${people.length} missing ${MISSING_LABELS[[...missingFields][0]]}`
                  : `${filtered.length} of ${people.length} missing at least one selected field`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setSelectMode((m) => !m);
              setSelected(new Set());
            }}
            aria-pressed={selectMode}
            title="Toggle selection mode to pick people for a mailing list"
            className={`flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-bold transition ${
              selectMode
                ? "border-primary/50 bg-primary-soft text-primary-deep"
                : "border-line bg-surface text-ink-soft hover:border-primary/40 hover:text-primary-deep"
            }`}
          >
            <ListChecks size={17} />
            Select
          </button>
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

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input
            aria-label="Search people"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or number…"
            className="h-12 w-full rounded-xl border border-line bg-surface pl-10 pr-3 text-base font-semibold placeholder:font-normal placeholder:text-ink-faint focus:border-primary/50"
          />
        </div>
        <div className="relative" ref={filterRef}>
          <button
            onClick={() => setFilterOpen((o) => !o)}
            aria-expanded={filterOpen}
            className={`flex h-11 items-center gap-2 rounded-xl border px-3.5 text-sm font-bold transition ${
              missingFields.size > 0
                ? "border-primary/50 bg-primary-soft text-primary-deep"
                : "border-line bg-surface text-ink-soft hover:border-primary/40 hover:text-primary-deep"
            }`}
          >
            <Filter size={16} />
            Filter
            {missingFields.size > 0 && (
              <span className="rounded-md bg-primary px-1.5 py-0.5 text-xs font-extrabold text-white">
                {missingFields.size}
              </span>
            )}
          </button>
          {filterOpen && (
            <div className="absolute right-0 z-20 mt-2 w-60 overflow-hidden rounded-xl border border-line bg-surface shadow-xl">
              <div className="flex items-center justify-between border-b border-line-soft px-4 py-2.5">
                <span className="text-xs font-extrabold uppercase tracking-wide text-ink-faint">Missing data</span>
                {missingFields.size > 0 && (
                  <button
                    onClick={() => setMissingFields(new Set())}
                    className="text-xs font-bold text-primary-deep transition hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="max-h-72 overflow-y-auto p-1.5">
                {MISSING_FIELDS.map(({ value, label }) => (
                  <label
                    key={value}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-semibold transition hover:bg-cream"
                  >
                    <input
                      type="checkbox"
                      checked={missingFields.has(value)}
                      onChange={() => toggleMissing(value)}
                      className="h-5 w-5 shrink-0 cursor-pointer accent-primary"
                    />
                    {label}
                  </label>
                ))}
              </div>
              <p className="border-t border-line-soft px-4 py-2 text-xs font-semibold text-ink-faint">
                Shows people missing any of the selected fields.
              </p>
            </div>
          )}
        </div>
        <div className="flex gap-1 rounded-xl bg-cream-deep p-1">
          {(
            [
              ["name", "Name"],
              ["number", "Number"],
              ["birthday", "Birthday"],
            ] as Array<[Sort, string]>
          ).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setSort(value)}
              className={`min-h-10 flex-1 rounded-lg px-3.5 text-sm font-extrabold transition sm:flex-none ${
                sort === value ? "bg-surface text-primary-deep shadow-sm" : "text-ink-faint hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {selectMode && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary-soft px-3 py-2">
          <span className="text-sm font-bold text-primary-deep">
            {selected.size} selected
          </span>
          <button
            onClick={() => setSelected(new Set(filtered.map((p) => p.id)))}
            className="rounded-lg px-2.5 py-1.5 text-sm font-bold text-primary-deep transition hover:bg-primary/10"
          >
            Select all ({filtered.length})
          </button>
          <button
            onClick={() => setSelected(new Set())}
            disabled={selected.size === 0}
            className="rounded-lg px-2.5 py-1.5 text-sm font-bold text-primary-deep transition hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Clear
          </button>
          <button
            onClick={printMailingList}
            disabled={printableCount === 0}
            title="Print a mailing list of the selected people with addresses"
            className="ml-auto flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-sm font-bold text-ink-soft transition hover:border-primary/40 hover:text-primary-deep disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Printer size={16} />
            Print{printableCount > 0 ? ` (${printableCount})` : ""}
          </button>
        </div>
      )}

      {filtered.length === 0 && !query.isLoading ? (
        <EmptyState
          icon={<Users size={22} />}
          title={search || missingFields.size > 0 ? "No matches" : "No people yet"}
          hint={
            search
              ? `Nobody matches “${search}”. Try a different name or number.`
              : missingFields.size > 0
                ? "Nobody is missing any of the selected fields."
                : isAdmin
                  ? "Add the first family member to get started."
                  : "An admin hasn't added anyone yet."
          }
        />
      ) : (
        <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
          {filtered.map((p) => {
            const nb = p.deceased ? null : nextBirthdayOf(p.birthDate);
            const isSelected = selected.has(p.id);
            return (
              <li key={p.id} className="flex items-center gap-2">
                {selectMode && (
                  <input
                    type="checkbox"
                    aria-label={`Select ${p.name}`}
                    checked={isSelected}
                    onChange={() => toggleSelected(p.id)}
                    className="h-5 w-5 shrink-0 cursor-pointer accent-primary"
                  />
                )}
                {selectMode ? (
                  <button
                    onClick={() => toggleSelected(p.id)}
                    aria-pressed={isSelected}
                    className={`flex min-h-16 flex-1 items-center gap-3 rounded-2xl border px-3 py-3 text-left transition ${
                      isSelected
                        ? "border-primary/60 bg-primary-softer shadow-sm"
                        : "border-line bg-surface hover:border-primary/40 hover:shadow-sm"
                    }`}
                  >
                    <PersonRowContent person={p} next={nb} />
                  </button>
                ) : (
                  <Link
                    to={`/people/${p.id}`}
                    className="flex min-h-16 flex-1 items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-3 transition hover:border-primary/40 hover:shadow-sm"
                  >
                    <PersonRowContent person={p} next={nb} />
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {adding && (
        <Modal title="Add a person" onClose={() => setAdding(false)} wide>
          <PersonForm initial={null} nextNumber={nextNumber} onClose={() => setAdding(false)} />
        </Modal>
      )}
    </div>
  );
}

function PersonRowContent({ person: p, next: nb }: { person: Person; next: ReturnType<typeof nextBirthdayOf> }) {
  return (
    <>
      <Avatar name={p.name} photo={p.photo} size="md" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-bold">{p.name}</span>
          {p.number != null && (
            <span className="shrink-0 rounded-md bg-cream-deep px-1.5 py-0.5 text-xs font-extrabold text-ink-faint">
              #{p.number}
            </span>
          )}
        </div>
        <div className="mt-0.5 flex items-center gap-2 text-xs font-semibold text-ink-faint">
          <span className="truncate">{formatBirthDate(p.birthDate)}</span>
          {p.deceased && <span className="shrink-0">· deceased</span>}
          {nb && (
            <span className={`shrink-0 ${nb.daysUntil <= 7 ? "text-festive" : ""}`}>
              · {nb.daysUntil === 0 ? "today" : `${daysUntilLabel(nb.daysUntil).toLowerCase()}, ${turnsLabel(nb.age)}`}
            </span>
          )}
        </div>
      </div>
    </>
  );
}
