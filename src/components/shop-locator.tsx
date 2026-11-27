import { Text } from "./typography";
import { useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { Icon, Note } from "./ui";
import { shopLocationUrl, type MapAction } from "../lib/shop-location";

export function ShopLocator({
  address,
}: {
  address: string | null | undefined;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const available = !!address?.trim();
  async function open(action: MapAction) {
    const url = shopLocationUrl(address, action);
    if (!url || busy) return;
    setBusy(true);
    setError("");
    try {
      await Linking.openURL(url);
    } catch {
      setError(
        "Unable to open Maps. Please try again or search for the shop’s address in your maps app.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <View className="my-3 gap-2">
      <View className="flex-row gap-3">
        {(["map", "directions"] as const).map((action) => (
          <Pressable
            key={action}
            accessibilityRole="button"
            accessibilityLabel={
              action === "map" ? "View on map" : "Get directions"
            }
            accessibilityHint="Opens Google Maps using this shop’s address"
            disabled={!available || busy}
            onPress={() => void open(action)}
            style={{
              flex: 1,
              minHeight: 48,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: "#20ac89",
              padding: 10,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 7,
              opacity: !available || busy ? 0.5 : 1,
              backgroundColor: action === "map" ? "white" : "#20ac89",
            }}
          >
            <Icon
              name={action === "map" ? "map-outline" : "navigate-outline"}
              color={action === "map" ? "#16866b" : "white"}
              size={18}
            />
            <Text
              style={{
                flexShrink: 1,
                textAlign: "center",
                fontWeight: "600",
                fontSize: 13,
                color: action === "map" ? "#16866b" : "white",
              }}
            >
              {action === "map" ? "View on map" : "Get directions"}
            </Text>
          </Pressable>
        ))}
      </View>
      {!available && <Note>This shop has not provided an address yet.</Note>}
      {!!error && (
        <Text accessibilityRole="alert" className="text-sm text-red-700">
          {error}
        </Text>
      )}
    </View>
  );
}
