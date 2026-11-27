import { Text } from "../../components/typography";
import { useCallback, useState, type PropsWithChildren } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import * as Linking from "expo-linking";
import { RentalReviews } from "../../components/reviews";
import { RentalReceipt, CancelRental } from "../../components/rental-support";
import { CustomerPickupQr } from "../../components/customer-pickup-qr";
import { RentalEvents } from "../../components/rental-events";
import { RentalDetailSheet } from "../../components/rental-detail-sheet";
import { useRentalUpdates } from "../../hooks/use-rental-updates";
import { Button, Icon, Note, Page, Row } from "../../components/ui";
import { CatalogImage } from "../../components/catalog-image";
import { DataState } from "../../components/data-state";
import { money } from "../../lib/format";
import { useAuth } from "../../state/auth";
import { rentalRepository } from "../../repositories";
import { statusLabel } from "../../repositories/shared";
import { paymentLabels } from "../../repositories/booking";
import { useResource } from "../../hooks/use-resource";
function Card({ title, children }: PropsWithChildren<{ title?: string }>) {
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: "#e6ece8",
        borderRadius: 14,
        padding: 12,
        gap: 6,
      }}
    >
      {title && (
        <Text style={{ fontSize: 13, fontWeight: "700", color: "#20392e" }}>
          {title}
        </Text>
      )}
      {children}
    </View>
  );
}
function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View
      style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}
    >
      <Text style={{ fontSize: 12, color: "#708178", flex: 1 }}>{label}</Text>
      <Text
        style={{
          fontSize: 12,
          color: "#20392e",
          textAlign: "right",
          maxWidth: "65%",
        }}
      >
        {value}
      </Text>
    </View>
  );
}
const calendarDate = (date: string) =>
  new Date(date + "T12:00:00").toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
export default function RentalDetail() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user.id ?? "";
  const result = useResource(
    useCallback(
      (signal: AbortSignal) => rentalRepository().detail(userId, id, signal),
      [userId, id],
    ),
  );
  useRentalUpdates("rental_id", id, result.retry);
  const [sheet, setSheet] = useState<"qr" | "details" | "cancel" | "receipt" | null>(null);
  const r = result.data;
  const [callError, setCallError] = useState("");
  const shopPhone = r?.shop?.phone_number?.trim().replace(/[\s().-]/g, "") ?? "";
  const canCallShop = /^\+?[0-9]{7,15}$/.test(shopPhone);
  async function callShop() {
    if (!canCallShop) return;
    setCallError("");
    try {
      await Linking.openURL(`tel:${shopPhone}`);
    } catch {
      setCallError(`Unable to open the dialer. You can call ${r?.shop?.phone_number} manually.`);
    }
  }
  if (!r)
    return (
      <Page title="Rental details" back>
        <DataState
          skeleton="detail"
          {...result}
          empty
          emptyText="Rental not found or unavailable to this account."
        />
      </Page>
    );
  const ready = r.rental_status === "ready_for_pickup";
  const upcoming = [
    "pending",
    "confirmed",
    "ready_for_pickup",
    "rented",
  ].includes(r.rental_status);
  return (
    <SafeAreaView
      edges={["top", "bottom", "left", "right"]}
      style={{ flex: 1, backgroundColor: "white" }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 12,
          paddingVertical: 4,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() =>
            router.canGoBack()
              ? router.back()
              : router.replace("/(tabs)/rentals")
          }
          style={{ padding: 12 }}
        >
          <Icon name="arrow-back" />
        </Pressable>
        <Text
          accessibilityRole="header"
          style={{
            flex: 1,
            textAlign: "center",
            fontSize: 18,
            fontWeight: "700",
            color: "#20392e",
          }}
        >
          Rental details
        </Text>
        <View style={{ width: 46 }} />
      </View>
      <ScrollView
        testID="rental-details-content"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: 12,
          gap: 10,
        }}
      >
        <Card>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`Visit ${r.shop?.shop_name ?? "rental shop"}`}
              disabled={!r.shop}
              onPress={() =>
                router.push({ pathname: "/shop", params: { id: r.shop_id } })
              }
              style={{ flex: 1 }}
              hitSlop={8}
            >
              <Text
                style={{
                  fontSize: 11,
                  color: "#708178",
                }}
              >
                {r.shop?.shop_name ?? "Rental shop"}
              </Text>
            </Pressable>
            <Text style={{ fontSize: 11, color: "#16846b", fontWeight: "600" }}>
              {statusLabel(r.rental_status)}
            </Text>
          </View>
          {r.lines.map((line) => (
            <Pressable
              key={line.rental_item_id}
              accessibilityRole="link"
              accessibilityLabel={`View item: ${line.name}`}
              disabled={!line.item}
              onPress={() =>
                router.push({
                  pathname: "/product/[id]",
                  params: { id: line.item_id },
                })
              }
              style={{ borderRadius: 8 }}
            >
              <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}
            >
              <CatalogImage
                uri={line.imageUrl}
                label={line.name}
                style={{ width: 72, height: 88, borderRadius: 8 }}
              />
              <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                <Text
                  style={{ fontWeight: "700", color: "#20392e", fontSize: 14 }}
                >
                  {line.name}
                </Text>
                <Text style={{ fontSize: 12, color: "#708178" }}>
                  Size: {line.size} / {line.color} / Qty {line.quantity}
                </Text>
                <Text style={{ fontSize: 12, color: "#20392e" }}>
                  {money(line.agreed_rental_price)} / day
                </Text>
              </View>
              </View>
            </Pressable>
          ))}
          {!r.lines.length && (
            <Note>Rental item information is unavailable.</Note>
          )}
        </Card>
        <Card title="Rental information">
          <Detail
            label={
              r.fulfillment_method === "delivery"
                ? "Delivery date"
                : "Pickup date"
            }
            value={calendarDate(r.rental_start_date)}
          />
          <Detail label="Return date" value={calendarDate(r.return_date)} />
          <Detail
            label="Shop hours"
            value={
              r.shop
                ? `${r.shop.opening_time.slice(0, 5)} - ${r.shop.closing_time.slice(0, 5)}`
                : "Unavailable"
            }
          />
          {upcoming && (
            <View
              style={{
                backgroundColor: "#fff0d9",
                borderRadius: 7,
                padding: 8,
                flexDirection: "row",
                gap: 6,
              }}
            >
              <Icon
                name="information-circle-outline"
                size={16}
                color="#9b681c"
              />
              <Text style={{ flex: 1, color: "#8b6428", fontSize: 11 }}>
                Return by {calendarDate(r.return_date)} to avoid late fees. The
                return date is not charged as a rental day.
              </Text>
            </View>
          )}
        </Card>
        <Card title="Shop information">
          <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`View shop profile: ${r.shop?.shop_name ?? "Unavailable"}`}
              disabled={!r.shop}
              onPress={() => router.push({ pathname: "/shop", params: { id: r.shop_id } })}
              style={{ flex: 1 }}
            >
              <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
                <Icon name="storefront-outline" size={26} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ fontSize: 13, fontWeight: "600", color: "#20392e" }}>
                    {r.shop?.shop_name ?? "Unavailable"}
                  </Text>
                  <Text style={{ fontSize: 11, color: "#708178" }}>
                    {r.shop?.address ?? "Shop information unavailable."}
                  </Text>
                </View>
              </View>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={canCallShop ? `Call shop at ${shopPhone}` : "Shop phone unavailable"}
              accessibilityState={{ disabled: !canCallShop }} disabled={!canCallShop}
              onPress={() => { void callShop(); }}
              style={{ minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center", gap: 3, opacity: canCallShop ? 1 : 0.4 }}>
              <Icon name="call-outline" color="#16846b" />
              <Text style={{ fontSize: 11, color: "#16846b" }}>Call</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Chat with shop"
              onPress={() => router.push("/chat")}
              style={{ minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center", gap: 3 }}>
              <Icon name="chatbubble-outline" color="#16846b" />
              <Text style={{ fontSize: 11, color: "#16846b" }}>Chat</Text>
            </Pressable>
          </View>
          {!!callError && <Text accessibilityRole="alert" style={{ color: "#b91c1c", fontSize: 12 }}>{callError}</Text>}
          {r.fulfillment_method === "delivery" && (
            <Detail label="Deliver to" value={r.delivery_address ?? "Unavailable"} />
          )}
        </Card>
        <Pressable accessibilityRole="button" accessibilityLabel="View payment summary and rental details"
          onPress={() => setSheet("details")}>
        <Card title="Payment summary">
          <Detail label="Rental fee" value={money(r.subtotal)} />
          <Detail
            label="Service / delivery fees"
            value={money(r.service_fee + r.delivery_fee)}
          />
          <Detail label="Security deposit" value={money(r.deposit_amount)} />
          {r.penalty_amount > 0 && (
            <Detail label="Return fees" value={money(r.penalty_amount)} />
          )}
          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: "#e6ece8",
              paddingTop: 7,
              flexDirection: "row",
              justifyContent: "space-between",
            }}
          >
            <Text style={{ fontWeight: "700", color: "#20392e", fontSize: 13 }}>
              {r.payment_status === "voided" || r.payment_status === "refunded"
                ? "Original reservation total"
                : "Total payment"}
            </Text>
            <Text style={{ fontWeight: "700", color: "#20392e", fontSize: 13 }}>
              {money(r.total_amount)}
            </Text>
          </View>
          {r.payment_status === "voided" && (
            <Text style={{ color: "#087f62", fontSize: 13 }}>
              No payment due. No payment was collected for this booking.
            </Text>
          )}
        </Card>
        </Pressable>
      </ScrollView>
      <View
        style={{
          paddingHorizontal: 16,
          paddingVertical: 10,
          borderTopWidth: 1,
          borderTopColor: "#edf1ee",
          flexDirection: "row",
          gap: 12,
        }}
      >
        {["pending", "confirmed"].includes(r.rental_status) && (
          <View style={{ flex: 1 }}>
            <Button title="Cancel" outline onPress={() => setSheet("cancel")} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Button
            title={
              r.rental_status === "completed" ? "Review rental" : "QR-Code"
            }
            onPress={() =>
              setSheet(r.rental_status === "completed" ? "details" : "qr")
            }
          />
        </View>
      </View>
      <RentalDetailSheet
        title="QR-Code"
        visible={sheet === "qr"}
        onClose={() => setSheet(null)}
      >
        <Text style={{ fontSize: 12, color: "#708178", marginTop: 10 }}>
          Rental ID
        </Text>
        <Text
          selectable
          style={{
            fontSize: 14,
            fontWeight: "600",
            color: "#20392e",
            marginTop: 4,
          }}
        >
          {r.reservation_reference}
        </Text>
        {ready ? (
          <CustomerPickupQr rentalId={r.rental_id} autoLoad />
        ) : (
          <Note>
            {["pending", "confirmed"].includes(r.rental_status)
              ? "Your pickup QR will be available when the shop marks this rental ready for pickup."
              : "A pickup QR is not available for this rental's current status."}
          </Note>
        )}
      </RentalDetailSheet>
      <RentalDetailSheet
        title="Payment & rental details"
        visible={sheet === "details"}
        onClose={() => setSheet(null)}
      >
        <Row label="Reservation reference" value={r.reservation_reference} />
        <Row label="Fulfillment" value={statusLabel(r.fulfillment_method)} />
        <Row label="Pickup date" value={calendarDate(r.rental_start_date)} />
        <Row label="Return date" value={calendarDate(r.return_date)} />
        {r.lines.map((line) => (
          <Row
            key={line.rental_item_id}
            label={line.name}
            value={`${line.quantity} x ${money(line.agreed_rental_price)} x ${line.rental_days} days`}
          />
        ))}
        <Row label="Service fee" value={money(r.service_fee)} />
        <Row label="Delivery fee" value={money(r.delivery_fee)} />
        <Row label="Security deposit" value={money(r.deposit_amount)} />
        <Row label="Return fees" value={money(r.penalty_amount)} />
        <Row label={r.payment_status === "voided" || r.payment_status === "refunded" ? "Original reservation total" : "Total payment"} value={money(r.total_amount)} />
        <Row label="Payment status" value={statusLabel(r.payment_status)} />
        {r.payment && (
          <>
            <Row
              label="Payment method"
              value={paymentLabels[r.payment.payment_method]}
            />
            <Row label="Payment reference" value={r.payment.reference_number} />
            <Note>Payment is simulated. No real money was collected.</Note>
          </>
        )}
        <RentalEvents rental={r} />
        {r.receipt && <Button title="View full statement" outline onPress={() => setSheet("receipt")} />}
        {r.rental_status === "completed" && <RentalReviews rental={r} />}
      </RentalDetailSheet>
      <RentalDetailSheet title="Rental statement" visible={sheet === "receipt"} onClose={() => setSheet("details")}>
        <RentalReceipt rental={r} expanded />
      </RentalDetailSheet>
      {sheet === "cancel" && (
        <CancelRental rental={r} refresh={result.retry} onClose={() => setSheet(null)} />
      )}
    </SafeAreaView>
  );
}
