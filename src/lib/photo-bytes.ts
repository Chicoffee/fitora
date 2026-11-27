// Check the actual file contents, not the picker-provided MIME type.
export function photoContentType(bytes: ArrayBuffer) {
  if (bytes.byteLength > 6 * 1024 * 1024)
    throw new Error("Choose a photo smaller than 6 MB.");
  const b = new Uint8Array(bytes);
  if (b.length >= 12) {
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
    if ([137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => b[i] === v))
      return "image/png";
    if (
      [82, 73, 70, 70].every((v, i) => b[i] === v) &&
      [87, 69, 66, 80].every((v, i) => b[i + 8] === v)
    )
      return "image/webp";
  }
  throw new Error(
    "The selected file could not be read as a photo. Please choose a JPEG, PNG or WebP image again.",
  );
}
