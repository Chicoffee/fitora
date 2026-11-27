import { Text } from "./typography";
import { useCallback, useState } from "react";
import { Image, Pressable, View } from "react-native";
import { router } from "expo-router";
import { useAuth } from "../state/auth";
import { useResource } from "../hooks/use-resource";
import { mediaRepository, ownerRepository } from "../repositories";
import { RentalDetailSheet } from "./rental-detail-sheet";
import { Icon } from "./ui";
import type { Row } from "../repositories/shared";

function ProfileAvatar({
  bucket,
  path,
}: {
  bucket: "avatars" | "shop-images";
  path: string | null;
}) {
  const photo = useResource(
    useCallback(() => mediaRepository().url(bucket, path), [bucket, path]),
  );
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <View
      style={{
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: "#edf3ef",
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {photo.data && photo.data !== failed ? (
        <Image
          source={{ uri: photo.data }}
          style={{ width: 42, height: 42 }}
          onError={() => setFailed(photo.data)}
        />
      ) : (
        <Icon
          name={bucket === "avatars" ? "person-outline" : "storefront-outline"}
          size={24}
        />
      )}
    </View>
  );
}

export function ProfileSwitcher({
  mode,
  activeShop,
}: {
  mode: "customer" | "shop_owner";
  activeShop?: Row<"shops">;
}) {
  const { profile, session } = useAuth();
  const [open, setOpen] = useState(false);
  const userId = session?.user.id;
  const eligible =
    profile?.role === "shop_owner" && profile.account_status === "active";
  const shops = useResource(
    useCallback(
      (signal: AbortSignal) =>
        eligible && userId
          ? ownerRepository().shops(userId, signal)
          : Promise.resolve([]),
      [eligible, userId],
    ),
  );
  const shop =
    activeShop ??
    shops.data?.find((s) => s.shop_status !== "suspended") ??
    shops.data?.[0];
  // A role alone is not enough: an assigned shop must also exist.
  if (!eligible || !shop) return null;
  const name = `${profile.first_name} ${profile.last_name}`.trim();
  const select = (next: typeof mode) => {
    setOpen(false);
    if (next !== mode)
      router.replace(
        next === "customer" ? "/(tabs)/profile" : "/owner/(tabs)/profile",
      );
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Switch profile"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={{
          width: 44,
          height: 44,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name="chevron-down" size={20} />
      </Pressable>
      <RentalDetailSheet
        title="Switch profile"
        visible={open}
        onClose={() => setOpen(false)}
      >
        {(["customer", "shop_owner"] as const).map((next) => (
          <View key={next}>
            {next === "shop_owner" && (
              <Text
                style={{
                  marginTop: 18,
                  marginBottom: 8,
                  color: "#20392e",
                  fontWeight: "600",
                }}
              >
                Your Fitora shop
              </Text>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                next === "customer"
                  ? "Switch to customer profile"
                  : "Switch to shop profile"
              }
              accessibilityState={{ selected: mode === next }}
              onPress={() => select(next)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                padding: 12,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: mode === next ? "#20ac89" : "#dce5e0",
                backgroundColor: mode === next ? "#f3faf6" : "white",
                marginTop: 8,
              }}
            >
              <ProfileAvatar
                bucket={next === "customer" ? "avatars" : "shop-images"}
                path={
                  next === "customer"
                    ? profile.profile_image_path
                    : shop.logo_path
                }
              />
              <View style={{ flex: 1 }}>
                <Text style={{ color: "#20392e", fontWeight: "600" }}>
                  {next === "customer" ? name : shop.shop_name}
                </Text>
                <Text style={{ color: "#708178", fontSize: 12, marginTop: 3 }}>
                  {next === "customer" ? "Customer profile" : "Shop profile"}
                </Text>
              </View>
              {mode === next && (
                <Icon
                  name="checkmark-circle-outline"
                  color="#168568"
                  size={24}
                />
              )}
            </Pressable>
          </View>
        ))}
        <Text
          style={{
            textAlign: "center",
            marginTop: 24,
            marginBottom: 8,
            fontWeight: "700",
            color: "#20392e",
          }}
        >
          Fitora
        </Text>
      </RentalDetailSheet>
    </>
  );
}
