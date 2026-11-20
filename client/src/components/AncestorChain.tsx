import { Link } from "react-router-dom";
import { Crown, Users2 } from "lucide-react";
import type { LineageStep } from "../api/types";
import { Avatar } from "./Avatar";

/**
 * The simplified line from a person back to grandma (the root):
 * a vertical chain of the direct ancestors, with siblings noted at each step.
 */
export function AncestorChain({ lineage }: { lineage: LineageStep[] }) {
  if (lineage.length === 0) return null;

  return (
    <ol className="relative space-y-0" aria-label="Line to the family root">
      {lineage.map((step, i) => {
        const isSelf = i === 0;
        const isRoot = i === lineage.length - 1;
        const last = isRoot;
        return (
          <li key={step.person.id} className="relative flex gap-3 pb-5 last:pb-0">
            {/* connector */}
            {!last && (
              <span
                aria-hidden
                className="absolute left-[21px] top-11 h-[calc(100%-2.75rem)] w-0.5 rounded bg-line"
              />
            )}
            <div className="relative shrink-0">
              <Avatar name={step.person.name} photo={step.person.photo} size="md" />
              {isRoot && (
                <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-warn text-white">
                  <Crown size={11} />
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <Link
                  to={`/people/${step.person.id}`}
                  className={`truncate font-bold hover:underline ${isSelf ? "text-primary-deep" : ""}`}
                >
                  {step.person.name}
                </Link>
                {step.spouses.length > 0 && (
                  <>
                    <span aria-hidden className="text-xs font-bold text-ink-faint">
                      &amp;
                    </span>
                    {step.spouses.map((sp) => (
                      <Link
                        key={sp.id}
                        to={`/people/${sp.id}`}
                        className="truncate font-bold text-ink-soft hover:underline"
                      >
                        {sp.name}
                      </Link>
                    ))}
                  </>
                )}
                {step.person.number != null && (
                  <span className="rounded-md bg-cream-deep px-1.5 py-0.5 text-xs font-extrabold text-ink-faint">
                    #{step.person.number}
                  </span>
                )}
                {isSelf && (
                  <span className="rounded-md bg-primary-soft px-1.5 py-0.5 text-xs font-extrabold text-primary-deep">
                    This person
                  </span>
                )}
                {isRoot && (
                  <span className="rounded-md bg-warn-soft px-1.5 py-0.5 text-xs font-extrabold text-warn">
                    Family root
                  </span>
                )}
              </div>
              {step.siblings.length > 0 && (
                <div className="mt-1 flex flex-wrap items-center gap-1 text-xs font-semibold text-ink-faint">
                  <Users2 size={12} className="shrink-0" />
                  {step.siblings.length} sibling{step.siblings.length > 1 ? "s" : ""}:
                  {step.siblings.map((s) => (
                    <Link
                      key={s.id}
                      to={`/people/${s.id}`}
                      className="rounded-md bg-cream-deep px-1.5 py-0.5 transition hover:bg-primary-soft hover:text-primary-deep"
                    >
                      {s.name.split(" ")[0]}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
