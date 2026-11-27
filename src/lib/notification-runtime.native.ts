import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

type NotificationsModule = typeof import("expo-notifications");
let cached: NotificationsModule | null | undefined;

// The public barrel eagerly imports these native modules, including
// Android topic subscriptions. Check before evaluating it in older runtimes.
export function notificationRuntime(): NotificationsModule | null {
  if (cached !== undefined) return cached;
  const modules = [
    "ExpoBackgroundNotificationTasksModule",
    "ExpoBadgeModule",
    "ExpoNotificationCategoriesModule",
    "ExpoNotificationChannelGroupManager",
    "ExpoNotificationChannelManager",
    "ExpoNotificationPermissionsModule",
    "ExpoNotificationPresenter",
    "ExpoNotificationScheduler",
    "ExpoNotificationsEmitter",
    "ExpoNotificationsHandlerModule",
    "ExpoPushTokenManager",
    "NotificationsServerRegistrationModule",
    ...(Platform.OS === "android" ? ["ExpoTopicSubscriptionModule"] : []),
  ];
  try {
    if (modules.some((name) => !requireOptionalNativeModule(name))) {
      cached = null;
      return null;
    }
    // Deliberately deferred: a static import crashes before the guard can run.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const notifications: NotificationsModule = require("expo-notifications");
    notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: false,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
    cached = notifications;
  } catch {
    cached = null;
  }
  return cached;
}

export const notificationRuntimeMessage =
  "Device alerts are unavailable in this app runtime. Update Expo Go to a compatible SDK 58 version, or rebuild your FITORA development app with notifications included. Your in-app inbox still works.";
