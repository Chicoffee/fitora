import type { ComponentProps } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "./ui";
import { Text } from "./typography";

export function BookingActionLink({
  title, icon, onPress, disabled = false, destructive = false, outline = false,
}: {
  title: string;
  icon?: ComponentProps<typeof Icon>["name"];
  onPress: () => void;
  disabled?: boolean;
  destructive?: boolean;
  outline?: boolean;
}) {
  const color = destructive ? "#984b45" : outline ? "#047857" : "#52665c";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 48,
        paddingHorizontal: 10,
        paddingVertical: 10,
        justifyContent: "center",
        alignItems: "center",
        borderRadius: 16,
        borderWidth: outline ? 1 : 0,
        borderColor: outline ? "#059669" : "transparent",
        opacity: disabled ? 0.45 : 1,
        backgroundColor: outline ? "#ffffff" : "transparent",
      }}
    >
      {({ pressed }) => (
        <View style={{
          flexDirection: "row", alignItems: "center", justifyContent: "center",
          gap: 6, width: "100%", opacity: pressed ? 0.65 : 1,
        }}>
          {icon && <Icon name={icon} size={18} color={color} />}
          <Text style={{ fontSize: 13, fontWeight: "500", color, flexShrink: 1, textAlign: "center" }}>
            {title}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

