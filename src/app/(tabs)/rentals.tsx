import { Text, TextInput } from "../../components/typography";
import { useRentalUpdates } from "../../hooks/use-rental-updates";
import { Pressable, View } from "react-native";
import { useCallback, useEffect, useState } from "react";
import { router } from "expo-router";
import { Button, Note, Page } from "../../components/ui";
import { CatalogImage } from "../../components/catalog-image";
import { DataState, Pagination } from "../../components/data-state";
import { money } from "../../lib/format";
import { useAuth } from "../../state/auth";
import { rentalRepository } from "../../repositories";
import { statusLabel } from "../../repositories/shared";
import type { RentalFilter } from "../../repositories/rentals";
import { useResource } from "../../hooks/use-resource";
export default function Rentals() {
  const { session } = useAuth();
  const userId = session?.user.id ?? "";
  const [filter, setFilter] = useState<RentalFilter>("All");
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(query), 300);
    return () => clearTimeout(timer);
  }, [query]);
  const result = useResource(
    useCallback(
      (signal: AbortSignal) =>
        rentalRepository().list(userId, filter, page, signal, term),
      [userId, filter, page, term],
    ),
  );
  useRentalUpdates("customer_id", userId, result.retry);
  const waiting = query !== term;
  return (
    <Page title="My Rentals">
      <TextInput
        accessibilityLabel="Search rentals"
        placeholder="Search rentals..."
        value={query}
        onChangeText={(v) => {
          setQuery(v);
          setPage(0);
        }}
        className="rounded-xl bg-[#f1f5f2] p-4"
      />
      <View className="my-5 flex-row justify-between">
        {(["All", "Active", "Completed", "Cancelled"] as const).map((f) => (
          <Pressable
            key={f}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === f }}
            onPress={() => {
              setFilter(f);
              setPage(0);
            }}
            className={`border-b-2 px-2 py-3 ${filter === f ? "border-emerald-500" : "border-transparent"}`}
          >
            <Text
              className={
                filter === f
                  ? "font-semibold text-emerald-700"
                  : "text-slate-500"
              }
            >
              {f}
            </Text>
          </Pressable>
        ))}
      </View>
      <DataState
        {...result}
        loading={result.loading || waiting}
        empty={!result.data?.rows.length}
        emptyText={
          filter !== "All" || term
            ? "No rentals match this filter."
            : "No rentals yet. Your reservations will appear here."
        }
      />
      {!result.loading &&
        !result.error &&
        !waiting &&
        result.data?.rows.map((r) => (
          <Pressable
            key={r.rental_id}
            accessibilityRole="button"
            accessibilityLabel={`View rental ${r.reservation_reference}: ${r.lines.map((l) => l.name).join(", ") || "Rental items"}, ${statusLabel(r.rental_status)}`}
            onPress={() =>
              router.push({
                pathname: "/rental/[id]",
                params: { id: r.rental_id },
              })
            }
            className="mb-4 rounded-2xl border border-[#e3ebe5] p-4 active:bg-[#f3f8f4]"
          >
            <View className="flex-row gap-4">
              <CatalogImage
                uri={r.lines[0]?.imageUrl ?? null}
                label={r.lines[0]?.name ?? "Rental"}
                style={{ width: 70, height: 85, borderRadius: 10 }}
              />
              <View className="flex-1">
                <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                <Text className="font-bold" style={{ flex: 1, minWidth: 0 }}>
                  {r.lines.map((l) => l.name).join(", ") ||
                    "Rental items unavailable"}
                </Text>
                <Text style={{ maxWidth: "45%", textAlign: "right", fontSize: 12, color: "#047857" }}>
                  {statusLabel(r.rental_status)}
                </Text>
                </View>
                <Text className="mt-2 text-xs text-slate-500">
                  {r.reservation_reference}
                </Text>
                <Note>
                  {r.shop?.shop_name ?? "Shop unavailable"} ·{" "}
                  {money(r.total_amount)}
                </Note>
                <Text className="text-xs text-slate-500">
                  {r.rental_start_date} → {r.return_date}
                </Text>
              </View>
            </View>
          </Pressable>
        ))}
      <Pagination
        page={page}
        hasMore={result.data?.hasMore ?? false}
        loading={result.loading || waiting}
        onChange={setPage}
      />
      {!result.loading && !result.error && !result.data?.rows.length && (
        <Button
          title="Explore outfits"
          onPress={() => router.push("/(tabs)")}
        />
      )}
    </Page>
  );
}
