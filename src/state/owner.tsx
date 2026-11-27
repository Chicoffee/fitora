import { Text } from "../components/typography";
import {
  createContext,
  useCallback,
  useContext,
  useState,
  type PropsWithChildren,
} from "react";
import { Image, View, Pressable } from "react-native";
import { mediaRepository, ownerRepository } from "../repositories";
import { useAuth } from "./auth";
import { useResource } from "../hooks/use-resource";
import { Button, Icon, Page, Note } from "../components/ui";
import { DataState } from "../components/data-state";
import type { Row } from "../repositories/shared";
import { router } from "expo-router";
type OwnerContextValue = {
  shop: Row<"shops">;
  shops: Row<"shops">[];
  selectShop: (id: string) => void;
  refresh: () => void;
};
const Context = createContext<OwnerContextValue | null>(null);
export function OwnerProvider({ children }: PropsWithChildren) {
  const { session, signOut } = useAuth();
  const id = session?.user.id ?? "";
  const result = useResource(
    useCallback(
      (signal: AbortSignal) => ownerRepository().shops(id, signal),
      [id],
    ),
    { retainOnRefresh: true },
  );
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const shops = result.data ?? [];
  const shop =
    shops.find((s) => s.shop_id === selected) ??
    shops.find((s) => s.shop_status !== "suspended") ??
    shops[0];
  if (!shop)
    return (
      <Page title="Your shops">
        <DataState
          {...result}
          empty
          emptyText="No shop is assigned to this owner account yet."
        />
        <Note>Contact your FITORA administrator to assign your shop.</Note>
        <Button
          title="Switch to customer profile"
          outline
          onPress={() => router.replace("/(tabs)/profile")}
        />
        <Text>{error}</Text>
        <Button
          title="Log out"
          outline
          onPress={() => {
            void signOut().catch(() =>
              setError("Unable to log out. Try again."),
            );
          }}
        />
      </Page>
    );
  return (
    <Context.Provider
      value={{ shop, shops, selectShop: setSelected, refresh: result.retry }}
    >
      {children}
    </Context.Provider>
  );
}
export function useOwner() {
  const value = useContext(Context);
  if (!value) throw new Error("Owner shop context missing");
  return value;
}
export function ShopSelector() {
  const { shop, shops, selectShop } = useOwner();
  const logo = useResource(
    useCallback(
      () => mediaRepository().url("shop-images", shop.logo_path),
      [shop.logo_path],
    ),
  );
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  return (
    <View className="mb-5 rounded-2xl bg-[#e9f7f0] p-4">
      <View className="flex-row items-center gap-3">
        <View
          style={{
            width: 48,
            height: 48,
            borderRadius: 24,
            overflow: "hidden",
            backgroundColor: "#ffffff",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {logo.data && logo.data !== failedLogo ? (
            <Image
              source={{ uri: logo.data }}
              accessibilityLabel={shop.shop_name + " logo"}
              style={{ width: 48, height: 48 }}
              resizeMode="cover"
              onError={() => setFailedLogo(logo.data)}
            />
          ) : (
            <Icon name="storefront-outline" size={24} />
          )}
        </View>
        <View className="flex-1">
          <Text className="font-bold text-[#20392e]">{shop.shop_name}</Text>
          <Text className="mt-1 text-xs text-slate-500">{shop.address}</Text>
        </View>
      </View>
      {shops.length > 1 && (
        <View className="mt-3 flex-row flex-wrap gap-2">
          {shops.map((s) => (
            <Pressable
              key={s.shop_id}
              accessibilityRole="button"
              accessibilityLabel={"Switch to " + s.shop_name}
              onPress={() => selectShop(s.shop_id)}
              className={
                "rounded-lg border px-3 py-2 " +
                (shop.shop_id === s.shop_id
                  ? "border-emerald-600 bg-white"
                  : "border-transparent")
              }
            >
              <Text>{s.shop_name}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {shop.shop_status === "suspended" && (
        <Note>This shop is suspended. Editing is unavailable.</Note>
      )}
    </View>
  );
}
