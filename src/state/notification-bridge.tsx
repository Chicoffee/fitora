import { useEffect } from "react";
import { AppState } from "react-native";
import { router } from "expo-router";
import { useAuth } from "./auth";
import { authClient } from "../lib/supabase";
import { supportingRepository } from "../repositories";
import {
  localAlertsEnabled,
  observeNotificationTaps,
  setNotificationUser,
  showLocalUpdate,
  syncLocalReminders,
} from "../lib/local-notifications";
export async function syncDeviceReminders(userId: string, role: string) {
  if (!(await localAlertsEnabled(userId))) return;
  const repo = supportingRepository();
  const customerRentals = await repo.reminderRentals(userId, "customer");
  const shopRentals =
    role === "shop_owner"
      ? await repo.reminderRentals(userId, "shop_owner")
      : [];
  const personalIds = new Set(customerRentals.map((r) => r.rental_id));
  await syncLocalReminders(userId, false, [
    ...customerRentals.map((r) => ({ ...r, owner: false })),
    ...shopRentals
      .filter((r) => !personalIds.has(r.rental_id))
      .map((r) => ({ ...r, owner: true })),
  ]);
}
export function NotificationBridge() {
  const { session, profile } = useAuth();
  const id =
    profile?.account_status === "active" ? session?.user.id : undefined;
  const role = profile?.role;
  useEffect(() => {
    setNotificationUser(id ?? null);
    if (!id || !role || role === "admin") return;
    const client = authClient();
    let alive = true;
    const sync = () => {
      if (alive) void syncDeviceReminders(id, role).catch(() => {});
    };
    sync();
    const filter = role === "customer" ? "customer_id=eq." + id : undefined;
    const channel = client
      .channel("device-updates:" + id)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: "recipient_id=eq." + id,
        },
        (payload) => {
          const n = payload.new;
          if (
            n.recipient_id === id &&
            typeof n.notification_id === "string" &&
            typeof n.rental_id === "string" &&
            typeof n.title === "string"
          )
            void showLocalUpdate(
              id,
              n.notification_id,
              n.rental_id,
              n.title,
            ).catch(() => {});
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "rentals",
          ...(filter ? { filter } : {}),
        },
        sync,
      )
      .on("system", {}, (event) => {
        if (event.status === "ok") sync();
      })
      .subscribe();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") sync();
    });
    const stopTaps = observeNotificationTaps(id, (rentalId) => {
      void supportingRepository()
        .notificationRental(rentalId)
        .then((rental) => {
          if (!alive) return;
          if (rental?.customer_id === id)
            router.push({ pathname: "/rental/[id]", params: { id: rentalId } });
          else if (role === "shop_owner") router.push("/owner/notifications");
        })
        .catch(() => {
          if (alive)
            router.push(
              role === "shop_owner"
                ? "/owner/notifications"
                : {
                    pathname: "/account",
                    params: { section: "Notifications" },
                  },
            );
        });
    });
    return () => {
      alive = false;
      listener.remove();
      stopTaps();
      void client.removeChannel(channel);
      setNotificationUser(null);
    };
  }, [id, role]);
  return null;
}
