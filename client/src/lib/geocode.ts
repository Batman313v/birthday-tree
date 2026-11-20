export type AddressCheck =
  | { status: "found"; display: string }
  | { status: "not-found" }
  | { status: "error" };

/**
 * Best-effort address validation via OpenStreetMap Nominatim (free, no key,
 * no server involved). Resolves with the best match's display name when the
 * address is recognized, "not-found" when it isn't, and "error" when the
 * lookup itself fails (offline, rate-limited…). Never blocks saving.
 */
export async function checkAddress(address: string): Promise<AddressCheck> {
  const q = address.trim();
  if (!q) return { status: "error" };
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`,
      { headers: { Accept: "application/json" } },
    );
    if (!res.ok) return { status: "error" };
    const rows = (await res.json()) as Array<{ display_name: string }>;
    if (rows.length === 0) return { status: "not-found" };
    return { status: "found", display: rows[0].display_name };
  } catch {
    return { status: "error" };
  }
}
