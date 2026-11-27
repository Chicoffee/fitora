import { Text } from "./typography";
import { useCallback, useState } from "react";
import { Image, Platform, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { saveAccountPhoto } from "../lib/save-account-photo";
import {
  beginAvatarPicker,
  finishAvatarPicker,
} from "../lib/avatar-picker-recovery";
import { Button, Icon, Note } from "./ui";
import { useResource } from "../hooks/use-resource";
import { mediaRepository } from "../repositories";
import type { PhotoBucket } from "../repositories/media";
export function AccountPhoto({
  bucket,
  folder,
  path,
  label,
  onSave,
  compact = false,
  preview = "default",
}: {
  bucket: PhotoBucket;
  folder: string;
  path: string | null;
  label: string;
  onSave?: (path: string) => Promise<void>;
  compact?: boolean;
  preview?: "default" | "avatar";
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const photo = useResource(
    useCallback(() => mediaRepository().url(bucket, path), [bucket, path]),
  );
  const [message, setMessage] = useState("");
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imageAvailable = photo.data !== failedUrl ? photo.data : null;
  const avatarPreview = preview === "avatar";
  async function choose() {
    if (!onSave || busy) return;
    const recoverable = bucket === "avatars" && Platform.OS === "android";
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (recoverable) await beginAvatarPicker(folder);
      const selected = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.8,
        exif: false,
      });
      if (selected.canceled) return;
      await saveAccountPhoto(selected.assets[0], bucket, folder, path, onSave);
      setMessage("Photo saved.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save photo.");
    } finally {
      if (recoverable) await finishAvatarPicker().catch(() => {});
      setBusy(false);
    }
  }
  return (
    <View className={compact ? "" : "my-3 gap-3"}>
      {imageAvailable ? (
        <Image
          source={{ uri: imageAvailable }}
          onError={() => setFailedUrl(photo.data)}
          accessibilityLabel={label}
          resizeMode="cover"
          style={{
            width: avatarPreview ? 112 : bucket === "avatars" ? 88 : "100%",
            height: avatarPreview ? 112 : bucket === "avatars" ? 88 : 160,
            borderRadius: avatarPreview ? 56 : compact ? 44 : 16,
            alignSelf: avatarPreview ? "center" : undefined,
          }}
        />
      ) : bucket === "avatars" || avatarPreview ? (
        <View
          style={{
            width: avatarPreview ? 112 : 88,
            height: avatarPreview ? 112 : 88,
            borderRadius: avatarPreview ? 56 : 44,
            alignSelf: avatarPreview ? "center" : undefined,
            backgroundColor: "#e9f5ee",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon
            name={
              bucket === "shop-images" ? "storefront-outline" : "person-outline"
            }
            size={avatarPreview ? 42 : 32}
          />
        </View>
      ) : null}
      {!compact &&
        (!!photo.error || (!!photo.data && failedUrl === photo.data)) && (
          <Note>
            Photo could not be displayed. Please choose the photo again.
          </Note>
        )}
      {!!error && (
        <Text accessibilityRole="alert" className="text-red-700">
          {error}
        </Text>
      )}
      {!!message && <Note>{message}</Note>}
      {onSave && (
        <Button
          title={busy ? "Uploading…" : "Change " + label.toLowerCase()}
          outline
          disabled={busy}
          onPress={() => {
            void choose();
          }}
        />
      )}
    </View>
  );
}
