import type { Database } from "../types/database";
import { type Client, isUuid } from "./shared";
export type QuoteInput =
  Database["public"]["Functions"]["rental_quote"]["Args"];
export type ReservationInput =
  Database["public"]["Functions"]["reserve_rental"]["Args"];
export type Quote =
  Database["public"]["Functions"]["rental_quote"]["Returns"][number];
export type PaymentMethod = Database["public"]["Enums"]["payment_method"];
export const paymentLabels: Record<PaymentMethod, string> = {
  cash: "Over the counter",
  gcash: "GCash",
  maya: "Maya",
  qr_ph: "QR PH",
};
const messages: Record<string, string> = {
  CUSTOMER_REQUIRED: "Please sign in with an active customer account.",
  INVALID_DATES:
    "Choose tomorrow or later for pickup, within one year, and return 1–90 days after pickup (Philippine time).",
  INVALID_QUANTITY: "Choose a whole quantity between 1 and 100.",
  INVALID_VARIANT:
    "This size or color is no longer available. Choose another variant.",
  ITEM_UNAVAILABLE: "This outfit or shop is currently unavailable.",
  INSUFFICIENT_QUANTITY: "The shop does not have enough units of this size.",
  DATES_CONFLICT:
    "Not enough units are available for the rental and cleaning period. Try different dates or a smaller quantity.",
  INVALID_ADDRESS: "Enter a delivery address between 5 and 500 characters.",
  PRICE_CHANGED:
    "The price has changed. Check availability again to review the new total.",
  REQUEST_MISMATCH:
    "This reservation retry does not match the original request.",
  AMOUNT_TOO_LARGE:
    "This reservation exceeds the supported total. Reduce the quantity or period.",
};
export class BookingError extends Error {
  constructor(
    message: string,
    public readonly definitive: boolean,
  ) {
    super(message);
  }
}
function handleError(error: { message: string; code?: string } | null) {
  if (!error) return;
  const definitive =
    !!error.code &&
    ["22023", "22007", "22008", "22P02", "42501"].includes(error.code);
  throw new BookingError(
    messages[error.message] ??
      (definitive
        ? "Please check your reservation details and sign-in status."
        : "We could not confirm the result. Retry this reservation to safely check it; do not start another booking."),
    definitive,
  );
}
export function validCalendarDate(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
export function createBookingRepository(client: Client) {
  return {
    async calendar(
      variantId: string,
      from: string,
      to: string,
      signal: AbortSignal,
    ) {
      const { data, error } = await client
        .rpc("rental_calendar", {
          p_variant_id: variantId,
          p_from: from,
          p_to: to,
        })
        .abortSignal(signal);
      handleError(error);
      return data ?? [];
    },
    async quote(input: QuoteInput): Promise<Quote> {
      if (!isUuid(input.p_variant_id))
        throw new BookingError(messages.INVALID_VARIANT, true);
      if (
        !validCalendarDate(input.p_start_date) ||
        !validCalendarDate(input.p_return_date)
      )
        throw new BookingError(messages.INVALID_DATES, true);
      if (!Number.isInteger(input.p_quantity))
        throw new BookingError(messages.INVALID_QUANTITY, true);
      const { data, error } = await client.rpc("rental_quote", input);
      handleError(error);
      if (!data?.[0]) throw new Error("No quote returned. Please try again.");
      return data[0];
    },
    async reserve(input: ReservationInput) {
      const { data, error } = await client.rpc("reserve_rental", input);
      handleError(error);
      if (!data)
        throw new BookingError(
          "No confirmation received. Retry the same reservation.",
          false,
        );
      return data;
    },
  };
}
