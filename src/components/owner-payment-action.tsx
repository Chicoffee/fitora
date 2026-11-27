import { ConfirmationDialog } from "./confirmation-dialog";
import { useRef, useState } from "react";
import { View } from "react-native";
import { Text } from "./typography";
import { Button, Note, Row } from "./ui";
import { RentalDetailSheet } from "./rental-detail-sheet";
import type { OwnerBooking } from "../repositories/owner";
import { lifecycleRepository } from "../repositories";
import {
  paymentResolutionAction,
  type PaymentResolutionAction,
} from "../lib/payment-resolution";
import { money } from "../lib/format";
import { BookingActionLink } from "./booking-secondary-actions";

export function OwnerPaymentAction({
  rental,
  refresh,
  outline = false,
}: {
  rental: OwnerBooking;
  refresh: () => void;
  outline?: boolean;
}) {
  const availableAction = paymentResolutionAction(rental);
  // Capture the action being confirmed; a realtime refresh must not change it.
  const [action, setAction] = useState<PaymentResolutionAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const closed = ["cancelled", "rejected", "expired"].includes(rental.rental_status);
  const voidLabel = closed ? "Mark no payment due" : "Cancel booking";
  async function save() {
    if (!action || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await lifecycleRepository().resolvePayment(rental.rental_id, action);
      setAction(null);
      refresh();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to update payment. Try again.",
      );
      refresh();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      {availableAction && (
        <BookingActionLink
          outline={outline}
          title={availableAction === "refund" ? "Mark refunded" : voidLabel}
          destructive={availableAction === "void" && !closed}
          disabled={busy}
          onPress={() => {
            setError("");
            setAction(availableAction);
          }}
        />
      )}
      {action === "void" && !closed && (
        <ConfirmationDialog title="Confirm Cancellation?" busy={busy} error={error}
          onConfirm={() => { if (availableAction === action) void save(); }}
          onClose={() => { if (!inFlight.current) setAction(null); }} />
      )}
      <RentalDetailSheet
        title={action === "refund" ? "Confirm refund" : "Confirm no payment due"}
        visible={action !== null && !(action === "void" && !closed)}
        onClose={() => {
          if (!inFlight.current) setAction(null);
        }}
      >
        <View style={{ gap: 12 }}>
          <Row label="Booking" value={rental.reservation_reference} />
          {action === "refund" ? (
            <>
              <Row
                label="Refund amount"
                value={money(rental.payment?.amount ?? 0)}
              />
              <Note>
                Mark the payment for this cancelled booking as refunded.
                Payments are simulated; no real money will be sent.
              </Note>
            </>
          ) : (
            <Note>
              {closed
                ? "Close this unpaid booking's payment record."
                : "Cancel this booking and release the reserved items. Its pickup code will stop working."}{" "}
              No payment was collected, so there is nothing to refund.
            </Note>
          )}
          {!!error && (
            <Text accessibilityRole="alert" className="text-red-700">
              {error}
            </Text>
          )}
          <Button
            title={busy ? "Saving…" : action === "refund" ? "Confirm refund" : "Confirm no payment due"}
            disabled={busy || availableAction !== action}
            onPress={() => { void save(); }}
          />
          <Button
            title="Keep booking unchanged"
            outline
            disabled={busy}
            onPress={() => setAction(null)}
          />
        </View>
      </RentalDetailSheet>
    </>
  );
}
