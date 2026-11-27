/** Manual alternative derived from the server-issued secret, never a booking ID. */
export function pickupDisplayCode(token: string): string {
  if (!/^[0-9a-f]{64}$/.test(token)) throw new Error("Invalid pickup QR.");
  const digits = (Number.parseInt(token.slice(0, 10), 16) % 1_000_000_000_000)
    .toString()
    .padStart(12, "0");
  return `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8)}`;
}

export function normalizePickupInput(value: string): string {
  const token = value.trim().replace(/^fitora:pickup:/, "");
  if (/^[0-9a-f]{64}$/.test(token)) return token;
  const digits = token.replace(/[ -]/g, "");
  if (/^\d{12}$/.test(digits)) return digits;
  throw new Error("Scan a FITORA QR or enter the 12-digit pickup code.");
}
