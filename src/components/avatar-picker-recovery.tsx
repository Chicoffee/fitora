import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";
import { router, useRootNavigationState } from "expo-router";
import { useAuth } from "../state/auth";
import {
  acknowledgeAvatarRecovery,
  recoverAvatarPicker,
} from "../lib/avatar-picker-recovery";

export function AvatarPickerRecovery() {
  const { profile, updateAvatar } = useAuth();
  const id = profile?.id;
  const navigation = useRootNavigationState();
  const path = useRef(profile?.profile_image_path ?? null);
  useEffect(() => {
    path.current = profile?.profile_image_path ?? null;
  }, [profile?.profile_image_path]);
  useEffect(() => {
    if (Platform.OS !== "android" || !id || !navigation?.key) return;
    let active = true;
    let running = false;
    const restore = () => {
      if (running) return;
      running = true;
      void recoverAvatarPicker(id, path.current, updateAvatar)
        .then((message) => {
          if (!active) return;
          acknowledgeAvatarRecovery(id);
          if (message)
            router.replace({
              pathname: "/edit-profile",
              params: { photoMessage: message },
            });
        })
        .catch(() => {
          if (active)
            router.replace({
              pathname: "/edit-profile",
              params: {
                photoMessage:
                  "Unable to restore your photo selection. Please choose it again.",
              },
            });
        })
        .finally(() => {
          running = false;
        });
    };
    restore();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") restore();
    });
    return () => {
      active = false;
      listener.remove();
    };
  }, [id, navigation?.key, updateAvatar]);
  return null;
}
