import { Text } from "../components/typography";
import "../../global.css";
import { NotificationBridge } from "../state/notification-bridge";
import { AvatarPickerRecovery } from "../components/avatar-picker-recovery";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StoreProvider } from "../state/store";
import { AuthProvider, useAuth } from "../state/auth";
import { Button, Page } from "../components/ui";
import { LogoLoadingScreen } from "../components/logo-loading";
import { useState } from "react";
import { canUseCustomerFeatures } from "../lib/account-access";

function Navigation() {
  const { session, profile, loading, error, retry, signOut, recovery } =
    useAuth();
  const [logoutError, setLogoutError] = useState("");
  const ready =
    !!session &&
    profile?.id === session.user.id &&
    profile.account_status === "active";
  if (loading || (session && !profile && !error)) return <LogoLoadingScreen />;
  if (session && (!profile || profile.account_status !== "active"))
    return (
      <Page title="Account">
        <Text className="mb-5">
          {error || "This account is not active. Contact Fitora support."}
        </Text>
        <Button title="Try again" onPress={retry} />
        <Text>{logoutError}</Text>
        <Button
          title="Log out"
          outline
          onPress={() => {
            void signOut().catch((e) => setLogoutError(e.message));
          }}
        />
      </Page>
    );
  return (
    <StoreProvider key={session?.user.id ?? "signed-out"}>
      <View
        style={{ flex: 1, width: "100%", maxWidth: 640, alignSelf: "center" }}
      >
        <StatusBar style="dark" />
        <NotificationBridge />
        <AvatarPickerRecovery />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: "white" },
          }}
        >
          <Stack.Protected guard={!ready}>
            {/* Keep login distinct from (tabs)/index so logout cannot redirect back to guarded Home. */}
            <Stack.Screen name="login" />
          </Stack.Protected>
          <Stack.Protected guard={ready && recovery}>
            <Stack.Screen name="reset-password" />
          </Stack.Protected>
          <Stack.Protected
            guard={ready && !recovery && canUseCustomerFeatures(profile?.role)}
          >
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="account" />
            <Stack.Screen name="cart" />
            <Stack.Screen name="chat" />
            <Stack.Screen name="product/[id]" />
            <Stack.Screen name="rental/[id]" />
            <Stack.Screen name="search" />
            <Stack.Screen name="shop" />
            <Stack.Screen name="start-business" />
          </Stack.Protected>
          <Stack.Protected
            guard={ready && !recovery && profile?.role === "shop_owner"}
          >
            <Stack.Screen name="owner" />
          </Stack.Protected>
          <Stack.Protected
            guard={ready && !recovery && profile?.role === "admin"}
          >
            <Stack.Screen name="reserved" />
          </Stack.Protected>
          <Stack.Protected guard={ready && !recovery}>
            <Stack.Screen name="edit-profile" />
          </Stack.Protected>
          <Stack.Protected
            guard={ready && !recovery && canUseCustomerFeatures(profile?.role)}
          >
            <Stack.Screen name="checkout" />
            <Stack.Screen name="confirmation" />
          </Stack.Protected>
          <Stack.Screen name="auth-callback" />
        </Stack>
      </View>
    </StoreProvider>
  );
}
export default function Layout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <Navigation />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
