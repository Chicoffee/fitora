import { type Client, type Row, checkError, PAGE_SIZE, pageOf } from "./shared";
export type InboxNotification = Row<"notifications">;
export type ReviewDraft = Pick<
  Row<"reviews">,
  "rental_id" | "item_id" | "rating" | "comment"
>;
export function createSupportingRepository(client: Client) {
  return {
    async favorites(userId: string) {
      const ids: string[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await client
          .from("favorites")
          .select("item_id")
          .eq("customer_id", userId)
          .order("item_id")
          .range(offset, offset + 999);
        checkError(error);
        ids.push(...(data ?? []).map((x) => x.item_id));
        if ((data?.length ?? 0) < 1000) return ids;
      }
    },
    async setFavorite(userId: string, itemId: string, saved: boolean) {
      const { error } = saved
        ? await client.from("favorites").insert({ item_id: itemId })
        : await client
            .from("favorites")
            .delete()
            .eq("customer_id", userId)
            .eq("item_id", itemId);
      if (saved && error?.code === "23505") return;
      checkError(error);
    },
    async reviews(
      scope: { customerId?: string; shopId?: string; rentalId?: string },
      page = 0,
      signal?: AbortSignal,
    ) {
      let query = client
        .from("reviews")
        .select("*,item:items!inner(item_name,shop_id)");
      if (scope.customerId) query = query.eq("customer_id", scope.customerId);
      if (scope.shopId) query = query.eq("item.shop_id", scope.shopId);
      if (scope.rentalId) query = query.eq("rental_id", scope.rentalId);
      const { data, error } = await query
        .order("created_at", { ascending: false })
        .order("review_id")
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)
        .abortSignal(signal ?? new AbortController().signal);
      checkError(error);
      return pageOf(data ?? []);
    },
    async publicReviews(itemId: string, page = 0, signal?: AbortSignal) {
      const { data, error } = await client
        .rpc("item_review_feed", {
          p_item_id: itemId,
          p_offset: page * PAGE_SIZE,
        })
        .abortSignal(signal ?? new AbortController().signal);
      checkError(error);
      return pageOf(data ?? []);
    },
    async review(input: ReviewDraft) {
      const { error } = await client.from("reviews").insert({
        rental_id: input.rental_id,
        item_id: input.item_id,
        rating: input.rating,
        comment: input.comment.trim(),
      });
      if (error?.code === "23505")
        throw new Error("You already reviewed this item for this rental.");
      checkError(error);
    },
    async notifications(userId: string, page = 0, signal?: AbortSignal) {
      const { data, error } = await client
        .from("notifications")
        .select("*,rental:rentals(shop_id,customer_id,reservation_reference)")
        .eq("recipient_id", userId)
        .order("created_at", { ascending: false })
        .order("notification_id")
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)
        .abortSignal(signal ?? new AbortController().signal);
      checkError(error);
      return pageOf(data ?? []);
    },
    async unreadCount(userId: string) {
      const { count, error } = await client
        .from("notifications")
        .select("notification_id", { count: "exact", head: true })
        .eq("recipient_id", userId)
        .is("read_at", null);
      checkError(error);
      return count ?? 0;
    },
    async notificationRental(rentalId: string) {
      const { data, error } = await client
        .from("rentals")
        .select("customer_id")
        .eq("rental_id", rentalId)
        .maybeSingle();
      checkError(error);
      return data;
    },
    async markRead(userId: string, id: string) {
      const { error } = await client
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("recipient_id", userId)
        .eq("notification_id", id);
      checkError(error);
    },
    async cancel(rentalId: string) {
      const { error } = await client.rpc("customer_cancel_rental", {
        p_rental_id: rentalId,
      });
      checkError(error);
    },
    async analytics(shopId: string, signal?: AbortSignal) {
      const { data, error } = await client
        .rpc("owner_analytics", { p_shop_id: shopId })
        .abortSignal(signal ?? new AbortController().signal)
        .single();
      checkError(error);
      if (!data) throw new Error("Report unavailable.");
      const popular = Array.isArray(data.popular_items)
        ? data.popular_items.flatMap((value) => {
            if (
              !value ||
              typeof value !== "object" ||
              Array.isArray(value) ||
              typeof value.item_id !== "string" ||
              typeof value.item_name !== "string" ||
              typeof value.units_rented !== "number" ||
              typeof value.rentals !== "number"
            )
              return [];
            return [
              {
                item_id: value.item_id,
                item_name: value.item_name,
                units_rented: value.units_rented,
                rentals: value.rentals,
              },
            ];
          })
        : [];
      return { ...data, popular_items: popular };
    },
    async reminderRentals(userId: string, role: string) {
      let query = client
        .from("rentals")
        .select("rental_id,return_date,customer_id,shop:shops!inner(owner_id)")
        .eq("rental_status", "rented")
        .order("return_date")
        .limit(30);
      query =
        role === "customer"
          ? query.eq("customer_id", userId)
          : query.eq("shop.owner_id", userId);
      const { data, error } = await query;
      checkError(error);
      return data ?? [];
    },
  };
}
