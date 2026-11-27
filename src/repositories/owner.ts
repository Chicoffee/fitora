import type { QueryData } from "@supabase/supabase-js";
import { photoContentType } from "../lib/photo-bytes";
import {
  type Client,
  type Row,
  checkError,
  pageOf,
  PAGE_SIZE,
  isUuid,
  literalPattern,
  imageOrder,
  imageUrl,
} from "./shared";
import { rentalsQuery, mapRental } from "./rentals";
export const bookingFilters = [
  "All",
  "Active",
  "Pending",
  "Completed",
  "Cancelled",
] as const;
export type OwnerFilter = (typeof bookingFilters)[number];
const statuses: Record<OwnerFilter, Row<"rentals">["rental_status"][]> = {
  All: [],
  Active: ["confirmed", "ready_for_pickup", "rented", "picked_up", "returned"],
  Pending: ["pending"],
  Completed: ["completed"],
  Cancelled: ["cancelled", "rejected", "expired"],
};
const itemQuery = (client: Client) =>
  client
    .from("items")
    .select(
      "*,category:categories(category_name),variants:item_variants(*),images:item_images(*)",
    );
type OwnerItemRow = QueryData<ReturnType<typeof itemQuery>>[number];
function itemView(client: Client, i: OwnerItemRow) {
  return {
    ...i,
    images: [...i.images].sort(imageOrder),
    imageUrl: imageUrl(client, [...i.images].sort(imageOrder)[0]?.storage_path),
  };
}
export type OwnerItem = ReturnType<typeof itemView>;
export type VariantDraft = Pick<
  Row<"item_variants">,
  "variant_id" | "size" | "color" | "quantity" | "status"
>;
export type PhotoDraft = Pick<Row<"item_images">, "image_id" | "storage_path">;
export type ItemDraft = Pick<
  Row<"items">,
  | "size_guide"
  | "category_id"
  | "item_name"
  | "description"
  | "rental_price"
  | "security_deposit"
  | "condition"
  | "status"
>;
export function createOwnerRepository(client: Client) {
  const contacts = async (
    shopId: string,
    ids: string[],
    signal?: AbortSignal,
  ) => {
    if (!ids.length) return [];
    const { data, error } = await client
      .rpc("owner_booking_customers", { p_shop_id: shopId, p_rental_ids: ids })
      .abortSignal(signal ?? new AbortController().signal);
    checkError(error);
    return data ?? [];
  };
  return {
    async shops(ownerId: string, signal?: AbortSignal) {
      const { data, error } = await client
        .from("shops")
        .select("*")
        .eq("owner_id", ownerId)
        .order("shop_name")
        .abortSignal(signal ?? new AbortController().signal);
      checkError(error);
      return data ?? [];
    },
    async listedItemCount(shopId: string, signal?: AbortSignal) {
      if (!isUuid(shopId)) throw new Error("Select a shop to view its listings.");
      const { count, error } = await client
        .from("items")
        .select("item_id", { count: "exact", head: true })
        .eq("shop_id", shopId)
        .in("status", ["available", "unavailable"])
        .abortSignal(signal ?? new AbortController().signal);
      checkError(error);
      return count ?? 0;
    },
    async dashboard(shopId: string, signal?: AbortSignal) {
      const { data, error } = await client
        .rpc("owner_dashboard", { p_shop_id: shopId })
        .abortSignal(signal ?? new AbortController().signal);
      checkError(error);
      if (!data?.[0]) throw new Error("Shop summary unavailable.");
      return data[0];
    },
    async bookings(
      shopId: string,
      filter: OwnerFilter = "All",
      page = 0,
      search = "",
      signal?: AbortSignal,
    ) {
      let query = rentalsQuery(client)
        .eq("shop_id", shopId)
        .order("created_at", { ascending: false })
        .order("rental_id");
      if (filter !== "All") query = query.in("rental_status", statuses[filter]);
      if (search.trim())
        query = query.ilike(
          "reservation_reference",
          literalPattern(search.trim().slice(0, 100)),
        );
      const { data, error } = await query
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)
        .abortSignal(signal ?? new AbortController().signal);
      checkError(error);
      const customers = await contacts(
        shopId,
        (data ?? []).map((r) => r.rental_id),
        signal,
      );
      return pageOf(
        (data ?? []).map((r) => ({
          ...mapRental(client, r),
          customer: customers.find((c) => c.rental_id === r.rental_id) ?? null,
        })),
      );
    },
    async booking(shopId: string, id: string, signal?: AbortSignal) {
      if (!isUuid(id)) return null;
      const { data, error } = await rentalsQuery(client)
        .eq("shop_id", shopId)
        .eq("rental_id", id)
        .abortSignal(signal ?? new AbortController().signal)
        .maybeSingle();
      checkError(error);
      if (!data) return null;
      const customers = await contacts(shopId, [id], signal);
      return {
        ...mapRental(client, data),
        customer: customers.find((c) => c.rental_id === id) ?? null,
      };
    },
    async decide(id: string, decision: "confirmed" | "rejected") {
      const { error } = await client.rpc("owner_booking_decision", {
        p_rental_id: id,
        p_decision: decision,
      });
      checkError(error);
    },
    async inventory(
      shopId: string,
      search = "",
      page = 0,
      signal?: AbortSignal,
    ) {
      let query = itemQuery(client)
        .eq("shop_id", shopId)
        .neq("status", "archived")
        .order("item_name")
        .order("item_id");
      if (search.trim())
        query = query.ilike(
          "item_name",
          literalPattern(search.trim().slice(0, 100)),
        );
      const { data, error } = await query
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)
        .abortSignal(signal ?? new AbortController().signal);
      checkError(error);
      return pageOf((data ?? []).map((i) => itemView(client, i)));
    },
    async item(shopId: string, id: string, signal?: AbortSignal) {
      if (!isUuid(id)) return null;
      const { data, error } = await itemQuery(client)
        .eq("shop_id", shopId)
        .eq("item_id", id)
        .abortSignal(signal ?? new AbortController().signal)
        .maybeSingle();
      checkError(error);
      return data ? itemView(client, data) : null;
    },
    async removeItem(shopId: string, itemId: string) {
      const { data, error } = await client.rpc("owner_remove_item", {
        p_shop_id: shopId,
        p_item_id: itemId,
      });
      checkError(error);
      return data;
    },
    async saveItem(
      shopId: string,
      id: string,
      item: ItemDraft,
      variants: VariantDraft[],
      images: PhotoDraft[],
    ) {
      const { data, error } = await client.rpc("owner_save_item", {
        p_shop_id: shopId,
        p_item_id: id,
        p_item: { ...item },
        p_variants: variants.map((v) => ({ ...v })),
        p_images: images.map((i) => ({ ...i })),
      });
      checkError(error);
      return data;
    },
    async uploadPhoto(path: string, bytes: ArrayBuffer, contentType: string) {
      if (photoContentType(bytes) !== contentType)
        throw new Error(
          "Photo format does not match its contents. Please select it again.",
        );
      const { error } = await client.storage
        .from("item-images")
        .upload(path, bytes, { contentType, upsert: false });
      checkError(error);
      return path;
    },
    async removeUnusedPhotos(paths: string[]) {
      if (!paths.length) return;
      const { error } = await client.storage.from("item-images").remove(paths);
      checkError(error);
    },
    async saveShop(
      shopId: string,
      ownerId: string,
      fields: Pick<
        Row<"shops">,
        | "shop_name"
        | "description"
        | "address"
        | "phone_number"
        | "email"
        | "opening_time"
        | "closing_time"
      > & { shop_status?: "active" },
    ) {
      const { data, error } = await client
        .from("shops")
        .update(fields)
        .eq("shop_id", shopId)
        .eq("owner_id", ownerId)
        .select("shop_id")
        .single();
      checkError(error);
      return data;
    },
    async transactions(shopId: string, page = 0, signal?: AbortSignal) {
      const { data, error } = await client
        .from("payments")
        .select(
          "*,rental:rentals!inner(rental_id,reservation_reference,shop_id)",
        )
        .eq("rental.shop_id", shopId)
        .order("created_at", { ascending: false })
        .order("payment_id")
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)
        .abortSignal(signal ?? new AbortController().signal);
      checkError(error);
      return pageOf(data ?? []);
    },
  };
}
export type OwnerBooking = NonNullable<
  Awaited<ReturnType<ReturnType<typeof createOwnerRepository>["booking"]>>
>;
