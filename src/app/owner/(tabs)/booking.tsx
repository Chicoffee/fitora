import { Text } from "../../../components/typography";
import { useRentalUpdates } from "../../../hooks/use-rental-updates";
import { useCallback, useState } from "react";
import { ScrollView, Pressable } from "react-native";
import { OwnerPage, OwnerBookingCard } from "../../../components/owner-ui";
import { Field } from "../../../components/ui";
import { DataState, Pagination } from "../../../components/data-state";
import { useOwner } from "../../../state/owner";
import { useResource } from "../../../hooks/use-resource";
import { ownerRepository } from "../../../repositories";
import { bookingFilters, type OwnerFilter } from "../../../repositories/owner";
export default function Bookings() {
  const { shop } = useOwner();
  const id = shop.shop_id;
  const [filter, setFilter] = useState<OwnerFilter>("All");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const result = useResource(
    useCallback(
      (signal: AbortSignal) =>
        ownerRepository().bookings(id, filter, page, search, signal),
      [id, filter, page, search],
    ),
  );
  useRentalUpdates("shop_id", id, result.retry);
  return (
    <OwnerPage title="Booking">
      <Field
        label="Search booking reference"
        value={search}
        onChangeText={(s) => {
          setSearch(s);
          setPage(0);
        }}
        placeholder="FT-…"
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="mb-5"
      >
        {bookingFilters.map((f) => (
          <Pressable
            key={f}
            accessibilityRole="button"
            onPress={() => {
              setFilter(f);
              setPage(0);
            }}
            className={
              "mr-2 rounded-full px-4 py-3 " +
              (filter === f ? "bg-[#20ac89]" : "bg-[#f0f6f3]")
            }
          >
            <Text className={filter === f ? "text-white" : "text-slate-600"}>
              {f}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <DataState
        {...result}
        empty={!result.data?.rows.length}
        emptyText="No bookings match this filter."
      />
      {result.data?.rows.map((r) => (
        <OwnerBookingCard key={r.rental_id} booking={r} />
      ))}
      <Pagination
        page={page}
        hasMore={result.data?.hasMore ?? false}
        loading={result.loading}
        onChange={setPage}
      />
    </OwnerPage>
  );
}
