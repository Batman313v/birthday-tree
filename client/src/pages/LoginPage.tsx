import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { TreePine, Users, ShieldCheck } from "lucide-react";
import { api, ApiError } from "../api/client";
import { useAuth } from "../state/AuthContext";
import { DateField } from "../components/DateField";

type Tab = "guest" | "admin";

const TABS: Array<{ id: Tab; label: string; icon: typeof Users }> = [
  { id: "guest", label: "Guest", icon: Users },
  { id: "admin", label: "Admin", icon: ShieldCheck },
];

const inputCls =
  "h-12 w-full rounded-xl border border-line bg-surface px-3.5 text-base font-semibold text-ink placeholder:font-normal placeholder:text-ink-faint focus:border-primary/50";
const labelCls = "mb-1.5 block text-xs font-extrabold uppercase tracking-wide text-ink-faint";

export function LoginPage() {
  const [tab, setTab] = useState<Tab>("guest");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [month, setMonth] = useState("");
  const [day, setDay] = useState("");
  const [year, setYear] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { refresh } = useAuth();
  const navigate = useNavigate();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (tab === "guest") {
        if (!firstName.trim() || !lastName.trim() || !month || !day || !year) {
          setError("Please enter your first name, last name, and full birthday.");
          return;
        }
        const d = Number(day);
        const y = Number(year);
        if (!Number.isInteger(d) || d < 1 || d > 31 || !Number.isInteger(y) || y < 1900 || y > 2100) {
          setError("Please check the day and year of your birthday.");
          return;
        }
        const birthday = `${year}-${month.padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        await api.login({ kind: "guest", firstName: firstName.trim(), lastName: lastName.trim(), birthday });
      } else {
        await api.login({ kind: "admin", username: username.trim(), password });
      }
      await refresh();
      navigate("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not sign in. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-cream px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary text-white shadow-lg shadow-primary/20">
            <TreePine size={34} />
          </div>
          <h1 className="text-2xl font-bold">Family Tree</h1>
          <p className="mt-1 text-sm font-semibold text-ink-faint">Birthdays &amp; family tree</p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-6">
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-cream-deep p-1" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => {
                  setTab(t.id);
                  setError(null);
                }}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-lg px-1 py-2 text-xs font-extrabold transition sm:text-sm ${
                  tab === t.id ? "bg-surface text-primary-deep shadow-sm" : "text-ink-faint hover:text-ink"
                }`}
              >
                <t.icon size={16} />
                {t.label}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-4">
            {tab === "guest" && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="login-first" className={labelCls}>First name</label>
                    <input
                      id="login-first"
                      className={inputCls}
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="As recorded in the family list"
                      autoComplete="given-name"
                    />
                  </div>
                  <div>
                    <label htmlFor="login-last" className={labelCls}>Last name</label>
                    <input
                      id="login-last"
                      className={inputCls}
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="As recorded in the family list"
                      autoComplete="family-name"
                    />
                  </div>
                </div>
                <div>
                  <span className={labelCls}>Birthday</span>
                  <DateField
                    value={{ month, day, year }}
                    onChange={(p) => {
                      setMonth(p.month);
                      setDay(p.day);
                      setYear(p.year);
                    }}
                    label="Birth"
                    inputCls={inputCls}
                    requireMonth
                  />
                </div>
                <p className="text-xs font-semibold leading-relaxed text-ink-faint">
                  Enter your name and birthday as an admin recorded them. This gives you read-only access.
                </p>
              </>
            )}

            {tab === "admin" && (
              <>
                <div>
                  <label htmlFor="login-user" className={labelCls}>Username</label>
                  <input
                    id="login-user"
                    className={inputCls}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                  />
                </div>
                <div>
                  <label htmlFor="login-pass" className={labelCls}>Password</label>
                  <input
                    id="login-pass"
                    type="password"
                    className={inputCls}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                </div>
              </>
            )}

            {error && (
              <div role="alert" className="rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm font-bold text-danger-deep">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="h-12 w-full rounded-xl bg-primary text-base font-bold text-white transition hover:bg-primary-deep disabled:opacity-60"
            >
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs font-semibold text-ink-faint">
          Installable as an app — use “Add to Home Screen” on your phone.
        </p>
      </div>
    </div>
  );
}
