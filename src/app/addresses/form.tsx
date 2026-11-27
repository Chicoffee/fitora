import { useCallback, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform } from "react-native";
import { router } from "expo-router";
import { Text } from "../../components/typography";
import { Page, Field, Button, Note } from "../../components/ui";
import { DataState } from "../../components/data-state";
import { addressRepository, addressFields, addressValidationError, type AddressInput, type Address } from "../../repositories/addresses";
import { useResource } from "../../hooks/use-resource";
import { useAuth } from "../../state/auth";
function AddressForm({ address, userId }: { address: Address | null; userId: string }) {
  const [values, setValues] = useState<AddressInput>(address ?? { street_address: "", region: "", province: "", city: "", barangay: "", phone_number: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  async function save() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await addressRepository.save(userId, values, !!address);
      if (router.canGoBack()) router.back();
      else router.replace("/addresses");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save your address.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <Page title={address ? "Edit address" : "Add address"} back>
        <Note>All fields are required. You can save one address for now.</Note>
        {addressFields.map(field => (
          <Field key={field.key} label={field.label + " *"} value={values[field.key]} maxLength={field.limit}
            editable={!busy} autoCapitalize={field.key === "phone_number" ? "none" : "words"}
            keyboardType={field.key === "phone_number" ? "phone-pad" : "default"}
            placeholder={field.key === "phone_number" ? "e.g. 09171234567" : undefined}
            onChangeText={text => setValues(previous => ({ ...previous, [field.key]: text }))} />
        ))}
        {!!error && <Text accessibilityRole="alert" style={{ color: "#b91c1c", marginBottom: 16 }}>{error}</Text>}
        {values.phone_number.length > 0 && addressValidationError(values)?.startsWith("Enter a valid phone") && (
          <Note>{addressValidationError(values)}</Note>
        )}
        <Button title={busy ? "Saving..." : "Save address"} disabled={busy || !!addressValidationError(values)} onPress={() => { void save(); }} />
      </Page>
    </KeyboardAvoidingView>
  );
}
export default function AddressFormScreen() {
  const { session } = useAuth();
  const userId = session?.user.id ?? "";
  const result = useResource(useCallback((signal: AbortSignal) => addressRepository.get(userId, signal), [userId]));
  if (result.loading || result.error)
    return <Page title="Address" back><DataState {...result} /></Page>;
  return <AddressForm key={userId} address={result.data} userId={userId} />;
}
