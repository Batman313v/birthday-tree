import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Crown, Hash, Users } from "lucide-react";
import { api, ApiError } from "../api/client";
import { useToast } from "../components/Toast";
import { Avatar } from "../components/Avatar";

const inputCls =
  "h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm font-semibold placeholder:font-normal placeholder:text-ink-faint focus:border-primary/50";
const labelCls = "mb-1.5 block text-xs font-extrabold uppercase tracking-wide text-ink-faint";

export function SettingsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => api.settings() });
  const people = useQuery({ queryKey: ["people", "all"], queryFn: () => api.people() });

  const [appName, setAppName] = useState<string | null>(null);
  const [rootPersonId, setRootPersonId] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      const current = settings.data!;
      const payload: Record<string, unknown> = {};
      if (appName !== null && appName.trim() !== current.appName) payload.appName = appName.trim();
      if (rootPersonId !== null) {
        payload.rootPersonId = rootPersonId === "" ? null : Number(rootPersonId);
      }
      if (Object.keys(payload).length === 0) return;
      await api.updateSettings(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      queryClient.invalidateQueries({ queryKey: ["tree"] });
      setAppName(null);
      setRootPersonId(null);
      toast("success", "Settings saved");
    },
    onError: (err) => toast("error", err instanceof ApiError ? err.message : "Could not save"),
  });

  const s = settings.data;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-sm font-semibold text-ink-faint">Admin-only configuration for the whole app.</p>
      </div>

      {!s ? (
        <div className="py-16 text-center text-sm font-bold text-ink-faint">Loading…</div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
          className="space-y-5"
        >
          <section className="rounded-2xl border border-line bg-surface p-5">
            <label htmlFor="set-name" className={labelCls}>App name</label>
            <input
              id="set-name"
              className={inputCls}
              value={appName ?? s.appName}
              onChange={(e) => setAppName(e.target.value)}
              maxLength={60}
            />
          </section>

          <section className="rounded-2xl border border-line bg-surface p-5">
            <span className={labelCls}>
              <span className="flex items-center gap-1.5">
                <Crown size={13} />
                Family root (the tree grows from this person)
              </span>
            </span>
            {s.rootPerson && (
              <div className="mb-3 flex items-center gap-2.5 rounded-xl bg-warn-soft px-3 py-2.5">
                <Avatar name={s.rootPerson.name} photo={s.rootPerson.photo} size="sm" />
                <span className="text-sm font-bold text-warn">{s.rootPerson.name}</span>
                {s.rootPerson.number != null && (
                  <span className="text-xs font-extrabold text-warn/70">#{s.rootPerson.number}</span>
                )}
              </div>
            )}
            <select
              aria-label="Choose the family root"
              className={inputCls}
              value={rootPersonId ?? (s.rootPerson ? String(s.rootPerson.id) : "")}
              onChange={(e) => setRootPersonId(e.target.value)}
            >
              <option value="">— none —</option>
              {(people.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.number != null ? ` (#${p.number})` : ""}
                </option>
              ))}
            </select>
          </section>

          <section className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-ink-faint">
                <Hash size={13} />
                Next number
              </div>
              <div className="mt-1 text-xl font-extrabold">#{s.nextNumber}</div>
              <p className="mt-1 text-xs font-semibold text-ink-faint">Auto-assigned to new people. Deleted numbers are never reused.</p>
            </div>
            <div className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-ink-faint">
                <Users size={13} />
                Members
              </div>
              <div className="mt-1 text-xl font-extrabold">{s.memberCount}</div>
              <p className="mt-1 text-xs font-semibold text-ink-faint">Active people in the family.</p>
            </div>
          </section>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={mutation.isPending}
              className="h-11 rounded-xl bg-primary px-5 text-sm font-bold text-white transition hover:bg-primary-deep disabled:opacity-60"
            >
              {mutation.isPending ? "Saving…" : "Save settings"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
