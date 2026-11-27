import { Text } from "./typography";
import { ProfileSwitcher } from "./profile-switcher";
import { ShopAvatar } from "./shop-avatar";
import { type Row } from "../repositories/shared";
import { AccountPhoto } from "../components/account-photo";
import { Pressable, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Icon, Note, Page } from "../components/ui";
import { useAuth } from "../state/auth";
import { useCallback, useState, type ReactNode } from "react";
import type { Href } from "expo-router";
export function AccountProfile({
  stats,
  links,
  children,
  mode = "customer",
  shop,
}: {
  stats: [string | number, string][];
  links: [string, Href][];
  children?: ReactNode;
} & (
  | { mode?: "customer"; shop?: never }
  | { mode: "shop_owner"; shop: Row<"shops"> }
)) {
  const { profile, session, signOut, refreshProfile } = useAuth();
  const userId = session?.user.id ?? "";

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void refreshProfile().catch(() => {
        if (active)
          setError(
            "Unable to refresh account access. Reopen Profile to try again.",
          );
      });
      return () => {
        active = false;
      };
    }, [refreshProfile]),
  );
  const name =
    shop?.shop_name ??
    `${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`.trim();
  return (
    <Page title={shop ? "Shop profile" : "Profile"}>
      <View className="flex-row items-center gap-4">
        {shop ? (
          <ShopAvatar path={shop.logo_path} name={shop.shop_name} size={88} />
        ) : (
          <AccountPhoto
            bucket="avatars"
            folder={userId}
            path={profile?.profile_image_path ?? null}
            label="Profile photo"
            compact
          />
        )}
        <View className="flex-1">
          <View className="flex-row items-center">
            <Text className="flex-1 text-xl font-bold text-[#20392e]">
              {name}
            </Text>
            <ProfileSwitcher mode={mode} activeShop={shop} />
          </View>
          {shop ? (
            <>
              <Note>Shop profile</Note>
              {!!shop.email && (
                <Text className="text-xs text-slate-500">{shop.email}</Text>
              )}
            </>
          ) : (
            <>
              <Note>
                {profile?.role === "admin" ? "Admin" : "Customer"} - @
                {profile?.username}
              </Note>
              <Text className="text-xs text-slate-500">
                {session?.user.email}
              </Text>
            </>
          )}
        </View>
      </View>
      <View className="my-6 flex-row justify-around rounded-2xl bg-[#f3f8f4] p-5">
        {stats.map(([n, label]) => (
          <View key={label} className="items-center">
            <Text className="text-xl font-bold text-[#20392e]">{n}</Text>
            <Text className="mt-1 text-xs text-slate-500">{label}</Text>
          </View>
        ))}
      </View>
      {children}
      {links.map(([label, path]) => (
        <Pressable
          key={label}
          className="flex-row items-center justify-between border-b border-[#edf1ee] py-5"
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={() => router.push(path)}
        >
          <Text className="font-medium text-[#34483f]">{label}</Text>
          <Icon name="chevron-forward" size={18} />
        </Pressable>
      ))}
      {!!error && (
        <Text accessibilityRole="alert" className="mt-4 text-red-600">
          {error}
        </Text>
      )}
      <Pressable
        className="mt-7 flex-row items-center gap-3"
        accessibilityRole="button"
        accessibilityLabel="Log out"
        disabled={busy}
        onPress={() => {
          setBusy(true);
          setError("");
          void signOut()
            .catch((e) => setError(e.message))
            .finally(() => setBusy(false));
        }}
      >
        <Icon name="log-out-outline" />
        <Text className="text-slate-600">
          {busy ? "Logging out…" : "Log out"}
        </Text>
      </Pressable>
    </Page>
  );
}
