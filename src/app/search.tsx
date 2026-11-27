import { Text } from "../components/typography";
import { useCallback, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Heading, Page, ProductGrid, SearchBar } from "../components/ui";
import { DataState, Pagination } from "../components/data-state";
import { catalogRepository } from "../repositories";
import { useResource } from "../hooks/use-resource";
export default function Search() {
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(query), 300);
    return () => clearTimeout(timer);
  }, [query]);
  const results = useResource(
    useCallback(
      (signal: AbortSignal) =>
        catalogRepository().list({ query: term, page }, signal),
      [term, page],
    ),
  );
  const change = (value: string) => {
    setQuery(value);
    setPage(0);
  };
  const waiting = query !== term;
  return (
    <Page title="Search" back>
      <SearchBar value={query} onChangeText={change} />
      {!query && (
        <>
          <Heading>Search suggestions</Heading>
          <View className="mb-4 flex-row gap-2">
            {["Pink", "Formal", "Dress"].map((s) => (
              <Pressable
                key={s}
                onPress={() => change(s)}
                className="rounded-full bg-[#eaf5ef] px-4 py-3"
              >
                <Text className="text-emerald-800">{s}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
      <Heading>{query ? "Search results" : "You might like"}</Heading>
      <DataState skeleton="products"
        {...results}
        loading={results.loading || waiting}
        empty={!results.data?.rows.length}
        emptyText="No outfits found. Try another name or category."
      />
      {!results.loading && !results.error && !waiting && (
        <ProductGrid products={results.data?.rows ?? []} />
      )}
      <Pagination
        page={page}
        hasMore={results.data?.hasMore ?? false}
        loading={results.loading || waiting}
        onChange={setPage}
      />
    </Page>
  );
}
