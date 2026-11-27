import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ReservationInput } from "../repositories/booking";
import { isUuid } from "../repositories/shared";
export type PendingBooking = { productId: string; input: ReservationInput };
const key = (userId: string) => "fitora.pending-booking." + userId;
export async function loadPendingBooking(
  userId: string,
): Promise<PendingBooking | null> {
  const raw = await AsyncStorage.getItem(key(userId));
  if (!raw) return null;
  const value: unknown = JSON.parse(raw);
  if (
    typeof value !== "object" ||
    !value ||
    !("productId" in value) ||
    typeof value.productId !== "string" ||
    !isUuid(value.productId) ||
    !("input" in value) ||
    typeof value.input !== "object" ||
    !value.input
  )
    throw new Error(
      "Saved reservation could not be read. Check My Rentals before starting another booking.",
    );
  const v = value.input;
  if (
    !("p_request_id" in v) ||
    typeof v.p_request_id !== "string" ||
    !isUuid(v.p_request_id) ||
    !("p_variant_id" in v) ||
    typeof v.p_variant_id !== "string" ||
    !isUuid(v.p_variant_id) ||
    !("p_start_date" in v) ||
    typeof v.p_start_date !== "string" ||
    !("p_return_date" in v) ||
    typeof v.p_return_date !== "string" ||
    !("p_quantity" in v) ||
    typeof v.p_quantity !== "number" ||
    !Number.isInteger(v.p_quantity) ||
    !("p_fulfillment" in v) ||
    (v.p_fulfillment !== "pickup" && v.p_fulfillment !== "delivery") ||
    !("p_delivery_address" in v) ||
    typeof v.p_delivery_address !== "string" ||
    !("p_expected_total" in v) ||
    typeof v.p_expected_total !== "number" ||
    !("p_payment_method" in v) ||
    (v.p_payment_method !== "cash" &&
      v.p_payment_method !== "gcash" &&
      v.p_payment_method !== "maya" &&
      v.p_payment_method !== "qr_ph")
  )
    throw new Error(
      "Saved reservation could not be read. Check My Rentals before starting another booking.",
    );
  return {
    productId: value.productId,
    input: {
      p_request_id: v.p_request_id,
      p_variant_id: v.p_variant_id,
      p_start_date: v.p_start_date,
      p_return_date: v.p_return_date,
      p_quantity: v.p_quantity,
      p_fulfillment: v.p_fulfillment,
      p_delivery_address: v.p_delivery_address,
      p_expected_total: v.p_expected_total,
      p_payment_method: v.p_payment_method,
    },
  };
}
export const savePendingBooking = (userId: string, value: PendingBooking) =>
  AsyncStorage.setItem(key(userId), JSON.stringify(value));
export const clearPendingBooking = (userId: string) =>
  AsyncStorage.removeItem(key(userId));
