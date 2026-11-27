import { useCallback } from "react";
import type { Href } from "expo-router";
import { AccountProfile } from "../../components/account-profile";
import { useStore } from "../../state/store";
import { useAuth } from "../../state/auth";
import { useResource } from "../../hooks/use-resource";
import { rentalRepository } from "../../repositories";
import { DataState } from "../../components/data-state";
export default function Profile() {
  const { favorites } = useStore();
  const { session, profile } = useAuth();
  const userId = session?.user.id ?? "";
  const count = useResource(
    useCallback(
      (signal: AbortSignal) => rentalRepository().count(userId, signal),
      [userId],
    ),
  );
  const links: [string, Href][] = [
    ["Edit profile", "/edit-profile"],
    ["My Rentals", "/(tabs)/rentals"],
    ...(profile?.role === "customer"
      ? [["Start a business", "/start-business"] as [string, Href]]
      : []),
    ...[
      "Favorites",
      "Addresses",
      "Payment methods",
      "Reviews",
      "Notifications",
      "Settings",
      "Help & support",
      "About Fitora",
    ].map((label): [string, Href] => [
      label,
      { pathname: "/account", params: { section: label } },
    ]),
  ];
  return (
    <AccountProfile
      stats={[
        [count.loading ? "…" : (count.data ?? "—"), "Rentals"],
        [favorites.length, "Favorites"],
        ["—", "Following"],
      ]}
      links={links}
    >
      <DataState loading={false} error={count.error} retry={count.retry} />
    </AccountProfile>
  );
}
