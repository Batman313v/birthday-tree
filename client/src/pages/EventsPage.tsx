import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { api, ApiError } from "../api/client";
import type { Event, EventInput } from "../api/types";
import { MONTHS, formatTime, joinDateParts, splitDateParts, type DateParts } from "../lib/dates";
import { useToast } from "../components/Toast";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DateField } from "../components/DateField";
import { EmptyState } from "../components/EmptyState";
import { Modal } from "../components/Modal";
import { useAuth } from "../state/AuthContext";

const inputCls =
  "h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm font-semibold placeholder:font-normal placeholder:text-ink-faint focus:border-primary/50";
const labelCls = "mb-1.5 block text-xs font-extrabold uppercase tracking-wide text-ink-faint";

function formatEventDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return MONTHS[m - 1] + " " + d + ", " + y;
}

export function EventsPage() {
  const { toast } = useToast();
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const events = useQuery({ queryKey: ["events"], queryFn: () => api.events() });

  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Event | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["events"] });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.deleteEvent(id),
    onSuccess: () => {
      invalidate();
      setDeleting(null);
      toast("success", "Event deleted");
    },
    onError: (err) => toast("error", err instanceof ApiError ? err.message : "Could not delete"),
  });
  const list = events.data ?? [];
  const todayIso = new Date().toISOString().slice(0, 10);
  const upcoming = list.filter((e) => e.date >= todayIso);
  const past = list.filter((e) => e.date < todayIso).reverse();
  const target = list.find((e) => e.id === deleting);

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Events</h1>
          <p className="text-sm font-semibold text-ink-faint">
            Family events shown on the calendar and in your calendar feed.
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={() => setAdding(true)}
            className="flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-white transition hover:bg-primary-deep"
          >
            <Plus size={17} />
            Add event
          </button>
        )}
      </div>

      {upcoming.length === 0 && past.length === 0 ? (
        <EmptyState
          icon={<CalendarDays size={20} />}
          title="No events yet"
          hint={isAdmin ? "Add an event — it will show on the calendar and sync to your calendar feed." : "No family events have been added yet."}
        />
      ) : (
        <div className="space-y-6">
          {upcoming.length > 0 && (
            <section>
              <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wide text-ink-faint">
                Upcoming
              </h2>
              <ul className="space-y-2">
                {upcoming.map((e) => (
                  <EventRow
                    key={e.id}
                    event={e}
                    onEdit={() => setEditing(e)}
                    onDelete={() => setDeleting(e.id)}
                  />
                ))}
              </ul>
            </section>
          )}
          {past.length > 0 && (
            <section>
              <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wide text-ink-faint">Past</h2>
              <ul className="space-y-2">
                {past.map((e) => (
                  <EventRow
                    key={e.id}
                    event={e}
                    past
                    onEdit={() => setEditing(e)}
                    onDelete={() => setDeleting(e.id)}
                  />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {adding && (
        <EventForm
          title="Add event"
          onDone={() => {
            setAdding(false);
            invalidate();
          }}
        />
      )}

      {editing && (
        <EventForm
          title="Edit event"
          event={editing}
          onDone={() => {
            setEditing(null);
            invalidate();
          }}
        />
      )}

      {deleting !== null && target && (
        <ConfirmDialog
          title="Delete event"
          message={`Delete "${target.title}"? It will be removed from the calendar and your calendar feed.`}
          confirmLabel="Delete event"
          busy={deleteMutation.isPending}
          onConfirm={() => deleteMutation.mutate(deleting)}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

function EventRow({
  event,
  past = false,
  onEdit,
  onDelete,
}: {
  event: Event;
  past?: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { isAdmin } = useAuth();
  return (
    <li
      className={"flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 " + (past ? "opacity-70" : "")}
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
        <CalendarDays size={19} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-bold">{event.title}</div>
        <div className="truncate text-xs font-semibold text-ink-faint">
          {formatEventDate(event.date)}
          {event.time ? " · " + formatTime(event.time) : " · All day"}
        </div>
        {event.address && (
          <div className="flex min-w-0 items-center gap-1 text-xs font-semibold text-ink-faint">
            <MapPin size={11} className="shrink-0" />
            <span className="truncate">{event.address}</span>
          </div>
        )}
      </div>
      {isAdmin && (
        <button
          onClick={onEdit}
          aria-label={"Edit " + event.title}
          className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-faint transition hover:bg-cream hover:text-ink"
        >
          <Pencil size={17} />
        </button>
      )}
      {isAdmin && (
        <button
          onClick={onDelete}
          aria-label={"Delete " + event.title}
          className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-faint transition hover:bg-danger-soft hover:text-danger"
        >
          <Trash2 size={17} />
        </button>
      )}
    </li>
  );
}

function EventForm({
  title,
  event,
  onDone,
}: {
  title: string;
  event?: Event;
  onDone: () => void;
}) {
  const { toast } = useToast();
  const [name, setName] = useState(event?.title ?? "");
  const [dateParts, setDateParts] = useState<DateParts>(
    event ? splitDateParts(event.date) : { year: "", month: "", day: "" },
  );
  const [time, setTime] = useState(event?.time ?? "");
  const [address, setAddress] = useState(event?.address ?? "");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const date = joinDateParts(dateParts);
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      toast("error", "Fill in the month, day, and year");
      return;
    }
    setBusy(true);
    try {
      const input: EventInput = {
        title: name.trim(),
        date,
        time: time || null,
        address: address.trim() || null,
      };
      if (event) await api.updateEvent(event.id, input);
      else await api.createEvent(input);
      onDone();
    } catch (err) {
      toast("error", err instanceof ApiError ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={title} onClose={onDone}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="event-title" className={labelCls}>Title</label>
          <input
            id="event-title"
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Christmas dinner"
            maxLength={120}
            required
          />
        </div>
        <div>
          <div className={labelCls}>Date</div>
          <DateField value={dateParts} onChange={setDateParts} label="Event" requireMonth />
        </div>
        <div>
          <label htmlFor="event-time" className={labelCls}>Time (optional)</label>
          <input
            id="event-time"
            type="time"
            className={inputCls}
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
          <p className="mt-1 text-xs font-semibold text-ink-faint">Leave blank for an all-day event.</p>
        </div>
        <div>
          <label htmlFor="event-address" className={labelCls}>Address (optional)</label>
          <input
            id="event-address"
            className={inputCls}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="123 Main St, Anytown"
            maxLength={200}
          />
        </div>
        <div className="flex justify-end gap-2 border-t border-line-soft pt-4">
          <button
            type="button"
            onClick={onDone}
            className="h-11 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink-soft transition hover:bg-cream"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="h-11 rounded-xl bg-primary px-5 text-sm font-bold text-white transition hover:bg-primary-deep disabled:opacity-60"
          >
            {busy ? "Saving…" : event ? "Save changes" : "Add event"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
