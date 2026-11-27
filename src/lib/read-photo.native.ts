import { File } from "expo-file-system";
import { photoContentType } from "./photo-bytes";

export async function readPhoto(uri: string) {
  // Native picker URIs are local files. Fetch can return an error page as bytes.
  const file = new File(uri);
  if (!file.exists)
    throw new Error(
      "This photo is no longer available. Please select it again.",
    );
  if (file.size > 6 * 1024 * 1024)
    throw new Error("Choose a photo smaller than 6 MB.");
  const bytes = await file.arrayBuffer();
  return { bytes, mime: photoContentType(bytes) };
}
