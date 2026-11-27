import { Text } from "./typography";
import { RentalDetailSheet } from "./rental-detail-sheet";
import { useState } from "react";
import { View } from "react-native";
import { Button, Field, Heading, Note } from "./ui";
import type { OwnerBooking } from "../repositories/owner";
import type { OwnerTransition } from "../repositories/lifecycle";
import { lifecycleRepository } from "../repositories";
export function OwnerRentalActions({
  rental: r,
  refresh,
}: {
  rental: OwnerBooking;
  refresh: () => void;
}) {
  const [next, setNext] = useState<OwnerTransition | null>(null);
  const [returnOpen, setReturnOpen] = useState(false);
  const [review, setReview] = useState(false);
  const [condition, setCondition] = useState("");
  const [rate, setRate] = useState("0");
  const [damage, setDamage] = useState("0");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (next) await lifecycleRepository().transition(r.rental_id, next);
      else if (review)
        await lifecycleRepository().recordReturn({
          p_rental_id: r.rental_id,
          p_condition_after: condition.trim(),
          p_late_daily_rate: Number(rate),
          p_damage_fee: Number(damage),
          p_notes: notes.trim(),
        });
      setNext(null);
      setReturnOpen(false);
      setReview(false);
      refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Unable to update rental. Refresh to check its status before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  function reviewReturn() {
    if (
      !condition.trim() ||
      !/^\d+(\.\d{1,2})?$/.test(rate) ||
      !/^\d+(\.\d{1,2})?$/.test(damage) ||
      Number(rate) > 1000000 ||
      Number(damage) > 1000000
    ) {
      setError(
        "Enter the condition and nonnegative fees with at most two decimal places.",
      );
      return;
    }
    setError("");
    setReview(true);
  }
  const labels: Record<OwnerTransition, string> = {
    confirmed: "Confirm booking",
    rejected: "Reject booking",
    ready_for_pickup: "Mark ready for pickup",
    completed: "Complete rental",
  };
  return (
    <View style={["pending", "confirmed"].includes(r.rental_status) ? undefined : { marginVertical: 16, gap: 12 }}>
      <RentalDetailSheet
        title={next ? `${labels[next]}?` : "Confirm booking action"}
        visible={!!next}
        onClose={() => {
          if (!busy) {
            setNext(null);
            setError("");
          }
        }}
      >
        {!!error && (
          <Text accessibilityRole="alert" className="text-red-700">
            {error}
          </Text>
        )}
        {next && (
          <View style={{ gap: 12 }}>
            {next === "completed" && (
              <Note>This closes the rental record; it does not settle payments or deposits.</Note>
            )}
            <Button
              title={busy ? "Saving…" : "Apply decision"}
              disabled={busy}
              onPress={() => {
                void save();
              }}
            />
            <Button
              title="Keep booking unchanged"
              outline
              disabled={busy}
              onPress={() => setNext(null)}
            />
          </View>
        )}
      </RentalDetailSheet>
      <>
        {r.rental_status === "pending" && (
          <>
            <Button
              title="Confirm"
              onPress={() => setNext("confirmed")}
            />
          </>
        )}
        {r.rental_status === "confirmed" && (
          <Button
            title="Ready for pickup"
            onPress={() => setNext("ready_for_pickup")}
          />
        )}
        {r.rental_status === "returned" && (
          <Button
            title="Complete rental"
            onPress={() => setNext("completed")}
          />
        )}
        {r.rental_status === "rented" && !returnOpen && (
          <Button title="Verify return" onPress={() => setReturnOpen(true)} />
        )}
      </>
      <RentalDetailSheet
        title="Return inspection"
        visible={returnOpen}
        onClose={() => {
          if (!busy) {
            setReturnOpen(false);
            setReview(false);
            setError("");
          }
        }}
      >
        <View style={{ gap: 12 }}>
          {!!error && (
            <Text accessibilityRole="alert" className="text-red-700">
              {error}
            </Text>
          )}

          <Heading>Return inspection</Heading>
          <Note>
            Inspect all garments before confirming. Late days are calculated
            using the actual return date in Manila. Enter the agreed daily late
            rate for this whole rental; leave zero if no fee applies.
          </Note>
          <Note>
            Condition at pickup: {r.pickup_condition || "Not recorded"}
          </Note>
          <Field
            label="Condition on return"
            value={condition}
            onChangeText={setCondition}
            editable={!review && !busy}
            maxLength={2000}
            multiline
          />
          <Field
            label="Late fee per day (PHP)"
            value={rate}
            onChangeText={setRate}
            editable={!review && !busy}
            keyboardType="decimal-pad"
          />
          <Field
            label="Damage fee (PHP)"
            value={damage}
            onChangeText={setDamage}
            editable={!review && !busy}
            keyboardType="decimal-pad"
          />
          <Field
            label="Return notes"
            value={notes}
            onChangeText={setNotes}
            editable={!review && !busy}
            multiline
            maxLength={2000}
          />
          {review ? (
            <View style={{ gap: 12 }}>
              <Note>
                Confirm that the garments have been received and inspected. The
                server will record the time, calculate late days × daily rate,
                and add the damage fee.
              </Note>
              <Button
                title={busy ? "Saving…" : "Confirm return"}
                disabled={busy}
                onPress={() => {
                  void save();
                }}
              />
              <Button
                title="Edit inspection"
                outline
                disabled={busy}
                onPress={() => setReview(false)}
              />
            </View>
          ) : (
            <Button title="Review return" onPress={reviewReturn} />
          )}
          <Button
            title="Cancel inspection"
            outline
            disabled={busy}
            onPress={() => {
              setReturnOpen(false);
              setReview(false);
            }}
          />
        </View>
      </RentalDetailSheet>
    </View>
  );
}
