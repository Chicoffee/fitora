import type { Database } from "../types/database";
import { type Client, checkError } from "./shared";
import { normalizePickupInput } from "../lib/pickup-code";
import type { PaymentResolutionAction } from "../lib/payment-resolution";
export type ReturnInput =
  Database["public"]["Functions"]["owner_record_return"]["Args"];
export type OwnerTransition =
  "confirmed" | "rejected" | "ready_for_pickup" | "completed";
export function pickupToken(value: string) {
  return normalizePickupInput(value);
}
export function createLifecycleRepository(client: Client) {
  return {
    async resolvePayment(rentalId: string, action: PaymentResolutionAction) {
      const { error } = await client.rpc("owner_resolve_payment", {
        p_rental_id: rentalId,
        p_action: action,
      });
      checkError(error);
    },
    async transition(rentalId: string, next: OwnerTransition) {
      const { error } = await client.rpc("owner_rental_transition", {
        p_rental_id: rentalId,
        p_next: next,
      });
      checkError(error);
    },
    async qr(rentalId: string) {
      const { data, error } = await client
        .rpc("customer_pickup_qr", { p_rental_id: rentalId })
        .single();
      checkError(error);
      if (!data) throw new Error("QR unavailable. Please try again.");
      return data;
    },
    async verify(shopId: string, rentalId: string, value: string) {
      const { data, error } = await client.rpc("verify_pickup_qr", {
        p_shop_id: shopId,
        p_rental_id: rentalId,
        p_token: pickupToken(value),
      });
      checkError(error);
      if (data !== rentalId) throw new Error("QR does not match this booking.");
      return data;
    },
    async pickup(shopId: string, rentalId: string, value: string) {
      const { error } = await client.rpc("confirm_pickup_qr", {
        p_shop_id: shopId,
        p_rental_id: rentalId,
        p_token: pickupToken(value),
      });
      checkError(error);
    },
    async recordReturn(input: ReturnInput) {
      const { data, error } = await client.rpc("owner_record_return", input);
      checkError(error);
      return data;
    },
  };
}
