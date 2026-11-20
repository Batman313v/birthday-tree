import type { Person } from "../api/types";

function escape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

/** Build a vCard 3.0 for a person (used by "Add to contacts" on phones). */
export function vcardFor(person: Person): string {
  const parts = person.name.trim().split(/\s+/);
  const last = parts.length > 1 ? parts[parts.length - 1] : "";
  const first = parts.length > 1 ? parts.slice(0, -1).join(" ") : person.name;
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${escape(last)};${escape(first)};;;`,
    `FN:${escape(person.name)}`,
  ];
  if (person.phone) lines.push(`TEL;TYPE=CELL:${person.phone.replace(/[^+\d]/g, "")}`);
  if (person.email) lines.push(`EMAIL:${person.email}`);
  if (person.address) lines.push(`ADR;TYPE=HOME:;;${escape(person.address)};;;;`);
  // vCard 3.0 BDAY requires a full YYYYMMDD; skip partial dates.
  if (person.birthDate && /^\d{4}-\d{2}-\d{2}$/.test(person.birthDate)) {
    lines.push(`BDAY:${person.birthDate.replace(/-/g, "")}`);
  }
  lines.push("END:VCARD");
  return lines.join("\r\n");
}

/** Download the person as a .vcf file; phones open an "add to contacts" sheet. */
export function downloadVcard(person: Person): void {
  const blob = new Blob([vcardFor(person)], { type: "text/vcard;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${person.name}.vcf`.replace(/[\\/:*?"<>|]/g, "_");
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
