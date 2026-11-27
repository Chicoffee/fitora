import type { ImagePickerAsset } from "expo-image-picker";
import { randomUUID } from "expo-crypto";
import { mediaRepository } from "../repositories";
import type { PhotoBucket } from "../repositories/media";
import { readPhoto } from "./read-photo";

export async function saveAccountPhoto(
  asset: ImagePickerAsset,
  bucket: PhotoBucket,
  folder: string,
  previousPath: string | null,
  onSave: (path: string) => Promise<void>,
) {
  if (asset.fileSize && asset.fileSize > 6291456)
    throw new Error("Choose a photo smaller than 6 MB.");
  const { bytes, mime } = await readPhoto(asset.uri);
  const path =
    folder +
    "/" +
    randomUUID() +
    (mime === "image/png" ? ".png" : mime === "image/webp" ? ".webp" : ".jpg");
  const repository = mediaRepository();
  await repository.upload(bucket, path, bytes, mime);
  try {
    await onSave(path);
  } catch (error) {
    // Storage RLS prevents deletion if an uncertain save actually succeeded.
    await repository.remove(bucket, path).catch(() => {});
    throw error;
  }
  if (previousPath)
    await repository.remove(bucket, previousPath).catch(() => {});
}
