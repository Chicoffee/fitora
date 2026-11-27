import { Text } from "../../../components/typography";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { OwnerPage } from "../../../components/owner-ui";
import { Field, Button, Icon, Note } from "../../../components/ui";
import { CatalogImage } from "../../../components/catalog-image";
import { RentalDetailSheet } from "../../../components/rental-detail-sheet";
import { DataState, Pagination } from "../../../components/data-state";
import { useOwner } from "../../../state/owner";
import { useResource } from "../../../hooks/use-resource";
import { ownerRepository } from "../../../repositories";
import { money } from "../../../lib/format";
import { statusLabel } from "../../../repositories/shared";
export default function Inventory() {
  const { shop } = useOwner();
  const id = shop.shop_id;
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [removeError, setRemoveError] = useState("");
  const [notice, setNotice] = useState("");
  const result = useResource(
    useCallback(
      (signal: AbortSignal) =>
        ownerRepository().inventory(id, search, page, signal),
      [id, search, page],
    ),
  );
  async function removeItem() {
    if (!removing || busy) return;
    setBusy(true);
    setRemoveError("");
    try {
      const outcome = await ownerRepository().removeItem(id, removing.id);
      setRemoving(null);
      setNotice(
        outcome === "archived"
          ? "Item removed. Its rental history has been preserved."
          : "Item permanently deleted.",
      );
      if (page > 0) setPage(0);
      else result.retry();
    } catch (error) {
      setRemoveError(
        error instanceof Error
          ? error.message
          : "Unable to remove item. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <View className="flex-1 bg-white">
      <OwnerPage title="Inventory">
        <Field
          label="Search inventory"
          value={search}
          onChangeText={(s) => {
            setSearch(s);
            setPage(0);
          }}
          placeholder="Search item names…"
        />
        {!!notice && (
          <Text
            accessibilityLiveRegion="polite"
            className="mb-4 text-[#087f62]"
          >
            {notice}
          </Text>
        )}
        <DataState
          {...result}
          empty={!result.data?.rows.length}
          emptyText="No inventory items found."
        />
        {result.data?.rows.map((i) => (
          <View
            key={i.item_id}
            className="mb-4 rounded-2xl border border-[#e3ebe5] p-4"
          >
            <View className="mb-3 flex-row gap-4">
              <CatalogImage
                uri={i.imageUrl}
                label={i.item_name}
                style={{ width: 85, height: 110, borderRadius: 12 }}
              />
              <View className="flex-1">
                <Text className="text-lg font-bold text-[#20392e]">
                  {i.item_name}
                </Text>
                <Text className="mt-2 font-semibold">
                  {money(i.rental_price)} / day
                </Text>
                <Note>
                  Sizes:{" "}
                  {i.variants
                    .filter((v) => v.status !== "archived")
                    .map((v) => v.size)
                    .join(", ") || "None"}
                  {"\n"}
                  {statusLabel(i.status)} ·{" "}
                  {i.variants
                    .filter((v) => v.status === "available")
                    .reduce((s, v) => s + v.quantity, 0)}{" "}
                  units
                </Note>
              </View>
            </View>
            <View className="flex-row gap-3">
              <View className="min-w-0 flex-1">
                <Button
                  title="Remove"
                  accessibilityLabel={"Remove " + i.item_name}
                  outline
                  danger
                  disabled={busy || shop.shop_status === "suspended"}
                  onPress={() => {
                    setRemoveError("");
                    setRemoving({ id: i.item_id, name: i.item_name });
                  }}
                />
              </View>
              <View className="min-w-0 flex-1">
                <Button
                  title="Edit"
                  accessibilityLabel={"Edit " + i.item_name}
                  outline
                  disabled={shop.shop_status === "suspended"}
                  onPress={() =>
                    router.push({
                      pathname: "/owner/item/[id]",
                      params: { id: i.item_id },
                    })
                  }
                />
              </View>
            </View>
          </View>
        ))}
        <Pagination
          page={page}
          hasMore={result.data?.hasMore ?? false}
          loading={result.loading}
          onChange={setPage}
        />
        <View style={{ height: 84 }} />
        <RentalDetailSheet
          title="Remove inventory item"
          visible={!!removing}
          onClose={() => {
            if (!busy) setRemoving(null);
          }}
        >
          <View style={{ gap: 12 }}>
            <Note>
              Remove {removing?.name} from your inventory? Items without rental
              history will be permanently deleted. Items with past rentals will
              be archived to preserve those records. Unfinished bookings must be
              resolved first.
            </Note>
            {!!removeError && (
              <Text accessibilityRole="alert" className="text-red-700">
                {removeError}
              </Text>
            )}
            <Button
              title={busy ? "Removing…" : "Remove item"}
              disabled={busy}
              onPress={() => {
                void removeItem();
              }}
            />
            <Button
              title="Keep item"
              outline
              disabled={busy}
              onPress={() => setRemoving(null)}
            />
          </View>
        </RentalDetailSheet>
      </OwnerPage>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add item"
        accessibilityState={{ disabled: shop.shop_status === "suspended" }}
        disabled={shop.shop_status === "suspended"}
        onPress={() => router.push("/owner/item/new")}
        className={
          "absolute bottom-5 right-5 min-h-14 flex-row items-center justify-center gap-2 rounded-full px-5 py-4 " +
          (shop.shop_status === "suspended" ? "bg-gray-200" : "bg-[#20ac89]")
        }
        style={{
          elevation: 5,
          shadowColor: "#20392e",
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: 0.18,
          shadowRadius: 6,
        }}
      >
        <Icon
          name="add"
          color={shop.shop_status === "suspended" ? "#708178" : "white"}
        />
        <Text
          className={
            "font-semibold " +
            (shop.shop_status === "suspended" ? "text-gray-500" : "text-white")
          }
        >
          Add item
        </Text>
      </Pressable>
    </View>
  );
}
