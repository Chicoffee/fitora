import { Text } from "../../../components/typography";
import { useCallback, useRef, useState } from "react";
import { AppState, Linking, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { OwnerPage } from "../../../components/owner-ui";
import { Button, Field, Heading, Note, Row } from "../../../components/ui";
import { DataState } from "../../../components/data-state";
import { useResource } from "../../../hooks/use-resource";
import { useOwner } from "../../../state/owner";
import { lifecycleRepository, ownerRepository } from "../../../repositories";
import type { OwnerBooking } from "../../../repositories/owner";
export default function ScanPickup() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const { shop } = useOwner();
  const shopId = shop.shop_id;
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [focused, setFocused] = useState(false);
  const [foreground, setForeground] = useState(
    AppState.currentState === "active",
  );
  const [camera, updateCamera] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [openingCamera, setOpeningCamera] = useState(false);
  const wantsCamera = useRef(false);
  const permissionRevision = useRef(0);
  function setCamera(enabled: boolean) {
    wantsCamera.current = enabled;
    updateCamera(enabled);
  }
  const [input, setInput] = useState("");
  const [verified, setVerified] = useState<{
    token: string;
    rental: OwnerBooking;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const gate = useRef(false);
  const alive = useRef(false);
  const result = useResource(
    useCallback(
      (signal: AbortSignal) => ownerRepository().booking(shopId, id, signal),
      [shopId, id],
    ),
  );
  useFocusEffect(
    useCallback(() => {
      alive.current = true;
      setFocused(true);
      async function refreshCameraPermission() {
        const revision = ++permissionRevision.current;
        updateCamera(false);
        try {
          const current = await getPermission();
          if (!alive.current || revision !== permissionRevision.current) return;
          updateCamera(current.granted && wantsCamera.current);
          if (current.granted) setCameraError("");
        } catch {
          if (alive.current && revision === permissionRevision.current)
            setCameraError(
              "Unable to check camera permission. Tap Open camera to retry.",
            );
        }
      }
      setForeground(AppState.currentState === "active");
      void refreshCameraPermission();
      const subscription = AppState.addEventListener("change", (state) => {
        setForeground(state === "active");
        if (state === "active") void refreshCameraPermission();
        else {
          permissionRevision.current++;
          updateCamera(false);
        }
      });
      return () => {
        subscription.remove();
        permissionRevision.current++;
        alive.current = false;
        setFocused(false);
        setCamera(false);
        setOpeningCamera(false);
        setVerified(null);
      };
    }, [getPermission]),
  );
  async function verify(value: string) {
    if (gate.current) return;
    gate.current = true;
    setBusy(true);
    setCamera(false);
    setError("");
    try {
      await lifecycleRepository().verify(shopId, id, value);
      const rental = await ownerRepository().booking(shopId, id);
      if (!rental) throw new Error("Booking no longer available.");
      if (alive.current) setVerified({ token: value, rental });
    } catch (e) {
      if (alive.current) {
        setVerified(null);
        setError(e instanceof Error ? e.message : "Unable to verify QR.");
      }
    } finally {
      gate.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function confirm() {
    if (!verified || gate.current) return;
    gate.current = true;
    setBusy(true);
    setError("");
    try {
      await lifecycleRepository().pickup(shopId, id, verified.token);
      if (alive.current)
        router.replace({ pathname: "/owner/booking/[id]", params: { id } });
    } catch (e) {
      if (alive.current) {
        setVerified(null);
        setError(
          (e instanceof Error
            ? e.message
            : "Pickup result could not be confirmed.") +
            " Refresh the booking status before retrying.",
        );
        result.retry();
      }
    } finally {
      gate.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function openCamera() {
    if (openingCamera) return;
    wantsCamera.current = true;
    setCameraError("");
    setOpeningCamera(true);
    try {
      const current = await getPermission();
      if (!alive.current || !wantsCamera.current) return;
      const next =
        !current.granted && current.canAskAgain
          ? await requestPermission()
          : current;
      if (!alive.current || !wantsCamera.current) return;
      if (next.granted) setCamera(true);
      else
        setCameraError(
          next.canAskAgain
            ? "Camera permission is needed to scan. Tap Open camera to allow access, or enter the pickup code below."
            : "Camera access is disabled. Open permission settings and allow Camera, then return here. In Expo Go, enable the permission for Expo Go.",
        );
    } catch {
      if (alive.current)
        setCameraError(
          "Camera unavailable. Tap Open camera to retry, or enter the pickup code below.",
        );
    } finally {
      if (alive.current) setOpeningCamera(false);
    }
  }
  return (
    <OwnerPage title="Scan pickup QR" back>
      <DataState
        {...result}
        empty={!result.data}
        emptyText="Booking not found for this shop."
      />
      {!!error && (
        <Text accessibilityRole="alert" className="my-3 text-red-700">
          {error}
        </Text>
      )}
      {result.data &&
        (verified ? (
          <>
            <Heading>Verified pickup</Heading>
            <Row
              label="Booking"
              value={verified.rental.reservation_reference}
            />
            <Row
              label="Customer"
              value={[
                verified.rental.customer?.first_name,
                verified.rental.customer?.last_name,
              ]
                .filter(Boolean)
                .join(" ")}
            />
            {verified.rental.lines.map((line) => (
              <Note key={line.rental_item_id}>
                {line.name} · {line.size} · {line.quantity} unit(s)
              </Note>
            ))}
            <Row
              label="Rental period"
              value={
                verified.rental.rental_start_date +
                " → " +
                verified.rental.return_date
              }
            />
            <Note>
              Check the booking and hand over the garments before confirming.
              Scanning alone does not change the rental.
            </Note>
            <View className="gap-3">
              <Button
                title={busy ? "Confirming…" : "Confirm pickup"}
                disabled={busy}
                onPress={() => {
                  void confirm();
                }}
              />
              <Button
                title="Cancel verification"
                outline
                disabled={busy}
                onPress={() => {
                  setVerified(null);
                  setInput("");
                }}
              />
            </View>
          </>
        ) : result.data.rental_status === "ready_for_pickup" ? (
          <>
            <Note>
              Scan the customer&apos;s pickup QR for{" "}
              {result.data.reservation_reference}. Verification requires an
              internet connection.
            </Note>
            {!!cameraError && (
              <Text accessibilityRole="alert" className="my-3 text-red-700">
                {cameraError}
              </Text>
            )}
            {focused && foreground && camera && permission?.granted && (
              <CameraView
                style={{ height: 280, borderRadius: 16, overflow: "hidden" }}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                onBarcodeScanned={({ data }) => {
                  void verify(data);
                }}
                onMountError={() => {
                  setCamera(false);
                  setCameraError(
                    "Camera could not start. Tap Open camera to retry, or enter the pickup code below.",
                  );
                }}
              />
            )}
            <View className="my-4 gap-3">
              <Button
                title={
                  openingCamera
                    ? "Checking camera…"
                    : camera
                      ? "Stop camera"
                      : "Open camera"
                }
                disabled={busy || openingCamera}
                onPress={() => {
                  if (camera) setCamera(false);
                  else void openCamera();
                }}
              />
              {permission && !permission.granted && !permission.canAskAgain && (
                <Button
                  title="Open permission settings"
                  outline
                  onPress={() => {
                    wantsCamera.current = true;
                    void Linking.openSettings().catch(() =>
                      setCameraError(
                        "Open your device settings to allow camera access.",
                      ),
                    );
                  }}
                />
              )}
            </View>
            <Field
              label="Pickup code"
              placeholder="0000 0000 0000"
              value={input}
              onChangeText={setInput}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="number-pad"
              maxLength={14}
              editable={!busy}
            />
            <Button
              title={busy ? "Verifying…" : "Verify pickup code"}
              disabled={busy || !input.trim()}
              onPress={() => {
                void verify(input);
              }}
            />
          </>
        ) : (
          <Note>
            This booking is {result.data.rental_status.replaceAll("_", " ")}.
            Pickup requires ready for pickup status.
          </Note>
        ))}
      <View className="mt-4">
        <Button
          title="Refresh booking status"
          outline
          disabled={busy}
          onPress={() => {
            setVerified(null);
            result.retry();
          }}
        />
      </View>
    </OwnerPage>
  );
}
