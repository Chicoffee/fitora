import { useCallback, useState } from "react";
import { ProductGrid } from "./ui";
import { DataState, Pagination } from "./data-state";
import { useStore } from "../state/store";
import { catalogRepository } from "../repositories";
import { useResource } from "../hooks/use-resource";
import { useFocusEffect } from "expo-router";
export function SavedOutfits() {
  const { favorites, favoritesLoading, favoritesError, refreshFavorites } =
    useStore();
  useFocusEffect(
    useCallback(() => {
      refreshFavorites();
    }, [refreshFavorites]),
  );
  const [page, setPage] = useState(0);
  const result = useResource(
    useCallback(
      (signal: AbortSignal) =>
        catalogRepository().list({ ids: favorites, page }, signal),
      [favorites, page],
    ),
  );
  return (
    <>
      <DataState skeleton="products"
        {...result}
        loading={favoritesLoading || result.loading}
        error={favoritesError || result.error}
        retry={() => {
          refreshFavorites();
          result.retry();
        }}
        empty={!result.data?.rows.length}
        emptyText="No saved outfits available. Tap a heart to save an outfit to your account."
      />
      {!result.loading && !result.error && (
        <ProductGrid products={result.data?.rows ?? []} />
      )}
      <Pagination
        page={page}
        hasMore={result.data?.hasMore ?? false}
        loading={result.loading}
        onChange={setPage}
      />
    </>
  );
}
