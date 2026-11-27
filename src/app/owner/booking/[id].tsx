import { Text } from "../../../components/typography";
import { useCallback, useState, type PropsWithChildren } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { RentalReceipt } from "../../../components/rental-support";
import { RentalDetailSheet } from "../../../components/rental-detail-sheet";
import { OwnerRentalActions } from "../../../components/owner-rental-actions";
import { OwnerPaymentAction } from "../../../components/owner-payment-action";
import { BookingActionLink } from "../../../components/booking-secondary-actions";
import { RentalEvents, eventTime } from "../../../components/rental-events";
import { useRentalUpdates } from "../../../hooks/use-rental-updates";
import { OwnerPage } from "../../../components/owner-ui";
import { Button, Icon, Note, Row } from "../../../components/ui";
import { CatalogImage } from "../../../components/catalog-image";
import { DataState } from "../../../components/data-state";
import { useOwner } from "../../../state/owner";
import { useResource } from "../../../hooks/use-resource";
import { ownerRepository } from "../../../repositories";
import { money } from "../../../lib/format";
import { statusLabel } from "../../../repositories/shared";
import { paymentResolutionAction } from "../../../lib/payment-resolution";
import { paymentLabels } from "../../../repositories/booking";

function Card({
  title,
  children,
  onPress,
}: PropsWithChildren<{ title: string; onPress?: () => void }>) {
  const content = (
    <View
      style={{
        gap: 8,
        padding: 14,
        borderWidth: 1,
        borderColor: "#e6ece8",
        borderRadius: 14,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Text
          style={{
            flex: 1,
            marginRight: 8,
            fontSize: 14,
            fontWeight: "700",
            color: "#20392e",
          }}
        >
          {title}
        </Text>
        {onPress && <Icon name="chevron-forward" size={18} />}
      </View>
      {children}
    </View>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`View ${title.toLowerCase()}`}
      onPress={onPress}
    >
      {content}
    </Pressable>
  ) : (
    content
  );
}
const dateLabel = (date: string) =>
  new Date(date + "T12:00:00").toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
type Sheet = "items" | "rental" | "customer" | "payment" | "receipt" | null;
export default function BookingDetails() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const { shop } = useOwner();
  const shopId = shop.shop_id;
  const result = useResource(
    useCallback(
      (signal: AbortSignal) => ownerRepository().booking(shopId, id, signal),
      [shopId, id],
    ),
    { retainOnRefresh: true },
  );
  useRentalUpdates("rental_id", id, result.retry);
  const [sheet, setSheet] = useState<Sheet>(null);
  const r = result.data;
  const first = r?.lines[0];
  const customerName = r?.customer
    ? [r.customer.first_name, r.customer.last_name].join(" ")
    : "Unavailable";
  const titles = {
    items: "Booked items",
    rental: "Rental information",
    customer: "Customer information",
    payment: "Payment details",
    receipt: "Rental statement",
  };
  return (
    <OwnerPage
      title="Booking details"
      back
      onRefresh={() => { if (!result.loading) result.retry(); }}
      refreshing={result.loading && !!r}
      floatingAction={r ? (
        <View style={{
          width: "100%", flexDirection: "row", gap: 10,
        }}>
          {shop.shop_status !== "suspended" && paymentResolutionAction(r) && (
            <View style={{ flex: 1 }}>
              <OwnerPaymentAction rental={r} refresh={result.retry} outline />
            </View>
          )}
          <View style={{ flex: 1 }}>
            {["pending", "confirmed"].includes(r.rental_status) && shop.shop_status !== "suspended" ? (
              <OwnerRentalActions key={r.rental_id + r.rental_status} rental={r} refresh={result.retry} />
            ) : (
            <Button
              title="Scan QR"
              accessibilityLabel="Scan pickup QR"
              disabled={result.loading || r.rental_status !== "ready_for_pickup" || shop.shop_status === "suspended"}
              onPress={() => router.push({
                pathname: "/owner/scan/[id]", params: { id: r.rental_id },
              })}
            />
            )}
          </View>
        </View>
      ) : undefined}
    >
      <DataState
        skeleton="detail"
        {...result}
        loading={result.loading && !r}
        empty={!r}
        emptyText="Booking not found for this shop."
      />
      {r && (
        <>
          <View style={{ gap: 12 }}>
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "space-between",
                gap: 8,
              }}
            >
              <Text style={{ color: "#708178", fontSize: 13 }}>
                {r.reservation_reference}
              </Text>
              <Text
                style={{
                  backgroundColor: "#e9f7f0",
                  color: "#087f62",
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: "600",
                }}
              >
                {statusLabel(r.rental_status)}
              </Text>
            </View>
            <Card title="Booked items" onPress={() => setSheet("items")}>
              {first && (
                <View style={{ flexDirection: "row", gap: 12 }}>
                  <CatalogImage
                    uri={first.imageUrl}
                    label={first.name}
                    style={{ width: 64, height: 78, borderRadius: 8 }}
                  />
                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <Text
                      numberOfLines={2}
                      style={{
                        color: "#20392e",
                        fontWeight: "600",
                        fontSize: 15,
                      }}
                    >
                      {first.name}
                    </Text>
                    <Text
                      numberOfLines={2}
                      style={{ color: "#708178", fontSize: 13 }}
                    >
                      {first.size} · {first.color}
                    </Text>
                    <Text style={{ color: "#708178", fontSize: 13 }}>
                      Qty {first.quantity}
                    </Text>
                    <Text style={{ color: "#20392e", fontSize: 13 }}>
                      {money(first.agreed_rental_price)} / day
                    </Text>
                    {r.lines.length > 1 && (
                      <Text style={{ color: "#087f62", fontSize: 12 }}>
                        +{r.lines.length - 1} more item(s)
                      </Text>
                    )}
                  </View>
                </View>
              )}
            </Card>
            <Card title="Rental information" onPress={() => setSheet("rental")}>
              <Text style={{ color: "#20392e", fontSize: 14 }}>
                {dateLabel(r.rental_start_date)} → {dateLabel(r.return_date)}
              </Text>
              <Text style={{ color: "#708178", fontSize: 13 }}>
                {statusLabel(r.fulfillment_method)} · Return by{" "}
                {dateLabel(r.return_date)}
              </Text>
            </Card>
            <Card
              title="Customer information"
              onPress={() => setSheet("customer")}
            >
              <Text style={{ color: "#20392e", fontSize: 14 }}>
                {customerName}
              </Text>
            </Card>
            <Card title="Payment details" onPress={() => setSheet("payment")}>
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  gap: 10,
                  flexWrap: "wrap",
                }}
              >
                <Text style={{ color: "#708178", fontSize: 13 }}>
                  {statusLabel(r.payment_status)}
                </Text>
                <Text
                  style={{ color: "#20392e", fontSize: 17, fontWeight: "700" }}
                >
                  {money(r.total_amount)}
                </Text>
              </View>
            </Card>
          </View>
          {shop.shop_status !== "suspended" && !["pending", "confirmed"].includes(r.rental_status) && (
            <OwnerRentalActions
              key={r.rental_id + r.rental_status}
              rental={r}
              refresh={result.retry}
            />
          )}
          <RentalDetailSheet
            title={sheet ? titles[sheet] : "Booking details"}
            visible={sheet !== null}
            onClose={() => setSheet(sheet === "receipt" ? "payment" : null)}
          >
            {sheet === "items" &&
              r.lines.map((l) => (
                <View key={l.rental_item_id} className="my-3 flex-row gap-3">
                  <CatalogImage
                    uri={l.imageUrl}
                    label={l.name}
                    style={{ width: 72, height: 90, borderRadius: 10 }}
                  />
                  <View className="flex-1" style={{ minWidth: 0 }}>
                    <Text className="font-semibold text-[#20392e]">
                      {l.name}
                    </Text>
                    <Note>
                      {l.size} · {l.color}
                      {"\n"}
                      {l.quantity} × {money(l.agreed_rental_price)} / day
                    </Note>
                    <Text>
                      {l.rental_days} days · {money(l.subtotal)}
                    </Text>
                  </View>
                </View>
              ))}
            {sheet === "rental" && (
              <>
                <Row label="Booking ID" value={r.reservation_reference} />
                <Row label="Booked" value={eventTime(r.created_at)} />
                <Row
                  label="Pick-up date"
                  value={dateLabel(r.rental_start_date)}
                />
                <Row label="Return date" value={dateLabel(r.return_date)} />
                <Note>
                  The return date is exclusive when calculating rental days.
                </Note>
                <Row
                  label="Shop hours"
                  value={
                    shop.opening_time.slice(0, 5) +
                    " – " +
                    shop.closing_time.slice(0, 5)
                  }
                />
                <Row
                  label="Fulfillment"
                  value={statusLabel(r.fulfillment_method)}
                />
                <Row
                  label="Saved address"
                  value={r.customer?.saved_address || "Not provided"}
                />
                {!!r.delivery_address && (
                  <Row label="Delivery address" value={r.delivery_address} />
                )}
                <RentalEvents rental={r} />
              </>
            )}
            {sheet === "customer" && (
              <>
                <Row label="Name" value={customerName} />
                <Row
                  label="Phone"
                  value={r.customer?.phone_number || "Not provided"}
                />
                {!!r.delivery_address && (
                  <Row label="Delivery address" value={r.delivery_address} />
                )}
                <BookingActionLink
                  title="Messages"
                  icon="chatbubble-outline"
                  onPress={() => {
                    setSheet(null);
                    router.push("/owner/messages");
                  }}
                />
              </>
            )}
            {sheet === "payment" && (
              <>
                <Row label="Rental fee" value={money(r.subtotal)} />
                <Row label="Service fee" value={money(r.service_fee)} />
                <Row label="Delivery fee" value={money(r.delivery_fee)} />
                <Row label="Security deposit" value={money(r.deposit_amount)} />
                <Row label="Penalty" value={money(r.penalty_amount)} />
                <Row
                  label={r.payment_status === "voided" || r.payment_status === "refunded" ? "Original reservation total" : "Total payment"}
                  value={money(r.total_amount)}
                />
                <Row
                  label="Payment status"
                  value={statusLabel(r.payment_status)}
                />
                {r.payment_closed_at && (
                  <Row label="Payment closed" value={eventTime(r.payment_closed_at)} />
                )}
                {r.payment_status === "voided" && (
                  <Note>No payment was collected. Nothing is due or refundable for this booking.</Note>
                )}
                {r.payment && (
                  <>
                    <Row
                      label="Payment method"
                      value={paymentLabels[r.payment.payment_method]}
                    />
                    <Row
                      label="Payment reference"
                      value={r.payment.reference_number}
                    />
                  </>
                )}
                <Note>Payments are simulated. No real money is collected.</Note>
                {r.receipt && (
                  <BookingActionLink
                    title="View full statement"
                    icon="receipt-outline"
                    onPress={() => setSheet("receipt")}
                  />
                )}
              </>
            )}
            {sheet === "receipt" && <RentalReceipt rental={r} expanded />}
          </RentalDetailSheet>
        </>
      )}
    </OwnerPage>
  );
}
