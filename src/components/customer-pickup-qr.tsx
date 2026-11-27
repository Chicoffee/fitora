import { Text } from "./typography";
import { useCallback, useEffect, useState } from "react";
import { View, useWindowDimensions } from "react-native";
import { useFocusEffect } from "expo-router";
import QRCode from "react-native-qrcode-svg";
import { Button, Note } from "./ui";
import { lifecycleRepository } from "../repositories";
import { eventTime } from "./rental-events";
import { pickupDisplayCode } from "../lib/pickup-code";
type Code = Awaited<ReturnType<ReturnType<typeof lifecycleRepository>["qr"]>>;
export function CustomerPickupQr({
  rentalId,
  autoLoad = false,
}: {
  rentalId: string;
  autoLoad?: boolean;
}) {
  const { width } = useWindowDimensions();
  const [code, setCode] = useState<Code | null>(null);
  const [busy, setBusy] = useState(autoLoad);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(false);
  useFocusEffect(useCallback(() => () => setCode(null), []));
  useEffect(() => {
    if (!code) return;
    const timer = setTimeout(
      () => setExpired(true),
      Math.max(0, Date.parse(code.expires_at) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [code]);
  const show = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      setCode(await lifecycleRepository().qr(rentalId));
      setExpired(false);
    } catch (e) {
      setCode(null);
      setError(e instanceof Error ? e.message : "Unable to load QR.");
    } finally {
      setBusy(false);
    }
  }, [rentalId]);
  useEffect(() => {
    if (!autoLoad) return;
    let active = true;
    void lifecycleRepository()
      .qr(rentalId)
      .then((value) => {
        if (active) {
          setCode(value);
          setExpired(false);
        }
      })
      .catch((e: unknown) => {
        if (active)
          setError(e instanceof Error ? e.message : "Unable to load QR.");
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [autoLoad, rentalId]);
  return (
    <View className="my-4 gap-3">
      {!!error && (
        <Text accessibilityRole="alert" className="text-red-700">
          {error}
        </Text>
      )}
      {code && !expired && (
        <View className="items-center rounded-2xl border border-[#dce5e0] bg-white p-5">
          <View accessibilityLabel="Pickup QR code">
            <QRCode
              value={"fitora:pickup:" + code.token}
              size={Math.min(220, width - 112)}
              quietZone={16}
              ecl="M"
            />
          </View>
          <View
            style={{
              alignSelf: "stretch",
              alignItems: "center",
              backgroundColor: "#e8f6f0",
              borderRadius: 12,
              padding: 14,
              marginTop: 12,
            }}
          >
            <Text style={{ color: "#708178", fontSize: 12 }}>Pickup code</Text>
            <Text
              selectable
              accessibilityLabel={`Pickup code ${pickupDisplayCode(code.token)}`}
              style={{
                color: "#087f62",
                fontSize: 24,
                fontWeight: "700",
                letterSpacing: 1,
                marginTop: 6,
              }}
            >
              {pickupDisplayCode(code.token)}
            </Text>
            <Text
              style={{
                color: "#708178",
                fontSize: 12,
                textAlign: "center",
                marginTop: 6,
              }}
            >
              Let the shop enter these digits if the QR cannot be scanned.
            </Text>
          </View>
          <Note>
            Expires {eventTime(code.expires_at)}. Show this code only to your
            shop at handover.
          </Note>
        </View>
      )}
      {expired && <Note>This code has expired. Refresh it before pickup.</Note>}
      <Button
        title={busy ? "Loading QR…" : code ? "Refresh QR" : "Show pickup QR"}
        disabled={busy}
        onPress={() => {
          void show();
        }}
      />
    </View>
  );
}
