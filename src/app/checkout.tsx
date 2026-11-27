import { Text } from "../components/typography";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Button, Field, Heading, Note, Page, Row } from "../components/ui";
import { CatalogImage } from "../components/catalog-image";
import { CalendarField } from "../components/calendar-field";
import { addCalendarDays } from "../lib/calendar";
import { rentalRangeAvailable } from "../lib/rental-availability";
import { DataState } from "../components/data-state";
import { money } from "../lib/format";
import { canUseCustomerFeatures } from "../lib/account-access";
import { bookingRepository, catalogRepository } from "../repositories";
import {
  BookingError,
  paymentLabels,
  type Quote,
} from "../repositories/booking";
import {
  clearPendingBooking,
  loadPendingBooking,
  savePendingBooking,
  type PendingBooking,
} from "../lib/pending-booking";
import { useResource } from "../hooks/use-resource";
import { useAuth } from "../state/auth";
function businessDate(offset = 0) {
  return new Date(Date.now() + 8 * 3600000 + offset * 86400000)
    .toISOString()
    .slice(0, 10);
}
export default function Checkout() {
  const { productId = "", variantId = "" } = useLocalSearchParams<{
    productId: string;
    variantId: string;
  }>();
  const { session, profile } = useAuth();
  const userId = session?.user.id ?? "";
  const result = useResource(
    useCallback(
      (signal: AbortSignal) => catalogRepository().detail(productId, signal),
      [productId],
    ),
  );
  const [selection, setSelection] = useState(variantId);
  const [delivery, setDelivery] = useState(false);
  const [address, setAddress] = useState("");
  const [pickup, setPickup] = useState(() => businessDate(1));
  const [returned, setReturned] = useState(() => businessDate(3));
  const [quantity, setQuantity] = useState("1");
  const [quote, setQuote] = useState<{ key: string; value: Quote } | null>(
    null,
  );
  const [pending, setPending] = useState<PendingBooking | null>(null);
  const [restoredFor, setRestoredFor] = useState("");
  const ready = restoredFor === userId + "|" + variantId;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  useEffect(() => {
    let active = true;
    void loadPendingBooking(userId)
      .then((saved) => {
        if (!active) return;
        setPending(saved);
        if (saved) {
          const i = saved.input;
          setSelection(i.p_variant_id);
          setDelivery(i.p_fulfillment === "delivery");
          setAddress(i.p_delivery_address);
          setPickup(i.p_start_date);
          setReturned(i.p_return_date);
          setQuantity(String(i.p_quantity));
        } else setSelection(variantId);
        setRestoredFor(userId + "|" + variantId);
      })
      .catch(() => {
        if (active)
          setError(
            "Unable to restore a pending reservation. Reopen checkout before trying again.",
          );
      });
    return () => {
      active = false;
    };
  }, [userId, variantId]);
  const p = result.data;
  const selected = p?.variants.find((v) => v.variant_id === selection);
  const calendarStart = businessDate(1);

  const calendarEnd = businessDate(456);
  const availability = useResource(
    useCallback(
      async (signal: AbortSignal) => ({
        variantId: selection,
        days: selection
          ? await bookingRepository().calendar(
              selection,
              calendarStart,
              calendarEnd,
              signal,
            )
          : [],
      }),
      [selection, calendarStart, calendarEnd],
    ),
  );
  const calendarReady =
    !availability.loading &&
    !availability.error &&
    availability.data?.variantId === selection &&
    !!selection;
  const quantityValid =
    Number.isInteger(Number(quantity)) && Number(quantity) > 0;
  const rangeAvailable = (start: string, end: string) =>
    rentalRangeAvailable(start, end, Number(quantity), availability.data?.days ?? []);
  const pickupUnavailable = (date: string) =>
    !calendarReady || !quantityValid || date < calendarStart ||
    !rangeAvailable(date, addCalendarDays(date, 1));
  const returnUnavailable = (date: string) =>
    !calendarReady ||
    !quantityValid ||
    pickup < calendarStart || !rangeAvailable(pickup, date);
  const selectedRangeUnavailable =
    pickupUnavailable(pickup) || returnUnavailable(returned);
  const quoteInput = {
    p_variant_id: selection,
    p_start_date: pickup,
    p_return_date: returned,
    p_quantity: Number(quantity),
    p_fulfillment: delivery ? ("delivery" as const) : ("pickup" as const),
  };
  const quoteKey = JSON.stringify(quoteInput);
  const currentQuote = quote?.key === quoteKey ? quote.value : null;
  const locked = busy || !!pending || !ready;
  const check = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setQuote(null);
    try {
      setQuote({
        key: quoteKey,
        value: await bookingRepository().quote(quoteInput),
      });
    } catch (e) {
      availability.retry();
      setError(
        e instanceof Error
          ? e.message
          : "Unable to check availability. Try again.",
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  const submit = async () => {
    if (inFlight.current || !ready || (!pending && !currentQuote)) return;
    if (
      !pending &&
      delivery &&
      (address.trim().length < 5 || address.trim().length > 500)
    ) {
      setError("Enter a delivery address between 5 and 500 characters.");
      return;
    }
    const attempt: PendingBooking = pending ?? {
      productId,
      input: {
        ...quoteInput,
        p_request_id: currentQuote!.request_id,
        p_expected_total: currentQuote!.total_amount,
        p_delivery_address: delivery ? address.trim() : "",
        p_payment_method: "cash",
      },
    };
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await savePendingBooking(userId, attempt);
      setPending(attempt);
      const id = await bookingRepository().reserve(attempt.input);
      await clearPendingBooking(userId);
      setPending(null);
      router.replace({ pathname: "/confirmation", params: { id } });
    } catch (e) {
      if (e instanceof BookingError && e.definitive) {
        availability.retry();
        try {
          await clearPendingBooking(userId);
          setPending(null);
          setQuote(null);
        } catch {
          /* Retain the request if local cleanup fails. */
        }
      }
      setError(
        e instanceof Error
          ? e.message
          : "Unable to confirm. Retry the same reservation.",
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  if (!canUseCustomerFeatures(profile?.role))
    return (
      <Page title="Checkout" back>
        <Note>Reservations require a customer account.</Note>
      </Page>
    );
  if (pending)
    return (
      <Page title="Checkout" back>
        <Heading>Finish your reservation</Heading>
        <Note>
          A previous reservation request needs confirmation. Retrying uses the
          same request and will not create a duplicate.
        </Note>
        <Row label="Start date" value={pending.input.p_start_date} />
        <Row label="Return date" value={pending.input.p_return_date} />
        <Row label="Quantity" value={String(pending.input.p_quantity)} />
        <Row
          label="Reviewed total"
          value={money(pending.input.p_expected_total)}
        />
        <Row
          label="Payment method"
          value={paymentLabels[pending.input.p_payment_method]}
        />
        {!!error && (
          <Text accessibilityRole="alert" className="mb-4 text-red-600">
            {error}
          </Text>
        )}
        <Button
          title={busy ? "Confirming…" : "Retry reservation"}
          disabled={busy}
          onPress={() => {
            void submit();
          }}
        />
        <Button
          title="View my rentals"
          outline
          onPress={() => router.push("/(tabs)/rentals")}
        />
      </Page>
    );
  if (!p)
    return (
      <Page title="Checkout" back>
        <DataState
          skeleton="detail"
          {...result}
          empty
          emptyText="Select an available outfit before checking out."
        />
      </Page>
    );
  return (
    <Page title="Checkout" back>
      <View className="flex-row items-center gap-4">
        <CatalogImage
          uri={p.imageUrl}
          label={p.name}
          style={{ width: 80, height: 100, borderRadius: 12 }}
        />
        <View className="flex-1">
          <Text className="text-lg font-bold">{p.name}</Text>
          <Note>{p.shop.shop_name}</Note>
          <Text className="font-semibold">{money(p.price)} / day</Text>
        </View>
      </View>
      <Heading>Size / color</Heading>
      <View className="mb-3 flex-row flex-wrap gap-2">
        {p.variants.map((v) => (
          <Button
            key={v.variant_id}
            title={v.size + " · " + v.color}
            outline={selection !== v.variant_id}
            disabled={locked || v.quantity === 0}
            onPress={() => setSelection(v.variant_id)}
          />
        ))}
      </View>
      <Field
        label="Quantity"
        keyboardType="number-pad"
        value={quantity}
        editable={!locked}
        onChangeText={setQuantity}
      />
      <Heading>Pick-up / Delivery</Heading>
      <View className="flex-row gap-3">
        <View className="flex-1">
          <Button
            title="Pick-up"
            outline={delivery}
            disabled={locked}
            onPress={() => setDelivery(false)}
          />
        </View>
        <View className="flex-1">
          <Button
            title="Delivery"
            outline={!delivery}
            disabled={locked}
            onPress={() => setDelivery(true)}
          />
        </View>
      </View>
      {delivery && (
        <Field
          label="Delivery address"
          value={address}
          editable={!locked}
          onChangeText={setAddress}
          placeholder="Street, barangay, city"
          maxLength={500}
        />
      )}
      <Heading>Rental period</Heading>
      {availability.loading && <Note>Checking available dates…</Note>}
      {!!availability.error && (
        <Text accessibilityRole="alert" className="text-red-600">
          {availability.error}
        </Text>
      )}
      <Button
        title="Refresh available dates"
        outline
        disabled={locked || availability.loading}
        onPress={availability.retry}
      />
      <View style={{ height: 12 }} />
      <CalendarField
        label={delivery ? "Delivery date" : "Pick-up date"}
        value={pickup}
        disabled={locked || !calendarReady || !quantityValid}
        isUnavailable={pickupUnavailable}
        minimum={calendarStart}
        maximum={businessDate(365)}
        onChange={(date) => {
          setPickup(date);
          if (returned <= date) setReturned(addCalendarDays(date, 1));
          else if (returned > addCalendarDays(date, 90))
            setReturned(addCalendarDays(date, 90));
        }}
      />
      <CalendarField
        label="Return date"
        value={returned}
        disabled={locked || !calendarReady || !quantityValid}
        isUnavailable={returnUnavailable}
        minimum={addCalendarDays(pickup, 1)}
        maximum={addCalendarDays(pickup, 90)}
        onChange={setReturned}
      />
      <Note>
        Dates follow Philippine time. The return date is exclusive: Oct 12–14 is
        a two-day rental. Earliest pickup is tomorrow. Items are held through the
        day after return for cleaning, at no extra rental charge. Availability is
        checked again when confirming.
      </Note>
      {calendarReady && quantityValid && selectedRangeUnavailable && (
        <Note>
          Your selected dates are unavailable for this size and quantity. Choose
          another rental period.
        </Note>
      )}
      <Heading>Rental summary</Heading>
      {currentQuote ? (
        <>
          <Row
            label={p.name + " (" + (selected?.size ?? "") + ")"}
            value={money(currentQuote.daily_price) + " / day"}
          />
          <Row label="Rental days" value={String(currentQuote.rental_days)} />
          <Row
            label="Available quantity"
            value={String(currentQuote.available_quantity)}
          />
          <Row label="Rental subtotal" value={money(currentQuote.subtotal)} />
          <Row label="Service fee" value={money(currentQuote.service_fee)} />
          <Row label="Delivery fee" value={money(currentQuote.delivery_fee)} />
          <Row
            label="Security deposit"
            value={money(currentQuote.deposit_amount)}
          />
          <Row label="Total payment" value={money(currentQuote.total_amount)} />
        </>
      ) : (
        <Note>Check availability to see the current total from the shop.</Note>
      )}
      <Note>
        Payment is over the counter, settled directly with the shop.
        This is a demo payment flow; no money is collected.
      </Note>
      {!!error && (
        <Text accessibilityRole="alert" className="mb-4 text-red-600">
          {error}
        </Text>
      )}
      <Button
        title={busy ? "Please wait…" : "Check availability"}
        outline
        disabled={locked || selectedRangeUnavailable}
        onPress={() => {
          void check();
        }}
      />
      <View className="mt-3">
        <Button
          title="Confirm reservation"
          disabled={
            locked || !currentQuote || !selected || selectedRangeUnavailable
          }
          onPress={() => {
            void submit();
          }}
        />
      </View>
    </Page>
  );
}
