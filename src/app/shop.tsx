import { Text } from "../components/typography";
import { useCallback, useState } from "react";
import { ShopAvatar } from "../components/shop-avatar";
import { RentalDetailSheet } from "../components/rental-detail-sheet";
import { ShopLocator } from "../components/shop-locator";
import { Pressable, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Heading, Icon, Note, Page, ProductGrid } from "../components/ui";
import { DataState, Pagination } from "../components/data-state";
import { catalogRepository } from "../repositories";
import { useResource } from "../hooks/use-resource";
export default function Shop() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const [page, setPage] = useState(0);
  const [showInfo, setShowInfo] = useState(false);
  const shop = useResource(
    useCallback(
      (signal: AbortSignal) => catalogRepository().shop(id, signal),
      [id],
    ),
  );
  const catalog = useResource(
    useCallback(
      (signal: AbortSignal) =>
        catalogRepository().list(
          { shopId: id, ids: id ? undefined : [], page },
          signal,
        ),
      [id, page],
    ),
  );
  if (!shop.data)
    return (
      <Page title="Visit shop" back>
        <DataState
          skeleton="detail"
          {...shop}
          empty
          emptyText="This shop is unavailable."
        />
      </Page>
    );
  const s = shop.data;
  return (
    <Page title="Shop profile" back>
      <View className="flex-row items-center gap-3">
        <ShopAvatar key={s.shop_id} path={s.logo_path} name={s.shop_name} />
        <View className="flex-1">
          <View className="flex-row items-center gap-2">
            <Text className="flex-1 text-lg font-bold text-[#20392e]">
              {s.shop_name}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Shop location and information"
              onPress={() => setShowInfo(true)}
              className="h-11 w-11 items-center justify-center rounded-full bg-[#e9f7f0]"
            >
              <Icon name="map-outline" color="#168568" />
            </Pressable>
          </View>
          <Text className="text-xs text-slate-500">Clothing rental shop</Text>
          <View className="mt-3 flex-row rounded-xl border border-[#e3ebe5] py-2">
            <View className="flex-1 items-center border-r border-[#e3ebe5] px-1">
              <Text className="text-xs font-semibold text-emerald-700">
                Active
              </Text>
              <Text className="mt-1 text-[10px] text-slate-500">
                Shop status
              </Text>
            </View>
            <View className="flex-1 items-center px-1">
              <Text className="text-xs font-semibold text-[#20392e]">
                {s.opening_time.slice(0, 5)}–{s.closing_time.slice(0, 5)}
              </Text>
              <Text className="mt-1 text-[10px] text-slate-500">
                Shop hours
              </Text>
            </View>
          </View>
        </View>
      </View>
      {!!s.description && (
        <Text
          numberOfLines={2}
          className="mt-4 text-sm leading-5 text-[#708178]"
        >
          {s.description}
        </Text>
      )}
      <View className="mt-3 border-t border-[#e3ebe5]" />
      <Heading>Available outfits</Heading>
      <DataState
        skeleton="products"
        {...catalog}
        empty={!catalog.data?.rows.length}
        emptyText="No outfits are available from this shop."
      />
      {!catalog.loading && !catalog.error && (
        <ProductGrid products={catalog.data?.rows ?? []} />
      )}
      <Pagination
        page={page}
        hasMore={catalog.data?.hasMore ?? false}
        loading={catalog.loading}
        onChange={setPage}
      />
      <RentalDetailSheet
        title="Shop information"
        visible={showInfo}
        onClose={() => setShowInfo(false)}
      >
        <Heading>{s.shop_name}</Heading>
        {!!s.description && <Note>{s.description}</Note>}
        <Note>{s.address || "This shop has not provided an address yet."}</Note>
        <ShopLocator address={s.address} />
        <Note>
          Shop hours: {s.opening_time.slice(0, 5)}–{s.closing_time.slice(0, 5)}
        </Note>
        {!!s.phone_number && <Note>Phone: {s.phone_number}</Note>}
        {!!s.email && <Note>Email: {s.email}</Note>}
      </RentalDetailSheet>
    </Page>
  );
}
