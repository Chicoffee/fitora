import { Text } from "./typography";
import type { PropsWithChildren } from "react";
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  Modal,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "./ui";
import { usePopupMotion } from "../hooks/use-popup-motion";
export function RentalDetailSheet({
  title,
  visible,
  onClose,
  children,
}: PropsWithChildren<{
  title: string;
  visible: boolean;
  onClose: () => void;
}>) {
  const insets = useSafeAreaInsets();
  const { present, progress, reduceMotion } = usePopupMotion(visible);
  return (
    <Modal
      visible={present}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{
          flex: 1,
          justifyContent: "flex-end",
        }}
      >
        <Animated.View
          pointerEvents="none"
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: "#00000066",
            opacity: progress,
          }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Dismiss ${title}`}
          onPress={onClose}
          style={{ position: "absolute", inset: 0 }}
        />
        <Animated.View
          accessibilityViewIsModal
          testID="rental-detail-sheet"
          style={{
            maxHeight: "85%",
            backgroundColor: "white",
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            paddingBottom: Math.max(insets.bottom, 16),
            overflow: "hidden",
            opacity: progress,
            transform: [
              {
                translateY: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [reduceMotion ? 0 : 64, 0],
                }),
              },
            ],
          }}
        >
          <View style={{ alignItems: "center", paddingTop: 10 }}>
            <View
              style={{
                width: 40,
                height: 4,
                borderRadius: 2,
                backgroundColor: "#cbd5cf",
              }}
            />
          </View>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: 12,
              paddingVertical: 8,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Close ${title}`}
              onPress={onClose}
              style={{
                width: 48,
                minHeight: 48,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name="arrow-back" />
            </Pressable>
            <Text
              accessibilityRole="header"
              style={{
                flex: 1,
                minWidth: 0,
                textAlign: "center",
                fontSize: 18,
                fontWeight: "700",
                color: "#20392e",
              }}
            >
              {title}
            </Text>
            <View style={{ width: 48 }} />
          </View>
          <ScrollView
            key={title}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingTop: 8,
              paddingBottom: 12,
            }}
          >
            {present && children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
