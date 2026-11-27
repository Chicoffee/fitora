import { AccountProfile } from "../../../components/account-profile";
import { useCallback } from "react";
import { DataState } from "../../../components/data-state";
import { useResource } from "../../../hooks/use-resource";
import { ownerRepository } from "../../../repositories";
import { useOwner } from "../../../state/owner";
export default function OwnerProfile() {
  const { shop } = useOwner();
  const count = useResource(
    useCallback(
      (signal: AbortSignal) =>
        ownerRepository().listedItemCount(shop.shop_id, signal),
      [shop.shop_id],
    ),
  );
  return (
    <AccountProfile
      mode="shop_owner"
      shop={shop}
      stats={[
        ["—", "Followers"],
        // Temporary display default until shop ratings are implemented.
        ["5 ★", "Shop rating"],
        [count.loading ? "…" : (count.data ?? "—"), "Items listed"],
      ]}
      links={[
        ["Edit shop profile", "/owner/shop-profile"],
        ["Reports", "/owner/reports"],
        ["Transactions", "/owner/transactions"],
        ["Reviews", "/owner/reviews"],
        ["Settings", "/owner/settings"],
        ["Notifications", "/owner/notifications"],
        ["Help & support", "/owner/help"],
        [
          "About Fitora",
          { pathname: "/account", params: { section: "About Fitora" } },
        ],
      ]}
    >
      <DataState loading={false} error={count.error} retry={count.retry} />
    </AccountProfile>
  );
}
