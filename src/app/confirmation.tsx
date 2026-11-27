import { Text } from "../components/typography";
import { useCallback } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  Button,
  Heading,
  Icon,
  Note,
  Page,
  Row,
  green,
} from "../components/ui";
import { DataState } from "../components/data-state";
import { money } from "../lib/format";
import { rentalRepository } from "../repositories";
import { paymentLabels } from "../repositories/booking";
import { statusLabel } from "../repositories/shared";
import { useAuth } from "../state/auth";
import { useResource } from "../hooks/use-resource";
export default function Confirmation() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user.id ?? "";
  const result = useResource(
    useCallback(
      (signal: AbortSignal) => rentalRepository().detail(userId, id, signal),
      [userId, id],
    ),
  );
  const r = result.data;
  if (!r)
    return (
      <Page title="Reservation" back>
        <DataState skeleton="detail"
          {...result}
          empty
          emptyText="Reservation not found for this account."
        />
      </Page>
    );
  return (
    <Page>
      <View className="items-center pb-6 pt-10">
        <Icon name="checkmark-circle" color={green} size={90} />
        <Heading>
          {r.rental_status === "confirmed"
            ? "Reservation confirmed!"
            : "Reservation " + statusLabel(r.rental_status)}
        </Heading>
        <Note>
          Your reservation has been saved. Pending bookings await shop approval.
        </Note>
      </View>
      {r.lines.map((line) => (
        <Text
          key={line.rental_item_id}
          className="mb-5 text-xl font-bold text-[#20392e]"
        >
          {line.name} · {line.size} · {line.quantity} unit(s)
        </Text>
      ))}
      <Row label="Reservation reference" value={r.reservation_reference} />
      <Row label="Shop" value={r.shop?.shop_name ?? "Unavailable"} />
      <Row
        label={
          r.fulfillment_method === "delivery"
            ? "Delivery address"
            : "Pick-up location"
        }
        value={r.delivery_address ?? r.shop?.address ?? "Unavailable"}
      />
      <Row label="Pick-up" value={r.rental_start_date} />
      <Row label="Return (exclusive)" value={r.return_date} />
      <Row label="Total payment" value={money(r.total_amount)} />
      {r.payment && (
        <Row
          label="Payment method"
          value={paymentLabels[r.payment.payment_method]}
        />
      )}
      <Row label="Payment status" value={statusLabel(r.payment_status)} />
      <Note>
        {r.payment_status === "unpaid"
          ? "Cash is due at pick-up / delivery. "
          : ""}
        Payments are simulated; no money was collected. Your pickup QR will
        appear in Rental Details when the shop marks the booking ready.
      </Note>
      <View className="mt-8 gap-3">
        <Button
          title="View rental details"
          onPress={() =>
            router.replace({
              pathname: "/rental/[id]",
              params: { id: r.rental_id },
            })
          }
        />
        <Button
          title="View my rentals"
          onPress={() => router.replace("/(tabs)/rentals")}
        />
        <Button
          title="Back to home"
          outline
          onPress={() => router.replace("/(tabs)")}
        />
      </View>
    </Page>
  );
}
