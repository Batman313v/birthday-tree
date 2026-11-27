import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Cake,
  Crown,
  IdCard,
  Mail,
  MapPin,
  Pencil,
  Phone,
  StickyNote,
  Trash2,
  Users2,
} from "lucide-react";
import { api, ApiError } from "../api/client";
import { useAuth } from "../state/AuthContext";
import { Avatar } from "../components/Avatar";
import { AncestorChain } from "../components/AncestorChain";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ContactActions } from "../components/ContactActions";
import { EmptyState } from "../components/EmptyState";
import { Modal } from "../components/Modal";
import { NotesText } from "../components/NotesText";
import { PersonForm } from "../components/PersonForm";
import { useToast } from "../components/Toast";
import { nextBirthdayOf } from "../lib/birthday";
import { daysUntilLabel, formatBirthDate, turnsLabel } from "../lib/dates";

function RelationChip({ label }: { label: string }) {
  return (
    <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-extrabold text-primary-deep">
      {label} to you
    </span>
  );
}

function PeopleChips({ title, people }: { title: string; people: Array<{ id: number; name: string; number: number | null; photo: string | null }> }) {
  if (people.length === 0) return null;
  return (
    <div>
      <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wide text-ink-faint">{title}</h3>
      <div className="flex flex-wrap gap-2">
        {people.map((p) => (
          <Link
            key={p.id}
            to={`/people/${p.id}`}
            className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-3 text-sm font-bold transition hover:border-primary/40 hover:bg-primary-softer"
          >
            <Avatar name={p.name} photo={p.photo} size="sm" />
            <span className="max-w-40 truncate">{p.name}</span>
            {p.number != null && (
              <span className="text-xs font-extrabold text-ink-faint">#{p.number}</span>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}

export function PersonPage() {
  const { id } = useParams<{ id: string }>();
  const personId = Number(id);
  const { isAdmin, me } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const goBack = () => {
    // Go back the way the user came (tree, people list, another profile…).
    // Only fall back to the people list when this page was opened directly
    // (e.g. via a link in a fresh tab, where there is no history to go back to).
    if (window.history.length > 1) navigate(-1);
    else navigate("/people");
  };

  const query = useQuery({ queryKey: ["person", personId], queryFn: () => api.person(personId) });
  const person = query.data;

  const deleteMutation = useMutation({
    mutationFn: () => api.deletePerson(personId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["people"] });
      queryClient.invalidateQueries({ queryKey: ["tree"] });
      queryClient.invalidateQueries({ queryKey: ["birthdays"] });
      toast("success", "Person deleted");
      navigate("/people");
    },
    onError: (err) => toast("error", err instanceof ApiError ? err.message : "Could not delete"),
  });

  if (query.isLoading) {
    return <div className="py-20 text-center text-sm font-bold text-ink-faint">Loading…</div>;
  }
  if (!person) {
    return (
      <EmptyState
        icon={<Users2 size={22} />}
        title="Person not found"
        hint="They may have been removed by an admin."
        action={
          <Link to="/people" className="text-sm font-bold text-primary hover:underline">
            Back to people
          </Link>
        }
      />
    );
  }

  // Computed client-side in the viewer's own time zone, not the server's.
  const nb = person.deceased ? null : nextBirthdayOf(person.birthDate);
  const isViewer = me?.role === "guest" && me.person?.id === person.id;

  return (
    <div className="space-y-6">
      <button
        onClick={goBack}
        className="inline-flex items-center gap-1.5 text-sm font-bold text-ink-faint transition hover:text-ink"
      >
        <ArrowLeft size={16} />
        Back
      </button>

      {/* Header card */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <div className="relative shrink-0">
            <Avatar name={person.name} photo={person.photo} size="xl" />
            {person.isRoot && (
              <span className="absolute -right-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full bg-warn text-white shadow">
                <Crown size={14} />
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold leading-tight">{person.name}</h1>
              {person.number != null && (
                <span className="rounded-lg bg-cream-deep px-2 py-1 text-sm font-extrabold text-ink-soft">
                  #{person.number}
                </span>
              )}
              {person.isRoot && (
                <span className="rounded-lg bg-warn-soft px-2 py-1 text-xs font-extrabold text-warn">
                  Family root
                </span>
              )}
              {person.deceased && (
                <span className="rounded-lg bg-ink-faint/15 px-2 py-1 text-xs font-extrabold text-ink-soft">
                  Deceased
                </span>
              )}
            </div>

            {person.legalName && (
              <p className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-ink-faint">
                <IdCard size={14} className="shrink-0" />
                Legal name: {person.legalName}
              </p>
            )}

            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm font-semibold text-ink-soft">
              <span className="flex items-center gap-1.5">
                <Cake size={15} className="text-ink-faint" />
                {formatBirthDate(person.birthDate)}
              </span>
              {person.deceased && (
                <span className="flex items-center gap-1.5 text-ink-faint">
                  {person.deathDate ? `Died ${formatBirthDate(person.deathDate)}` : "Died"}
                </span>
              )}
              {person.joinedFamilyDate && person.joinedFamilyDate !== person.birthDate && (
                <span className="flex items-center gap-1.5">
                  <Users2 size={15} className="text-ink-faint" />
                  Joined family {formatBirthDate(person.joinedFamilyDate)}
                </span>
              )}
              {nb && (
                <span className={`flex items-center gap-1.5 ${nb.daysUntil === 0 ? "text-warn" : "text-festive"}`}>
                  <Cake size={15} />
                  {nb.daysUntil === 0
                    ? `Today — ${turnsLabel(nb.age)}!`
                    : `${daysUntilLabel(nb.daysUntil)} — ${turnsLabel(nb.age)}`}
                </span>
              )}
              {person.phone && (
                <span className="flex items-center gap-1.5">
                  <Phone size={15} className="text-ink-faint" />
                  {person.phone}
                </span>
              )}
              {person.email && (
                <span className="flex items-center gap-1.5">
                  <Mail size={15} className="text-ink-faint" />
                  {person.email}
                </span>
              )}
              {person.address && (
                <span className="flex items-center gap-1.5">
                  <MapPin size={15} className="shrink-0 text-ink-faint" />
                  {person.address}
                </span>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {isViewer && <RelationChip label="This is you" />}
              {!isViewer && person.relationToYou && <RelationChip label={person.relationToYou} />}
            </div>
          </div>

          {isAdmin && (
            <div className="flex shrink-0 gap-2">
              <button
                onClick={() => setEditing(true)}
                className="flex h-11 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-sm font-bold text-ink-soft transition hover:border-primary/40 hover:text-primary-deep"
              >
                <Pencil size={16} />
                Edit
              </button>
              <button
                onClick={() => setDeleting(true)}
                className="flex h-11 items-center gap-2 rounded-xl border border-danger/30 bg-danger-soft px-3.5 text-sm font-bold text-danger-deep transition hover:border-danger/60"
              >
                <Trash2 size={16} />
                Delete
              </button>
            </div>
          )}
        </div>

        <div className="mt-5 border-t border-line-soft pt-4">
          <ContactActions person={person} token={me?.token ?? ""} />
        </div>
      </section>

      {/* Family links */}
      <section className="space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <h2 className="text-base font-bold">Family</h2>
        <PeopleChips title="Spouse" people={person.spouses} />
        <PeopleChips title="Parents" people={person.parents} />
        <PeopleChips title="Siblings" people={person.siblings} />
        <PeopleChips title="Children" people={person.children} />
        {person.spouses.length === 0 && person.parents.length === 0 && person.siblings.length === 0 && person.children.length === 0 && (
          <p className="text-sm font-semibold text-ink-faint">
            No family links recorded yet.
            {isAdmin && " Use Edit to add a spouse or parents."}
          </p>
        )}
      </section>

      {/* Line to grandma */}
      {person.lineage.length > 1 && (
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <h2 className="mb-4 text-base font-bold">Line to the family root</h2>
          <AncestorChain lineage={person.lineage} />
        </section>
      )}

      {/* Notes */}
      {person.notes && (
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <h2 className="mb-2 flex items-center gap-2 text-base font-bold">
            <StickyNote size={17} className="text-ink-faint" />
            Notes
          </h2>
          <NotesText text={person.notes} className="text-sm font-semibold leading-relaxed text-ink-soft" />
        </section>
      )}

      {editing && (
        <Modal title={`Edit ${person.name}`} onClose={() => setEditing(false)} wide>
          <PersonForm initial={person} nextNumber={0} onClose={() => setEditing(false)} />
        </Modal>
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete person"
          message={`Delete ${person.name}? Their family links will be removed. This cannot be undone.`}
          confirmLabel="Delete person"
          busy={deleteMutation.isPending}
          onConfirm={() => deleteMutation.mutate()}
          onClose={() => setDeleting(false)}
        />
      )}
    </div>
  );
}
