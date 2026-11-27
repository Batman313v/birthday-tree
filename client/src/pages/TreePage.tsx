import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Cake, Network, Search, X } from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../state/AuthContext";
import { Avatar } from "../components/Avatar";
import { FamilyTree } from "../components/FamilyTree";
import { nextBirthdayOf } from "../lib/birthday";
import { formatBirthDate, daysUntilLabel, turnsLabel } from "../lib/dates";

export function TreePage() {
  const { me } = useAuth();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [highlightId, setHighlightId] = useState<number | null>(null);

  const treeQuery = useQuery({ queryKey: ["tree"], queryFn: () => api.tree() });
  const selectedQuery = useQuery({
    queryKey: ["person", selectedId],
    queryFn: () => api.person(selectedId!),
    enabled: selectedId !== null,
  });

  const data = treeQuery.data;
  const selected = selectedQuery.data;
  // Next birthday in the viewer's own time zone, not the server's.
  const selectedNb = selected ? (selected.deceased ? null : nextBirthdayOf(selected.birthDate)) : null;

  const match = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q || !data) return null;
    return (
      data.people.find((p) => p.name.toLowerCase().includes(q) || (p.number != null && String(p.number) === q)) ?? null
    );
  }, [search, data]);

  return (
    <div className="flex h-[calc(100dvh-8rem)] flex-col gap-4 md:h-[calc(100dvh-4rem)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Family Tree</h1>
          <p className="text-sm font-semibold text-ink-faint">
            {data ? `${data.people.length} people across ${Math.max(...data.people.map((p) => p.generation), 0) + 1} generations` : "Loading…"}
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input
            aria-label="Find a person in the tree"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              const m = e.target.value.trim().toLowerCase();
              if (!m || !data) {
                setHighlightId(null);
                return;
              }
              const found = data.people.find(
                (p) => p.name.toLowerCase().includes(m) || (p.number != null && String(p.number) === m),
              );
              setHighlightId(found?.id ?? null);
            }}
            placeholder="Find a person…"
            className="h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-9 text-sm font-semibold placeholder:font-normal placeholder:text-ink-faint focus:border-primary/50"
          />
          {search && (
            <button
              onClick={() => {
                setSearch("");
                setHighlightId(null);
              }}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-ink-faint hover:text-ink"
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
        <div className="min-h-64 min-w-0 flex-1">
          {data ? (
            <FamilyTree
              data={data}
              selectedId={selectedId}
              highlightId={highlightId}
              onSelect={(id) => setSelectedId(id)}
            />
          ) : (
            <div className="flex h-full items-center justify-center rounded-2xl border border-line bg-surface text-sm font-bold text-ink-faint">
              Loading tree…
            </div>
          )}
        </div>

        {/* Selection panel */}
        {selected && (
          <aside className="w-full shrink-0 overflow-y-auto rounded-2xl border border-line bg-surface p-5 lg:w-80" aria-label="Selected person">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <Avatar name={selected.name} photo={selected.photo} size="md" />
                <div>
                  <div className="font-bold leading-tight">{selected.name}</div>
                  {selected.number != null && (
                    <div className="text-xs font-extrabold text-ink-faint">#{selected.number}</div>
                  )}
                </div>
              </div>
              <button
                onClick={() => setSelectedId(null)}
                aria-label="Close panel"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-faint hover:bg-cream hover:text-ink"
              >
                <X size={17} />
              </button>
            </div>

            <div className="space-y-1.5 text-sm font-semibold text-ink-soft">
              <div className="flex items-center gap-2">
                <Cake size={14} className="text-ink-faint" />
                {formatBirthDate(selected.birthDate)}
              </div>
              {selectedNb && (
                <div className="flex items-center gap-2 text-festive">
                  <Cake size={14} />
                  {selectedNb.daysUntil === 0
                    ? `Today — ${turnsLabel(selectedNb.age)}!`
                    : `${daysUntilLabel(selectedNb.daysUntil)} — ${turnsLabel(selectedNb.age)}`}
                </div>
              )}
              {selected.relationToYou && (
                <div className="rounded-lg bg-primary-soft px-2.5 py-1.5 text-xs font-extrabold text-primary-deep">
                  {selected.relationToYou} to you
                </div>
              )}
            </div>

            <div className="mt-4 flex gap-2">
              <Link
                to={`/people/${selected.id}`}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-3 text-sm font-bold text-white transition hover:bg-primary-deep"
              >
                <ArrowLeft size={15} className="rotate-180" />
                Open profile
              </Link>
            </div>
          </aside>
        )}
      </div>

      {!selected && (
        <p className="flex items-center gap-2 text-xs font-semibold text-ink-faint">
          <Network size={14} />
          Tap a person in the tree to see their details.
        </p>
      )}
    </div>
  );
}
