import { useCallback } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { Text } from "../../components/typography";
import { Page, Button, Note, Icon } from "../../components/ui";
import { DataState } from "../../components/data-state";
import { addressRepository, formatAddress } from "../../repositories/addresses";
import { useResource } from "../../hooks/use-resource";
import { useAuth } from "../../state/auth";
export default function Addresses() {
  const { session } = useAuth();
  const userId = session?.user.id ?? "";
  const result = useResource(useCallback((signal: AbortSignal) => addressRepository.get(userId, signal), [userId]));
  return (
    <Page title="Addresses" back floatingAction={!result.loading && !result.error && !result.data ? (
      <Button title="Add address" onPress={() => router.push("/addresses/form")} />
    ) : undefined}>
      <DataState {...result} />
      {result.data ? (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel="Edit saved address" onPress={() => router.push("/addresses/form")}
            style={{ padding: 18, borderWidth: 1, borderColor: "#e3ebe5", borderRadius: 16 }}>
            <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
              <Icon name="location-outline" />
              <View style={{ flex: 1, gap: 8 }}>
                <Text style={{ fontWeight: "600", color: "#20392e" }}>My address</Text>
                <Text style={{ color: "#708178", lineHeight: 22 }}>{formatAddress(result.data)}</Text>
                <Text style={{ color: "#708178" }}>{result.data.phone_number}</Text>
                <Text style={{ color: "#16846b" }}>Edit address</Text>
              </View>
            </View>
          </Pressable>
          <Note>You can save one address for now.</Note>
        </>
      ) : !result.loading && !result.error ? <Note>No saved address yet. Add your address below.</Note> : null}
    </Page>
  );
}
