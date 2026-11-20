import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Camera, CheckCircle2, Loader2, Search, Trash2 } from "lucide-react";
import { api, ApiError } from "../api/client";
import type { PersonDetail, PersonInput } from "../api/types";
import { checkAddress, type AddressCheck } from "../lib/geocode";
import { joinDateParts, splitDateParts, type DateParts } from "../lib/dates";
import { useToast } from "./Toast";
import { Avatar } from "./Avatar";
import { ConfirmDialog } from "./ConfirmDialog";
import { DateField } from "./DateField";

const inputCls =
  "h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm font-semibold text-ink placeholder:font-normal placeholder:text-ink-faint focus:border-primary/50";
const labelCls = "mb-1.5 block text-xs font-extrabold uppercase tracking-wide text-ink-faint";

export function PersonForm({
  initial,
  nextNumber,
  onClose,
}: {
  initial: PersonDetail | null;
  nextNumber: number;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(initial?.name ?? "");
  const [number, setNumber] = useState(initial?.number != null ? String(initial.number) : "");
  const [date, setDate] = useState<DateParts>(splitDateParts(initial?.birthDate ?? null));
  const [joined, setJoined] = useState<DateParts>(splitDateParts(initial?.joinedFamilyDate ?? null));
  const [deceased, setDeceased] = useState(initial?.deceased ?? false);
  const [deathDate, setDeathDate] = useState<DateParts>(splitDateParts(initial?.deathDate ?? null));
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [legalName, setLegalName] = useState(initial?.legalName ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [addrCheck, setAddrCheck] = useState<{ key: string; result: AddressCheck | null } | null>(null);
  const [parentIds, setParentIds] = useState<number[]>(initial?.parents.map((p) => p.id) ?? []);
  const [parentQuery, setParentQuery] = useState("");
  const [spouseId, setSpouseId] = useState<number | null>(initial?.spouses[0]?.id ?? null);
  const [spouseQuery, setSpouseQuery] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [makeRoot, setMakeRoot] = useState(false);
  const [confirmNumber, setConfirmNumber] = useState(false);

  const peopleQuery = useQuery({ queryKey: ["people", "all"], queryFn: () => api.people() });

  // Best-effort address validation: after a pause in typing, geocode the
  // address and show whether it was recognized (never blocks saving).
  useEffect(() => {
    const q = address.trim();
    if (!q) {
      setAddrCheck(null);
      return;
    }
    setAddrCheck((c) => (c?.key === q ? c : { key: q, result: null }));
    const t = setTimeout(() => {
      void checkAddress(q).then((result) => {
        setAddrCheck((c) => (c?.key === q ? { key: q, result } : c));
      });
    }, 1000);
    return () => clearTimeout(t);
  }, [address]);

  const filterPeople = useMemo(() => {
    return (peopleQuery.data ?? []).filter((p) => p.id !== initial?.id);
  }, [peopleQuery.data, initial?.id]);

  const parentOptions = useMemo(() => {
    const q = parentQuery.trim().toLowerCase();
    return filterPeople
      .filter((p) => !q || p.name.toLowerCase().includes(q) || (p.number != null && String(p.number) === q))
      .slice(0, 50);
  }, [filterPeople, parentQuery]);

  const spouseOptions = useMemo(() => {
    const q = spouseQuery.trim().toLowerCase();
    return filterPeople
      .filter((p) => p.id !== spouseId)
      .filter((p) => !q || p.name.toLowerCase().includes(q) || (p.number != null && String(p.number) === q))
      .slice(0, 50);
  }, [filterPeople, spouseId, spouseQuery]);

  // Numbers can be shared; find who already has the entered number.
  const numberConflict = useMemo(() => {
    const n = number.trim() === "" ? null : Number(number);
    if (n === null) return null;
    return (peopleQuery.data ?? []).find((p) => p.number === n && p.id !== initial?.id) ?? null;
  }, [number, peopleQuery.data, initial?.id]);

  const toggleParent = (id: number) => {
    setParentIds((ids) => {
      if (ids.includes(id)) return ids.filter((x) => x !== id);
      if (ids.length >= 2) return ids; // max two parents
      return [...ids, id];
    });
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const birthdayValue = joinDateParts(date);
      const joinedValue = joinDateParts(joined);
      // Store null (the default) when the joined date equals the birthday, or when
      // an existing default was left untouched; otherwise store the explicit value.
      const initialJoined = initial?.joinedFamilyDate ?? null;
      const initialWasExplicit = initial !== null && initialJoined !== (initial.birthDate ?? null);
      const joinedUntouched = joinedValue === initialJoined;
      const joinedToSend =
        !initialWasExplicit && joinedUntouched ? null : joinedValue === birthdayValue ? null : joinedValue;

      const input: PersonInput = {
        name: name.trim(),
        number: number.trim() === "" ? null : Number(number),
        birthDate: birthdayValue,
        joinedFamilyDate: joinedToSend,
        deceased,
        deathDate: deceased ? joinDateParts(deathDate) : null,
        phone: phone.trim() || null,
        email: email.trim() || null,
        address: address.trim() || null,
        legalName: legalName.trim() || null,
        notes: notes.trim() || null,
      };

      let savedId: number;
      if (initial) {
        const updated = await api.updatePerson(initial.id, input);
        savedId = updated.id;
        // Reconcile parent links.
        const before = new Set(initial.parents.map((p) => p.id));
        const after = new Set(parentIds);
        for (const pid of before) {
          if (!after.has(pid)) await api.removeParent(initial.id, pid);
        }
        for (const pid of after) {
          if (!before.has(pid)) await api.addParent(initial.id, pid);
        }
        // Reconcile spouse link.
        const prevSpouse = initial.spouses[0]?.id ?? null;
        if (prevSpouse !== null && prevSpouse !== spouseId) {
          await api.removeSpouse(savedId, prevSpouse);
        }
        if (spouseId !== null && spouseId !== prevSpouse) {
          await api.addSpouse(savedId, spouseId);
        }
      } else {
        const created = await api.createPerson(input);
        savedId = created.id;
        for (const pid of parentIds) {
          await api.addParent(savedId, pid);
        }
        if (spouseId !== null) {
          await api.addSpouse(savedId, spouseId);
        }
        // The first person added is already the root; the checkbox moves the
        // root here when a different person is currently the root.
        if (makeRoot && !created.isRoot) {
          await api.updateSettings({ rootPersonId: savedId });
        }
      }

      if (photoFile) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(new Error("Could not read file"));
          reader.readAsDataURL(photoFile);
        });
        const base64 = dataUrl.split(",")[1]!;
        await api.uploadPhoto(savedId, base64, photoFile.type);
      }

      queryClient.invalidateQueries({ queryKey: ["people"] });
      queryClient.invalidateQueries({ queryKey: ["person", savedId] });
      queryClient.invalidateQueries({ queryKey: ["tree"] });
      queryClient.invalidateQueries({ queryKey: ["birthdays"] });
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      return savedId;
    },
    onSuccess: (id) => {
      toast("success", initial ? "Person updated" : `Added as #${number.trim() === "" ? nextNumber : number}`);
      onClose();
      if (!initial) window.history.replaceState(null, "", `/people/${id}`);
    },
    onError: (err) => {
      toast("error", err instanceof ApiError ? err.message : "Something went wrong");
    },
  });

  const onPickFile = (f: File | null) => {
    if (!f) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) {
      toast("error", "Please choose a JPEG, PNG, or WebP image.");
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      toast("error", "Image is larger than 5 MB.");
      return;
    }
    setPhotoFile(f);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) {
          toast("error", "Name is required");
          return;
        }
        if (numberConflict) setConfirmNumber(true);
        else mutation.mutate();
      }}
      className="space-y-4"
    >
      {/* Photo */}
      <div className="flex items-center gap-4">
        <Avatar
          name={name || "?"}
          photo={photoFile ? URL.createObjectURL(photoFile) : initial?.photo ?? null}
          size="xl"
        />
        <div className="flex flex-col gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => onPickFile(e.target.files?.[0] ?? null)}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm font-bold text-ink-soft transition hover:border-primary/40 hover:text-primary-deep"
          >
            <Camera size={16} />
            {photoFile ? "Replace photo" : initial?.photo ? "Replace photo" : "Add photo"}
          </button>
          {initial?.photo && (
            <button
              type="button"
              onClick={async () => {
                await api.deletePhoto(initial.id);
                queryClient.invalidateQueries({ queryKey: ["person", initial.id] });
                toast("success", "Photo removed");
              }}
              className="flex h-10 items-center gap-2 rounded-xl border border-danger/30 bg-danger-soft px-3 text-sm font-bold text-danger-deep transition hover:border-danger/60"
            >
              <Trash2 size={16} />
              Remove photo
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label htmlFor="pf-name" className={labelCls}>Full name</label>
          <input id="pf-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Eleanor Whitfield" required />
        </div>
        <div className="col-span-2">
          <label htmlFor="pf-legal" className={labelCls}>Legal name</label>
          <input
            id="pf-legal"
            className={inputCls}
            value={legalName}
            onChange={(e) => setLegalName(e.target.value)}
            placeholder="If different from the name above"
          />
          <p className="mt-1 text-xs font-semibold text-ink-faint">
            Only shown on their profile page.
          </p>
        </div>
        <div>
          <label htmlFor="pf-number" className={labelCls}>Family number</label>
          <input
            id="pf-number"
            className={inputCls}
            inputMode="numeric"
            value={number}
            onChange={(e) => setNumber(e.target.value.replace(/\D/g, ""))}
            placeholder={`auto: #${nextNumber}`}
          />
          <p className="mt-1 text-xs font-semibold text-ink-faint">
            Can be shared — reusing a number asks for confirmation.
          </p>
        </div>
        <div>
          <label className={labelCls}>Phone</label>
          <input
            className={inputCls}
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+1 555 123 4567"
          />
        </div>
        <div className="col-span-2">
          <span className={labelCls}>Birthday (month, day and year are optional)</span>
          <DateField value={date} onChange={setDate} label="Birth" />
        </div>
        <div className="col-span-2">
          <span className={labelCls}>Joined family (defaults to their birthday)</span>
          <DateField value={joined} onChange={setJoined} label="Joined family" />
          <p className="mt-1 text-xs font-semibold text-ink-faint">
            When this is the same as the birthday (or empty), the birthday is used.
          </p>
        </div>
        <div className="col-span-2">
          <span className={labelCls}>Deceased</span>
          <label className="flex h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-surface px-3 transition hover:border-primary/40">
            <input
              type="checkbox"
              checked={deceased}
              onChange={(e) => setDeceased(e.target.checked)}
              className="h-5 w-5 shrink-0 accent-primary"
            />
            <span className="text-sm font-semibold text-ink-soft">This person has passed away</span>
          </label>
          {deceased && (
            <div className="mt-3">
              <span className={labelCls}>Date of death (month, day and year are optional)</span>
              <DateField value={deathDate} onChange={setDeathDate} label="Death" />
            </div>
          )}
        </div>
        <div className="col-span-2">
          <label htmlFor="pf-email" className={labelCls}>Email</label>
          <input id="pf-email" type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
        </div>
        <div className="col-span-2">
          <label htmlFor="pf-address" className={labelCls}>Address</label>
          <input
            id="pf-address"
            className={inputCls}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street, city, state"
          />
          {address.trim() !== "" && addrCheck && (
            addrCheck.result === null ? (
              <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-ink-faint">
                <Loader2 size={13} className="shrink-0 animate-spin" />
                Checking address…
              </p>
            ) : addrCheck.result.status === "found" ? (
              <p className="mt-1 flex items-start gap-1.5 text-xs font-semibold text-festive">
                <CheckCircle2 size={13} className="mt-0.5 shrink-0" />
                <span>Looks good — {addrCheck.result.display}</span>
              </p>
            ) : addrCheck.result.status === "not-found" ? (
              <p className="mt-1 flex items-start gap-1.5 text-xs font-semibold text-warn">
                <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                <span>No matching address found — check for typos. You can still save.</span>
              </p>
            ) : (
              <p className="mt-1 text-xs font-semibold text-ink-faint">
                Couldn't verify the address right now. You can still save.
              </p>
            )
          )}
        </div>
        <div className="col-span-2">
          <label htmlFor="pf-notes" className={labelCls}>Notes</label>
          <textarea
            id="pf-notes"
            className={`${inputCls} h-24 resize-y py-2`}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Anything worth remembering…"
          />
        </div>
      </div>

      {/* Family root */}
      {!initial && (
        <div>
          <label className="flex h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-surface px-3 transition hover:border-primary/40">
            <input
              type="checkbox"
              checked={makeRoot}
              onChange={(e) => setMakeRoot(e.target.checked)}
              className="h-5 w-5 shrink-0 accent-primary"
            />
            <span className="text-sm font-semibold text-ink-soft">Make this person the family root</span>
          </label>
          <p className="mt-1 text-xs font-semibold text-ink-faint">
            The tree grows from the root. If no root exists yet, the first person you add becomes
            the root automatically.
          </p>
        </div>
      )}

      {/* Parents */}
      <div>
        <span className={labelCls}>
          Parents {parentIds.length > 0 && <span className="normal-case text-primary">({parentIds.length}/2)</span>}
        </span>
        <div className="space-y-2">
          {parentIds.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {parentIds.map((id) => {
                const p = (peopleQuery.data ?? []).find((x) => x.id === id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => toggleParent(id)}
                    className="flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary-softer py-1 pl-1 pr-3 text-sm font-bold text-primary-deep transition hover:border-danger/40 hover:bg-danger-soft hover:text-danger-deep"
                    title="Remove parent"
                  >
                    <span className="rounded-full bg-primary-soft px-2 py-0.5">{p?.name ?? "?"}</span>
                    <span aria-hidden>×</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input
              className={`${inputCls} pl-9`}
              value={parentQuery}
              onChange={(e) => setParentQuery(e.target.value)}
              placeholder={parentIds.length >= 2 ? "Maximum of two parents" : "Search people…"}
              disabled={parentIds.length >= 2}
            />
          </div>
          {parentQuery.trim() !== "" && parentIds.length < 2 && (
            <ul className="thin-scroll max-h-44 overflow-y-auto rounded-xl border border-line">
              {parentOptions.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => toggleParent(p.id)}
                    className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm font-semibold transition hover:bg-cream"
                  >
                    <Avatar name={p.name} photo={p.photo} size="sm" />
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    {p.number != null && (
                      <span className="text-xs font-extrabold text-ink-faint">#{p.number}</span>
                    )}
                  </button>
                </li>
              ))}
              {parentOptions.length === 0 && (
                <li className="px-3 py-3 text-sm font-semibold text-ink-faint">No matches</li>
              )}
            </ul>
          )}
        </div>
      </div>

      {/* Spouse */}
      <div>
        <span className={labelCls}>
          Spouse {spouseId !== null && <span className="normal-case text-primary">(1)</span>}
        </span>
        <div className="space-y-2">
          {spouseId !== null && (
            <div className="flex flex-wrap gap-2">
              {(() => {
                const sp = (peopleQuery.data ?? []).find((x) => x.id === spouseId);
                return (
                  <button
                    type="button"
                    onClick={() => setSpouseId(null)}
                    className="flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary-softer py-1 pl-1 pr-3 text-sm font-bold text-primary-deep transition hover:border-danger/40 hover:bg-danger-soft hover:text-danger-deep"
                    title="Remove spouse"
                  >
                    <span className="rounded-full bg-primary-soft px-2 py-0.5">{sp?.name ?? "?"}</span>
                    <span aria-hidden>×</span>
                  </button>
                );
              })()}
            </div>
          )}
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input
              className={`${inputCls} pl-9`}
              value={spouseQuery}
              onChange={(e) => setSpouseQuery(e.target.value)}
              placeholder={spouseId !== null ? "Change spouse" : "Search people…"}
            />
          </div>
          {spouseQuery.trim() !== "" && (
            <ul className="thin-scroll max-h-44 overflow-y-auto rounded-xl border border-line">
              {spouseOptions.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSpouseId(p.id);
                      setSpouseQuery("");
                    }}
                    className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-sm font-semibold transition hover:bg-cream"
                  >
                    <Avatar name={p.name} photo={p.photo} size="sm" />
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    {p.number != null && (
                      <span className="text-xs font-extrabold text-ink-faint">#{p.number}</span>
                    )}
                  </button>
                </li>
              ))}
              {spouseOptions.length === 0 && (
                <li className="px-3 py-3 text-sm font-semibold text-ink-faint">No matches</li>
              )}
            </ul>
          )}
        </div>
      </div>

      <div className="flex justify-end gap-2 border-t border-line-soft pt-4">
        <button
          type="button"
          onClick={onClose}
          className="h-11 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink-soft transition hover:bg-cream"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={mutation.isPending}
          className="h-11 rounded-xl bg-primary px-5 text-sm font-bold text-white transition hover:bg-primary-deep disabled:opacity-60"
        >
          {mutation.isPending ? "Saving…" : initial ? "Save changes" : "Add person"}
        </button>
      </div>

      {confirmNumber && numberConflict && (
        <ConfirmDialog
          title="Number already in use"
          message={`Number ${number} has already been assigned to ${numberConflict.name}. They will both have this number.`}
          confirmLabel="Use number anyway"
          tone="primary"
          busy={mutation.isPending}
          onConfirm={() => {
            setConfirmNumber(false);
            mutation.mutate();
          }}
          onClose={() => setConfirmNumber(false)}
        />
      )}
    </form>
  );
}
