export type MapAction = "map" | "directions";

// Use the current address rather than unverified or stale seed coordinates.
// Omitting origin lets Maps offer the device location or ask for a starting point.
export function shopLocationUrl(
  address: string | null | undefined,
  action: MapAction,
) {
  const destination = address?.trim().replace(/\s+/g, " ");
  if (!destination) return null;
  const encoded = encodeURIComponent(destination);
  return action === "directions"
    ? `https://www.google.com/maps/dir/?api=1&destination=${encoded}`
    : `https://www.google.com/maps/search/?api=1&query=${encoded}`;
}
