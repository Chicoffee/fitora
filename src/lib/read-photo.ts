import { photoContentType } from "./photo-bytes";

export async function readPhoto(uri: string) {
  const response = await fetch(uri);
  if (!response.ok)
    throw new Error("Unable to read this photo. Please select it again.");
  const bytes = await response.arrayBuffer();
  return { bytes, mime: photoContentType(bytes) };
}
