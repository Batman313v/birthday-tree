import { useEffect, useState } from "react";
import { Download, Share } from "lucide-react";
import { Modal } from "./Modal";

// The browser fires this (Chromium: Android Chrome, desktop Chrome/Edge) once the
// app is installable; iOS Safari never fires it, so iOS gets instructions instead.
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISSED_KEY = "install-prompt-dismissed";

function isIOS(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent);
}

export function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onBefore = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBefore);
    return () => window.removeEventListener("beforeinstallprompt", onBefore);
  }, []);

  // Mounting here is enough to know the user signed in: AppShell only renders
  // once a session exists. Prompt on mobile, once per browser.
  const showable = isIOS() || deferred !== null;
  useEffect(() => {
    if (!showable) return;
    if (localStorage.getItem(DISMISSED_KEY)) return;
    setOpen(true);
  }, [showable]);

  if (!open) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISSED_KEY, "1");
    setOpen(false);
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    if (choice.outcome === "accepted") setDeferred(null);
    dismiss();
  };

  if (isIOS()) {
    return (
      <Modal title="Install the app" onClose={dismiss}>
        <div className="space-y-4">
          <p className="text-sm font-semibold text-ink-soft">
            Put the family app on your home screen — it works offline and opens in its own
            window, just like an app.
          </p>
          <ol className="space-y-3">
            <li className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cream text-ink-soft">
                <Share size={16} />
              </span>
              <span className="text-sm font-semibold">
                Tap the Share button (the square with an arrow) at the bottom of the Safari
                bar.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cream text-ink-soft">
                2
              </span>
              <span className="text-sm font-semibold">
                Choose <em>Add to Home Screen</em> in the menu.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cream text-ink-soft">
                3
              </span>
              <span className="text-sm font-semibold">
                Tap <em>Add</em> in the top-right corner.
              </span>
            </li>
          </ol>
          <button
            onClick={dismiss}
            className="h-11 w-full rounded-xl bg-primary text-sm font-bold text-white transition hover:bg-primary-deep"
          >
            Got it
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Install the app" onClose={dismiss}>
      <div className="space-y-4">
        <p className="text-sm font-semibold text-ink-soft">
          Get the family app on your home screen — it works offline and opens in its own
          window, just like an app.
        </p>
        <div className="flex gap-3">
          <button
            onClick={dismiss}
            className="h-11 flex-1 rounded-xl border border-line text-sm font-bold text-ink-soft transition hover:bg-cream"
          >
            Not now
          </button>
          <button
            onClick={install}
            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-white transition hover:bg-primary-deep"
          >
            <Download size={16} />
            Install app
          </button>
        </div>
      </div>
    </Modal>
  );
}
