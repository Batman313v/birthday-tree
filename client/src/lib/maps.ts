/** Google Maps directions link; opens the Maps app with the address as destination. */
export function mapsNavigateUrl(address: string | null): string | null {
  const q = address?.trim();
  if (!q) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`;
}
