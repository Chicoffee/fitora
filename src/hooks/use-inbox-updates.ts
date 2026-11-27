import { useCallback } from "react";
import { useFocusEffect } from "expo-router";
import { authClient } from "../lib/supabase";
export function useInboxUpdates(userId: string, refresh: () => void) {
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      const client = authClient();
      const channel = client
        .channel("inbox-screen:" + userId)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: "recipient_id=eq." + userId,
          },
          refresh,
        )
        .on("system", {}, (event) => {
          if (event.status === "ok") refresh();
        })
        .subscribe();
      return () => {
        void client.removeChannel(channel);
      };
    }, [userId, refresh]),
  );
}
