import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
export type Client = SupabaseClient<Database>;
export type Row<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export const PAGE_SIZE = 24;
export type DataPage<T> = { rows: T[]; hasMore: boolean };
export function pageOf<T>(rows: T[]): DataPage<T> {
  return { rows: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE };
}
export const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export function checkError(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}
export function literalPattern(value: string) {
  return "%" + value.replace(/[\\%_]/g, "\\$&") + "%";
}
export function imageUrl(
  client: Client,
  path: string | null | undefined,
): string | null {
  if (
    !path ||
    path.startsWith("/") ||
    path.split("/").includes("..") ||
    /^[a-z]+:/i.test(path)
  )
    return null;
  return client.storage.from("item-images").getPublicUrl(path).data.publicUrl;
}
export const imageOrder = (
  a: Pick<Row<"item_images">, "is_primary" | "display_order" | "image_id">,
  b: Pick<Row<"item_images">, "is_primary" | "display_order" | "image_id">,
) =>
  Number(b.is_primary) - Number(a.is_primary) ||
  a.display_order - b.display_order ||
  a.image_id.localeCompare(b.image_id);
export const statusLabel = (status: string) =>
  status === "voided" ? "No payment due" : status.replaceAll("_", " ").replace(/^./, (s) => s.toUpperCase());
