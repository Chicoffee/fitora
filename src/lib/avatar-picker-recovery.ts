import AsyncStorage from "@react-native-async-storage/async-storage";
import * as ImagePicker from "expo-image-picker";
import { saveAccountPhoto } from "./save-account-photo";

const key = "fitora.pending-avatar-picker";
const interrupted =
  "Photo selection was interrupted when Android reopened FITORA. Please choose your photo again.";
let recovery: { userId: string; promise: Promise<string | null> } | undefined;
let pickerInProgress = false;

export async function beginAvatarPicker(userId: string) {
  pickerInProgress = true;
  recovery = undefined;
  await AsyncStorage.setItem(
    key,
    JSON.stringify({ userId, startedAt: Date.now() }),
  );
}
export async function finishAvatarPicker() {
  pickerInProgress = false;
  await AsyncStorage.removeItem(key);
}
export function acknowledgeAvatarRecovery(userId: string) {
  if (recovery?.userId === userId) recovery = undefined;
}

// Called once after session restoration, even if Android reopened on Home.
// Cache the work so React effect remounts cannot upload the same result twice.
export function recoverAvatarPicker(
  userId: string,
  previousPath: string | null,
  save: (path: string) => Promise<void>,
): Promise<string | null> {
  // A normal picker promise owns this selection. Resume events must not
  // consume its pending result or clear its persisted recovery marker.
  if (pickerInProgress) return Promise.resolve(null);
  if (recovery?.userId === userId) return recovery.promise;
  const promise = (async () => {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    try {
      const intent: unknown = JSON.parse(raw);
      if (
        !intent ||
        typeof intent !== "object" ||
        !("userId" in intent) ||
        intent.userId !== userId ||
        !("startedAt" in intent) ||
        typeof intent.startedAt !== "number" ||
        Date.now() - intent.startedAt > 30 * 60 * 1000
      )
        return null;
      const result = await ImagePicker.getPendingResultAsync();
      if (!result) return interrupted;
      if ("code" in result)
        throw new Error(
          result.message || "Unable to recover the selected photo.",
        );
      if (result.canceled)
        return "Photo selection cancelled. Your previous photo was kept.";
      if (!result.assets[0]) return interrupted;
      await saveAccountPhoto(
        result.assets[0],
        "avatars",
        userId,
        previousPath,
        save,
      );
      return "Profile photo saved.";
    } catch (e) {
      return e instanceof Error
        ? e.message
        : "Unable to recover your photo. Please choose it again.";
    } finally {
      await finishAvatarPicker();
    }
  })();
  recovery = { userId, promise };
  return promise;
}
