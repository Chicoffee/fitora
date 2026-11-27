import { ConfirmationDialog } from "./confirmation-dialog";
import { useRef, useState } from "react";
import { View } from "react-native";
import { Button, Heading, Note, Row } from "./ui";
import { supportingRepository } from "../repositories";
import type { Rental } from "../repositories/rentals";
import { money } from "../lib/format";
import { statusLabel } from "../repositories/shared";
export function RentalReceipt({
  rental: r,
  expanded = false,
}: {
  rental: Rental;
  expanded?: boolean;
}) {
  const [open, setOpen] = useState(false);
  if (!r.receipt) return null;
  return (
    <View className="my-4 gap-3">
      {!expanded && (
        <Button
          title={open ? "Hide receipt" : "View receipt"}
          outline
          onPress={() => setOpen(!open)}
        />
      )}
      {(open || expanded) && (
        <View className="rounded-xl border border-[#e3ebe5] p-4">
          <Heading>Rental statement</Heading>
          <Row label="Receipt reference" value={r.receipt.receipt_reference} />
          <Row label="Booking" value={r.reservation_reference} />
          <Row label="Shop" value={r.shop?.shop_name ?? "Unavailable"} />
          <Row
            label="Issued"
            value={new Date(r.receipt.issued_at).toLocaleString("en-PH", {
              timeZone: "Asia/Manila",
            })}
          />
          {r.lines.map((l) => (
            <Row
              key={l.rental_item_id}
              label={`${l.name} · ${l.quantity} × ${l.rental_days} days`}
              value={money(l.subtotal)}
            />
          ))}
          <Row
            label="Service / delivery fees"
            value={money(r.service_fee + r.delivery_fee)}
          />
          <Row label="Refundable deposit" value={money(r.deposit_amount)} />
          <Row label="Recorded penalties" value={money(r.penalty_amount)} />
          <Row label={r.payment_status === "voided" || r.payment_status === "refunded" ? "Original reservation total" : "Current total charges"} value={money(r.total_amount)} />
          {r.payment_status === "voided" && (
            <Note>No payment was collected. Nothing is due or refundable for this booking.</Note>
          )}
          {r.payment && (
            <>
              <Row
                label="Original payment amount"
                value={money(r.payment.amount)}
              />
              <Row
                label="Payment reference"
                value={r.payment.reference_number}
              />
              <Row
                label="Payment status"
                value={statusLabel(r.payment.payment_status)}
              />
            </>
          )}
          <Note>
            Demo statement from authoritative rental/payment records, not a tax
            invoice or proof of real payment. Recorded return fees and deposit
            settlement are not automatically collected or refunded.
          </Note>
        </View>
      )}
    </View>
  );
}
export function CancelRental({ rental: r, refresh, onClose }: {
  rental: Rental;
  refresh: () => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  if (!["pending", "confirmed"].includes(r.rental_status)) return null;
  function close() {
    if (!inFlight.current) onClose();
  }
  async function cancel() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await supportingRepository().cancel(r.rental_id);
      onClose();
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to cancel. Please try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <ConfirmationDialog title="Confirm Cancellation?" busy={busy} error={error}
      onConfirm={() => { void cancel(); }} onClose={close} />
  );
}
