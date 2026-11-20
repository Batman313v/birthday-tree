import { Link } from "react-router-dom";
import { Cake, Phone } from "lucide-react";
import type { Person } from "../api/types";
import { Avatar } from "./Avatar";
import { formatBirthDate, daysUntilLabel } from "../lib/dates";
import { nextBirthdayOf } from "../lib/birthday";

export function PersonRow({ person }: { person: Person }) {
  const nb = person.deceased ? null : nextBirthdayOf(person.birthDate);
  return (
    <Link
      to={`/people/${person.id}`}
      className="group flex min-h-16 items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-3 transition hover:border-primary/40 hover:shadow-sm"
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
        <div className="mt-0.5 flex items-center gap-2 text-xs font-semibold text-ink-faint">
          <span className="truncate">{formatBirthDate(person.birthDate)}</span>
          {person.deceased && <span className="shrink-0">· deceased</span>}
          {nb && (
            <span className="flex shrink-0 items-center gap-1 text-festive">
              <Cake size={12} />
              {nb.daysUntil === 0 ? "Today!" : daysUntilLabel(nb.daysUntil)}
            </span>
          )}
        </div>
      </div>
      {person.phone && (
        <Phone size={16} className="shrink-0 text-ink-faint opacity-0 transition group-hover:opacity-100" />
      )}
    </Link>
  );
}
