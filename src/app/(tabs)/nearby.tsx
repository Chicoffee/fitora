import { Text } from "../../components/typography";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { Heading, Icon, Note, Page } from "../../components/ui";
import { DataState, Pagination } from "../../components/data-state";
import { catalogRepository } from "../../repositories";
import { useResource } from "../../hooks/use-resource";
import { ShopLocator } from "../../components/shop-locator";
export default function Nearby() {
  const [page, setPage] = useState(0);
  const result = useResource(
    useCallback(
      (signal: AbortSignal) => catalogRepository().shops(page, signal),
      [page],
    ),
  );
  return (
    <Page title="Nearby shops">
      <View className="flex-row items-start gap-3 rounded-2xl bg-[#e9f5ef] p-4">
        <Icon name="map-outline" size={24} color="#168568" />
        <View className="flex-1">
          <Text className="font-semibold text-[#20392e]">
            Live map coming in a future version
          </Text>
          <Text className="mt-2 text-sm leading-5 text-[#708178]">
            An in-app map preview with shop location pins is not available yet.
            It will be added in a future version. For now, browse shops below or
            open their locations in Google Maps.
          </Text>
        </View>
      </View>
      <Heading>Browse shops</Heading>
      <DataState
        {...result}
        empty={!result.data?.rows.length}
        emptyText="No active shops are available yet."
      />
      {!result.loading &&
        !result.error &&
        result.data?.rows.map((s) => (
          <View
            key={s.shop_id}
            className="mb-3 rounded-2xl border border-[#e0e9e3] p-4"
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Visit ${s.shop_name}`}
              accessibilityHint="View the shop profile and available outfits"
              className="min-h-12 flex-row items-center gap-3"
              onPress={() =>
                router.push({ pathname: "/shop", params: { id: s.shop_id } })
              }
            >
              <View className="flex-1">
                <Text className="font-bold text-[#20392e]">{s.shop_name}</Text>
                <Text className="mt-1 text-xs leading-5 text-slate-500">
                  {s.address}
                </Text>
                <Text className="mt-1 text-xs text-emerald-700">
                  View shop & outfits
                </Text>
              </View>
              <Icon name="chevron-forward" size={18} color="#168568" />
            </Pressable>
            <ShopLocator address={s.address} />
          </View>
        ))}
      <Pagination
        page={page}
        hasMore={result.data?.hasMore ?? false}
        loading={result.loading}
        onChange={setPage}
      />
      <Note>
        Locations use each shop’s saved address. Google Maps opens separately
        for maps and directions.
      </Note>
    </Page>
  );
}
