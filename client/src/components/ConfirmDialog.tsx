import { Modal } from "./Modal";

export function ConfirmDialog({
  title,
  message,
  confirmLabel = "Delete",
  onConfirm,
  onClose,
  busy = false,
  tone = "danger",
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
  busy?: boolean;
  tone?: "danger" | "primary";
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-sm text-ink-soft">{message}</p>
      <div className="mt-5 flex justify-end gap-2">
        <button
          onClick={onClose}
          className="h-11 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink-soft transition hover:bg-cream"
        >
          Cancel
        </button>
        <button
          onClick={onConfirm}
          disabled={busy}
          className={`h-11 rounded-xl px-4 text-sm font-bold text-white transition disabled:opacity-60 ${
            tone === "danger"
              ? "bg-danger hover:bg-danger-deep"
              : "bg-primary hover:bg-primary-deep"
          }`}
        >
          {busy ? "Working…" : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
