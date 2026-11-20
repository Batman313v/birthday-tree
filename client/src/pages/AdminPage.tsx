import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { api, ApiError } from "../api/client";
import { formatBirthDate } from "../lib/dates";
import { useToast } from "../components/Toast";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Modal } from "../components/Modal";

const inputCls =
  "h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm font-semibold placeholder:font-normal placeholder:text-ink-faint focus:border-primary/50";
const labelCls = "mb-1.5 block text-xs font-extrabold uppercase tracking-wide text-ink-faint";

export function AdminPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const admins = useQuery({ queryKey: ["admins"], queryFn: () => api.admins() });

  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admins"] });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.deleteAdmin(id),
    onSuccess: () => {
      invalidate();
      setDeleting(null);
      toast("success", "Admin deleted");
    },
    onError: (err) => toast("error", err instanceof ApiError ? err.message : "Could not delete"),
  });

  const target = admins.data?.find((a) => a.id === deleting);

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Admins</h1>
          <p className="text-sm font-semibold text-ink-faint">People who can add, edit, and delete family members.</p>
        </div>
        <button
          onClick={() => setAdding(true)}
          className="flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-white transition hover:bg-primary-deep"
        >
          <Plus size={17} />
          Add admin
        </button>
      </div>

      <ul className="space-y-2">
        {(admins.data ?? []).map((a) => (
          <li
            key={a.id}
            className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <ShieldCheck size={19} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-bold">{a.username}</div>
              <div className="text-xs font-semibold text-ink-faint">
                Added {formatBirthDate(a.createdAt.slice(0, 10))}
              </div>
            </div>
            <button
              onClick={() => setEditing(a.id)}
              aria-label={`Edit ${a.username}`}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-faint transition hover:bg-cream hover:text-ink"
            >
              <Pencil size={17} />
            </button>
            <button
              onClick={() => setDeleting(a.id)}
              aria-label={`Delete ${a.username}`}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-ink-faint transition hover:bg-danger-soft hover:text-danger"
            >
              <Trash2 size={17} />
            </button>
          </li>
        ))}
      </ul>

      {adding && (
        <AdminForm
          title="Add admin"
          onDone={() => {
            setAdding(false);
            invalidate();
          }}
        />
      )}

      {editing !== null && (
        <AdminForm
          title="Edit admin"
          adminId={editing}
          onDone={() => {
            setEditing(null);
            invalidate();
          }}
        />
      )}

      {deleting !== null && target && (
        <ConfirmDialog
          title="Delete admin"
          message={`Remove admin access for ${target.username}? They will no longer be able to sign in as an admin.`}
          confirmLabel="Delete admin"
          busy={deleteMutation.isPending}
          onConfirm={() => deleteMutation.mutate(deleting)}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

function AdminForm({
  title,
  adminId,
  onDone,
}: {
  title: string;
  adminId?: number;
  onDone: () => void;
}) {
  const { toast } = useToast();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (adminId) {
        const payload: { username?: string; password?: string } = {};
        if (username.trim()) payload.username = username.trim();
        if (password) payload.password = password;
        if (!payload.username && !payload.password) {
          toast("error", "Nothing to change");
          return;
        }
        await api.updateAdmin(adminId, payload);
        toast("success", "Admin updated");
      } else {
        await api.createAdmin(username.trim(), password);
        toast("success", "Admin created");
      }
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
          <label htmlFor="admin-user" className={labelCls}>Username</label>
          <input
            id="admin-user"
            className={inputCls}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="2-32 characters"
            required={!adminId}
            autoComplete="username"
          />
        </div>
        <div>
          <label htmlFor="admin-pass" className={labelCls}>
            Password {adminId && <span className="normal-case text-ink-faint">(leave blank to keep current)</span>}
          </label>
          <input
            id="admin-pass"
            type="password"
            className={inputCls}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 8 characters"
            minLength={8}
            required={!adminId}
            autoComplete="new-password"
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
            {busy ? "Saving…" : adminId ? "Save changes" : "Create admin"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
