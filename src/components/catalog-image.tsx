import { Text } from "./typography";
import { useState } from "react";
import { Image, View, type StyleProp, type ViewStyle, type ImageSourcePropType, type ImageResizeMode } from "react-native";
// Transitional media only: these are the supplied assets for the exact seeded DB paths.
// Every other image must resolve from Storage or display the neutral placeholder.
const seedPhotos: Record<string, ImageSourcePropType> = {
  "development/pink-flower-dress.png": require("../../assets/dress.png"),
  "development/formal-tuxedo.png": require("../../assets/tuxedo.png"),
};
export function CatalogImage({
  uri,
  label,
  style,
  resizeMode = "cover",
}: {
  uri: string | null;
  label: string;
  style: StyleProp<ViewStyle>;
  resizeMode?: ImageResizeMode;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const path = uri?.split("/storage/v1/object/public/item-images/")[1] ?? "";
  const source = uri && failed !== uri ? { uri } : seedPhotos[path];
  return (
    <View style={[{ overflow: "hidden", backgroundColor: "#edf3ef" }, style]}>
      {source ? (
        <Image
          source={source}
          accessibilityLabel={label}
          style={{ width: "100%", height: "100%" }}
          resizeMode={resizeMode}
          onError={() => setFailed(uri)}
        />
      ) : (
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            padding: 8,
          }}
        >
          <Text className="text-center text-xs text-slate-500">
            Photo unavailable
          </Text>
        </View>
      )}
    </View>
  );
}
