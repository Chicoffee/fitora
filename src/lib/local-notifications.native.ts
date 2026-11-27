import type { NotificationResponse } from "expo-notifications";
import {
  notificationRuntime,
  notificationRuntimeMessage,
} from "./notification-runtime.native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { reminderPlan, type ReminderRental } from "./reminder-plan";
let currentUser: string | null | undefined = undefined;
let queue: Promise<void> = Promise.resolve();
const preference = (id: string) => "fitora.device-alerts." + id;
function serialize(work: () => Promise<void>) {
  const result = queue.catch(() => {}).then(work);
  queue = result.catch(() => {});
  return result;
}
async function clearScheduled() {
  const Notifications = notificationRuntime();
  if (!Notifications) return;
  const rows = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of rows)
    if (n.identifier.startsWith("fitora:"))
      await Notifications.cancelScheduledNotificationAsync(n.identifier);
}
async function allowed(userId: string) {
  const Notifications = notificationRuntime();
  if (!Notifications) return false;
  if (
    currentUser !== userId ||
    (await AsyncStorage.getItem(preference(userId))) !== "enabled"
  )
    return false;
  const permission = await Notifications.getPermissionsAsync();
  return (
    currentUser === userId &&
    (permission.granted ||
      permission.ios?.status ===
        Notifications.IosAuthorizationStatus.PROVISIONAL)
  );
}
export async function localAlertsEnabled(userId: string): Promise<boolean> {
  return allowed(userId);
}
export function setNotificationUser(userId: string | null) {
  if (currentUser === userId) return;
  currentUser = userId;
  const Notifications = notificationRuntime();
  if (!Notifications) return;
  void serialize(async () => {
    await clearScheduled();
    await Notifications.dismissAllNotificationsAsync();
  });
}
export async function enableLocalAlerts(userId: string) {
  const Notifications = notificationRuntime();
  if (!Notifications) throw new Error(notificationRuntimeMessage);
  if (currentUser !== userId) throw new Error("Please sign in again.");
  if (Platform.OS === "android")
    await Notifications.setNotificationChannelAsync("rentals", {
      name: "Rental updates",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  const permission = await Notifications.requestPermissionsAsync();
  if (
    !permission.granted &&
    permission.ios?.status !== Notifications.IosAuthorizationStatus.PROVISIONAL
  )
    throw new Error(
      "Notification permission was not granted. You can enable it in device settings.",
    );
  await AsyncStorage.setItem(preference(userId), "enabled");
}
export async function disableLocalAlerts(userId: string) {
  await AsyncStorage.removeItem(preference(userId));
  const Notifications = notificationRuntime();
  if (!Notifications) return;
  await serialize(async () => {
    if (currentUser === userId) {
      await clearScheduled();
      await Notifications.dismissAllNotificationsAsync();
    }
  });
}
export async function syncLocalReminders(
  userId: string,
  owner: boolean,
  rentals: ReminderRental[],
) {
  await serialize(async () => {
    const Notifications = notificationRuntime();
    if (!Notifications || !(await allowed(userId))) return;
    await clearScheduled();
    for (const n of reminderPlan(rentals, owner)) {
      if (currentUser !== userId) return;
      await Notifications.scheduleNotificationAsync({
        identifier: "fitora:" + userId + ":" + n.id,
        content: {
          title: n.title,
          body: "If this rental is still active, check its return date in FITORA.",
          data: { userId, rentalId: n.rentalId },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(n.date),
          channelId: "rentals",
        },
      });
    }
  });
}
export async function showLocalUpdate(
  userId: string,
  notificationId: string,
  rentalId: string,
  title: string,
) {
  await serialize(async () => {
    const Notifications = notificationRuntime();
    if (!Notifications || !(await allowed(userId))) return;
    await Notifications.scheduleNotificationAsync({
      identifier: "fitora:event:" + notificationId,
      content: {
        title,
        body: "Open FITORA to view your rental update.",
        data: { userId, rentalId },
      },
      trigger: { channelId: "rentals" },
    });
  });
}
export function observeNotificationTaps(
  userId: string,
  callback: (rentalId: string) => void,
) {
  const Notifications = notificationRuntime();
  if (!Notifications) return () => {};
  let active = true;
  const respond = (response: NotificationResponse | null) => {
    const data = response?.notification.request.content.data;
    if (
      active &&
      currentUser === userId &&
      data?.userId === userId &&
      typeof data.rentalId === "string" &&
      /^[0-9a-f-]{36}$/.test(data.rentalId)
    ) {
      callback(data.rentalId);
      void Notifications.clearLastNotificationResponseAsync().catch(() => {});
    }
  };
  void Notifications.getLastNotificationResponseAsync()
    .then(respond)
    .catch(() => {});
  const listener =
    Notifications.addNotificationResponseReceivedListener(respond);
  return () => {
    active = false;
    listener.remove();
  };
}
