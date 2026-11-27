import { Text } from "../../../components/typography";
import { useRentalUpdates } from "../../../hooks/use-rental-updates";
import { useCallback } from "react";
import { View } from "react-native";
import { OwnerPage, OwnerBookingCard } from "../../../components/owner-ui";
import { Heading, Note } from "../../../components/ui";
import { DataState } from "../../../components/data-state";
import { ShopSelector, useOwner } from "../../../state/owner";
import { useResource } from "../../../hooks/use-resource";
import { ownerRepository } from "../../../repositories";
export default function Dashboard() {
  const { shop } = useOwner();
  const id = shop.shop_id;
  const result = useResource(
    useCallback(
      async (signal: AbortSignal) => {
        const repo = ownerRepository();
        const [stats, recent] = await Promise.all([
          repo.dashboard(id, signal),
          repo.bookings(id, "All", 0, "", signal),
        ]);
        return { stats, recent: recent.rows.slice(0, 5) };
      },
      [id],
    ),
  );
  useRentalUpdates("shop_id", id, result.retry);
  const d = result.data;
  return (
    <OwnerPage title="Dashboard">
      <ShopSelector />
      <DataState skeleton="dashboard" {...result} empty={false} />
      {d && (
        <>
          <View className="flex-row flex-wrap justify-between gap-y-3">
            {[
              ["Total bookings", d.stats.total_bookings],
              ["Active rentals", d.stats.active_rentals],
              ["Items to return", d.stats.to_return],
              ["Items to pick up", d.stats.to_pick_up],
            ].map(([label, value]) => (
              <View
                key={label}
                style={{ width: "48%" }}
                className="rounded-2xl border border-[#e3ebe5] p-4"
              >
                <Text className="text-3xl font-bold text-[#20392e]">
                  {value}
                </Text>
                <Text className="mt-2 text-xs text-slate-500">{label}</Text>
              </View>
            ))}
          </View>
          <Heading>Recent activity</Heading>
          <Note>Latest reservations for this shop.</Note>
          {d.recent.map((r) => (
            <OwnerBookingCard key={r.rental_id} booking={r} />
          ))}
          {!d.recent.length && (
            <Note>No bookings yet. New reservations will appear here.</Note>
          )}
        </>
      )}
    </OwnerPage>
  );
}
