import { Text } from "../../components/typography";
import { Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useCallback, useState } from "react";
import {
  Page,
  SearchBar,
  Heading,
  ProductGrid,
  Icon,
} from "../../components/ui";
import { DataState, Pagination } from "../../components/data-state";
import { catalogRepository } from "../../repositories";
import { useResource } from "../../hooks/use-resource";
export default function Home() {
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(0);
  const categories = useResource(
    useCallback(
      (signal: AbortSignal) => catalogRepository().categories(signal),
      [],
    ),
  );
  const catalog = useResource(
    useCallback(
      (signal: AbortSignal) =>
        catalogRepository().list({ categoryId: category, page }, signal),
      [category, page],
    ),
  );
  return (
    <Page>
      <View className="mb-5 flex-row items-center justify-between">
        <View>
          <Text className="text-3xl font-bold tracking-widest text-[#216650]">
            FITORA
          </Text>
          <Text className="mt-1 text-xs tracking-widest text-slate-400">
            RENT WEAR RETURN
          </Text>
        </View>
        <Pressable
          accessibilityLabel="View rental cart"
          onPress={() => router.push("/cart")}
          className="rounded-full bg-[#eff8f3] p-3"
        >
          <Icon name="bag-outline" />
        </Pressable>
      </View>
      <SearchBar onPress={() => router.push("/search")} />
      <DataState skeleton="chips" {...categories} />
      {!categories.loading && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="mb-2 mt-4"
        >
          {[
            { category_id: "", category_name: "All" },
            ...(categories.data ?? []),
          ].map((c) => (
            <Pressable
              key={c.category_id}
              onPress={() => {
                setCategory(c.category_id);
                setPage(0);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: category === c.category_id }}
              className={`mr-3 rounded-xl px-5 py-3 ${category === c.category_id ? "bg-[#20ac89]" : "bg-[#f0f5f2]"}`}
            >
              <Text
                className={
                  category === c.category_id
                    ? "font-semibold text-white"
                    : "text-[#65766c]"
                }
              >
                {c.category_name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      <Heading>Find your next favorite</Heading>
      <DataState
        skeleton="products"
        {...catalog}
        empty={!catalog.data?.rows.length}
        emptyText="No outfits are available in this category yet."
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
      <View className="rounded-xl bg-[#f4f8f5] p-4">
        <Text className="font-semibold text-[#365b48]">
          Good style. Better choices.
        </Text>
        <Text className="mt-1 text-sm leading-5 text-slate-500">
          Rent a look you love from a shop near you.
        </Text>
      </View>
    </Page>
  );
}
