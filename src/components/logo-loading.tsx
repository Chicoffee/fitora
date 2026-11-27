import { Text } from "./typography";
import { ActivityIndicator, Image, Modal, StyleSheet, View } from "react-native";

export function LogoLoadingScreen({
  label = "Loading your account…",
}: {
  label?: string;
}) {
  return (
    <View
      style={styles.screen}
      accessibilityViewIsModal
      accessibilityState={{ busy: true }}
    >
      <Image
        source={require("../../assets/logo-white.png")}
        resizeMode="contain"
        style={styles.logo}
        accessibilityLabel="FITORA"
      />
      <ActivityIndicator size="large" color="#ffffff" />
      <Text style={styles.label} accessibilityLiveRegion="polite">
        {label}
      </Text>
    </View>
  );
}

export function LogoLoadingOverlay({
  visible,
  label,
}: {
  visible: boolean;
  label: string;
}) {
  return (
    <Modal
      visible={visible}
      animationType="none"
      presentationStyle="fullScreen"
      onRequestClose={() => {}}
    >
      <LogoLoadingScreen label={label} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#20ac89",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  logo: { width: 220, height: 220, maxWidth: "80%", marginBottom: 32 },
  label: {
    color: "#ffffff",
    fontSize: 16,
    textAlign: "center",
    marginTop: 20,
    lineHeight: 24,
  },
});
