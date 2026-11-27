import { type Client, checkError } from "./shared";
import { photoContentType } from "../lib/photo-bytes";
export type PhotoBucket = "avatars" | "shop-images";
export function createMediaRepository(client: Client) {
  return {
    async upload(
      bucket: PhotoBucket,
      path: string,
      bytes: ArrayBuffer,
      mime: string,
    ) {
      if (photoContentType(bytes) !== mime)
        throw new Error(
          "Photo format does not match its contents. Please select it again.",
        );
      const { error } = await client.storage
        .from(bucket)
        .upload(path, bytes, { contentType: mime, upsert: false });
      checkError(error);
    },
    async remove(bucket: PhotoBucket, path: string) {
      const { error } = await client.storage.from(bucket).remove([path]);
      checkError(error);
    },
    async url(bucket: PhotoBucket, path: string | null) {
      if (!path) return null;
      if (bucket === "shop-images")
        return client.storage.from(bucket).getPublicUrl(path).data.publicUrl;
      const { data, error } = await client.storage
        .from(bucket)
        .createSignedUrl(path, 3600);
      checkError(error);
      return data?.signedUrl ?? null;
    },
    async avatar(userId: string, path: string) {
      const { data, error } = await client
        .from("profiles")
        .update({ profile_image_path: path })
        .eq("id", userId)
        .select("*")
        .single();
      checkError(error);
      if (!data) throw new Error("Profile unavailable.");
      return data;
    },
    async shopPhoto(
      shopId: string,
      kind: "logo_path" | "cover_image_path",
      path: string,
    ) {
      const fields =
        kind === "logo_path" ? { logo_path: path } : { cover_image_path: path };
      const { error } = await client
        .from("shops")
        .update(fields)
        .eq("shop_id", shopId)
        .select("shop_id")
        .single();
      checkError(error);
    },
  };
}
