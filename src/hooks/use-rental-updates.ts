import { useCallback } from "react";
import { useFocusEffect } from "expo-router";
import { AppState } from "react-native";
import { authClient } from "../lib/supabase";

export function useRentalUpdates(
  field: "shop_id" | "customer_id" | "rental_id",
  id: string,
  refresh: () => void,
) {
  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      const client = authClient();
      const channel = client
        .channel(`rentals:${field}:${id}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "rentals",
            filter: `${field}=eq.${id}`,
          },
          refresh,
        )
        .on("system", {}, (event) => {
          if (event.status === "ok") refresh();
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") refresh();
        });
      const listener = AppState.addEventListener("change", (state) => {
        if (state === "active") refresh();
      });
      return () => {
        listener.remove();
        void client.removeChannel(channel);
      };
    }, [field, id, refresh]),
  );
}
