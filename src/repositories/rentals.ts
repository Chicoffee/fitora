import type { QueryData } from "@supabase/supabase-js";
import {
  type Client,
  type Row,
  PAGE_SIZE,
  pageOf,
  checkError,
  imageUrl,
  imageOrder,
  isUuid,
  literalPattern,
} from "./shared";
export const rentalsQuery = (client: Client) =>
  client.from("rentals").select(`
 *,
 return_record:returns(*),
 receipt:receipts(receipt_id,receipt_reference,issued_at),
 payment:payments(payment_id,amount,payment_method,payment_status,reference_number,paid_at,is_simulated),
 matching_lines:rental_items(matching_item:items!rental_items_item_id_fkey!inner(item_name)),
 shop:shops(shop_id,shop_name,address,opening_time,closing_time,phone_number),
 lines:rental_items(
  rental_item_id,item_id,variant_id,quantity,agreed_rental_price,rental_days,subtotal,
  item:items!rental_items_item_id_fkey(item_id,item_name,images:item_images(image_id,storage_path,is_primary,display_order)),
  variant:item_variants!rental_items_variant_item_fk(size,color)
 )
`);
type RentalRecord = QueryData<ReturnType<typeof rentalsQuery>>[number];
export function mapRental(client: Client, r: RentalRecord) {
  return {
    ...r,
    lines: [...r.lines]
      .sort((a, b) => a.rental_item_id.localeCompare(b.rental_item_id))
      .map((line) => ({
        ...line,
        name: line.item?.item_name ?? "Item no longer available",
        imageUrl: imageUrl(
          client,
          [...(line.item?.images ?? [])].sort(imageOrder)[0]?.storage_path,
        ),
        size: line.variant?.size ?? "Unavailable",
        color: line.variant?.color ?? "Unavailable",
      })),
  };
}
export type Rental = ReturnType<typeof mapRental>;
export type RentalFilter = "All" | "Active" | "Completed" | "Cancelled";
const statuses: Record<RentalFilter, Row<"rentals">["rental_status"][]> = {
  All: [],
  Active: [
    "pending",
    "confirmed",
    "ready_for_pickup",
    "rented",
    "picked_up",
    "returned",
  ],
  Completed: ["completed"],
  Cancelled: ["cancelled", "rejected", "expired"],
};
export function createRentalRepository(client: Client) {
  return {
    async list(
      customerId: string,
      filter: RentalFilter = "All",
      page = 0,
      signal?: AbortSignal,
      search = "",
    ) {
      if (!isUuid(customerId))
        throw new Error("Please log in to view rentals.");
      let query = rentalsQuery(client)
        .eq("customer_id", customerId)
        .order("created_at", { ascending: false })
        .order("rental_id");
      if (filter !== "All") query = query.in("rental_status", statuses[filter]);
      if (search.trim())
        query = query
          .ilike(
            "matching_lines.matching_item.item_name",
            literalPattern(search.trim().slice(0, 100)),
          )
          .not("matching_lines", "is", null);
      const { data, error } = await query
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)
        .abortSignal(signal ?? new AbortController().signal);
      checkError(error);
      return pageOf((data ?? []).map((r) => mapRental(client, r)));
    },
    async detail(customerId: string, id: string, signal?: AbortSignal) {
      if (!isUuid(customerId))
        throw new Error("Please log in to view rentals.");
      if (!isUuid(id)) return null;
      const { data, error } = await rentalsQuery(client)
        .eq("customer_id", customerId)
        .eq("rental_id", id)
        .abortSignal(signal ?? new AbortController().signal)
        .maybeSingle();
      checkError(error);
      return data ? mapRental(client, data) : null;
    },
    async count(customerId: string, signal?: AbortSignal) {
      if (!isUuid(customerId))
        throw new Error("Please log in to view rentals.");
      const { count, error } = await client
        .from("rentals")
        .select("rental_id", { count: "exact", head: true })
        .eq("customer_id", customerId)
        .abortSignal(signal ?? new AbortController().signal);
      checkError(error);
      return count ?? 0;
    },
  };
}
