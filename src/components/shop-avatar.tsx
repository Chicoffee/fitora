import { useCallback, useState } from "react";
import { Image, View } from "react-native";
import { mediaRepository } from "../repositories";
import { useResource } from "../hooks/use-resource";
import { Icon } from "./ui";

export function ShopAvatar({
  path,
  name,
  size = 80,
}: {
  path: string | null;
  name: string;
  size?: number;
}) {
  const photo = useResource(
    useCallback(() => mediaRepository().url("shop-images", path), [path]),
  );
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: "hidden",
        backgroundColor: "#edf3ef",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {photo.data && photo.data !== failed ? (
        <Image
          source={{ uri: photo.data }}
          accessibilityLabel={name + " logo"}
          resizeMode="cover"
          style={{ width: size, height: size }}
          onError={() => setFailed(photo.data)}
        />
      ) : (
        <Icon name="storefront-outline" size={size * 0.42} color="#799286" />
      )}
    </View>
  );
}
