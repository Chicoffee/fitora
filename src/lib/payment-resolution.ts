import type { Rental } from "../repositories/rentals";

export type PaymentResolutionAction = "refund" | "void";
export function paymentResolutionAction(
  rental: Pick<Rental, "rental_status" | "payment_status" | "picked_up_at" | "return_record" | "payment">,
): PaymentResolutionAction | null {
  if (rental.picked_up_at || rental.return_record) return null;
  const closed = ["cancelled", "rejected", "expired"].includes(rental.rental_status);
  const uncollected = ["pending", "confirmed", "ready_for_pickup"].includes(rental.rental_status);
  const payment = rental.payment;
  if (payment && (!payment.is_simulated || payment.payment_status !== rental.payment_status)) return null;
  if (closed && rental.payment_status === "paid" && payment?.paid_at) return "refund";
  if ((closed || uncollected) && ["unpaid", "failed"].includes(rental.payment_status) && !payment?.paid_at)
    return "void";
  return null;
}
