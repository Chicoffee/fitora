import { Text } from "./typography";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Button, Heading, Note } from "./ui";
import { DataState, Pagination } from "./data-state";
import { useAuth } from "../state/auth";
import { useResource } from "../hooks/use-resource";
import { supportingRepository } from "../repositories";
import { useInboxUpdates } from "../hooks/use-inbox-updates";
import {
  enableLocalAlerts,
  disableLocalAlerts,
} from "../lib/local-notifications";
import { syncDeviceReminders } from "../state/notification-bridge";
export function Inbox({ owner = false }: { owner?: boolean }) {
  const { session, profile } = useAuth();
  const userId = session?.user.id ?? "";
  const [page, setPage] = useState(0),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const result = useResource(
    useCallback(
      (signal: AbortSignal) =>
        supportingRepository().notifications(userId, page, signal),
      [userId, page],
    ),
  );
  useInboxUpdates(userId, result.retry);
  async function enable() {
    setBusy(true);
    try {
      await enableLocalAlerts(userId);
      await syncDeviceReminders(userId, profile?.role ?? "customer");
      setMessage("Local alerts and reminders enabled on this device.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to enable alerts.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading>{owner ? "Shop & personal rental updates" : "Rental updates"}</Heading>
      <Note>
        Your inbox is saved to your account. Local alerts work on Android/iOS
        after permission is granted. Background push delivery is not configured.
      </Note>
      <View className="mb-4 gap-3">
        <Button
          title="Enable device alerts"
          disabled={busy}
          onPress={() => {
            void enable();
          }}
        />
        <Button
          title="Disable device alerts"
          outline
          disabled={busy}
          onPress={() => {
            void disableLocalAlerts(userId)
              .then(() =>
                setMessage(
                  "Device alerts disabled. Your inbox remains available.",
                ),
              )
              .catch(() => setMessage("Unable to update device settings."));
          }}
        />
      </View>
      {!!message && (
        <Text accessibilityRole="alert" className="mb-4 text-slate-600">
          {message}
        </Text>
      )}
      <DataState
        {...result}
        empty={!result.data?.rows.length}
        emptyText="No notifications yet."
      />
      {result.data?.rows.map((n) => (
        <View
          key={n.notification_id}
          className={
            "mb-3 rounded-xl border border-[#e3ebe5] p-4 " +
            (n.read_at ? "bg-white" : "bg-[#e9f7f0]")
          }
        >
          <Text className="font-bold text-[#20392e]">
            {n.title}
            {!n.read_at ? " · New" : ""}
          </Text>
          <Note>{n.body}</Note>
          <Text className="mb-3 text-xs text-slate-500">
            {new Date(n.created_at).toLocaleString("en-PH")}
          </Text>
          {!n.read_at && (
            <Button
              title="Mark as read"
              outline
              onPress={() => {
                void supportingRepository()
                  .markRead(userId, n.notification_id)
                  .then(result.retry)
                  .catch((e) => setMessage(e.message));
              }}
            />
          )}
          {n.rental?.customer_id === userId && (
            <View className="mt-2">
              <Button
                title="View rental"
                onPress={() =>
                  router.push({
                    pathname: "/rental/[id]",
                    params: { id: n.rental_id },
                  })
                }
              />
            </View>
          )}
          {n.rental?.customer_id !== userId && (
            <Note>
              Open Booking for this reservation. Select its shop if you manage
              more than one.
            </Note>
          )}
        </View>
      ))}
      <Pagination
        page={page}
        hasMore={result.data?.hasMore ?? false}
        loading={result.loading}
        onChange={setPage}
      />
    </>
  );
}
