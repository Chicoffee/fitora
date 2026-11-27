import { useCallback } from "react";
import { useLocalSearchParams } from "expo-router";
import { OwnerPage } from "../../../components/owner-ui";
import { OwnerItemForm } from "../../../components/owner-item-form";
import { DataState } from "../../../components/data-state";
import { useOwner } from "../../../state/owner";
import { useResource } from "../../../hooks/use-resource";
import { ownerRepository, catalogRepository } from "../../../repositories";
export default function ItemEditor() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const { shop } = useOwner();
  const shopId = shop.shop_id;
  const result = useResource(
    useCallback(
      async (signal: AbortSignal) => {
        const [item, categories] = await Promise.all([
          id === "new"
            ? Promise.resolve(null)
            : ownerRepository().item(shopId, id, signal),
          catalogRepository().categories(signal),
        ]);
        return { item, categories };
      },
      [shopId, id],
    ),
  );
  const data = result.data;
  const missing = !!data && id !== "new" && !data.item;
  if (data && !missing) {
    return (
      <OwnerItemForm key={id} item={data.item} categories={data.categories} />
    );
  }
  return (
    <OwnerPage title={id === "new" ? "Add item" : "Edit item"} back>
      <DataState
        skeleton="detail"
        {...result}
        empty={missing}
        emptyText="This item is not available to your shop."
      />
    </OwnerPage>
  );
}
