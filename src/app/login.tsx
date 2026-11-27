import { Text } from "../components/typography";
import { useAuthKeyboard } from "../hooks/use-auth-keyboard";
import { LogoLoadingOverlay } from "../components/logo-loading";
import { useState } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { AuthField, AuthAlternatives } from "../components/auth-form";
import { authClient, configurationError } from "../lib/supabase";
export default function Welcome() {
  const { scroll, viewport, reveal, focus, onScroll } = useAuthKeyboard();
  const insets = useSafeAreaInsets();
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const { height } = useWindowDimensions();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    setError("");
    setNotice("");
    if (
      !email.trim() ||
      !password ||
      (register &&
        (password.length < 8 || !firstName.trim() || !lastName.trim()))
    ) {
      setError(
        "Enter your email and password. New accounts require your first and last name and at least 8 password characters.",
      );
      return;
    }
    if (register && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const client = authClient();
      const result = register
        ? await client.auth.signUp({
            email: email.trim(),
            password,
            options: {
              emailRedirectTo: "fitora://auth-callback",
              data: {
                first_name: firstName.trim(),
                last_name: lastName.trim(),
              },
            },
          })
        : await client.auth.signInWithPassword({
            email: email.trim(),
            password,
          });
      if (result.error) throw result.error;
      setPassword("");
      setConfirmPassword("");
      if (register && !result.data.session) {
        setNotice(
          "Check your email to confirm your account, then return here to log in.",
        );
        setRegister(false);
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Authentication failed. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function resetPassword() {
    if (!email.trim()) {
      setError("Enter your email address first.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { error } = await authClient().auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo: "fitora://auth-callback" },
      );
      if (error) throw error;
      setNotice(
        "If this email has an account, a password reset link will arrive shortly.",
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to request a password reset.",
      );
    } finally {
      setBusy(false);
    }
  }
  function switchMode() {
    setRegister(!register);
    setError("");
    setNotice("");
    setPassword("");
    setConfirmPassword("");
  }
  const form = (
    <>
      {register && (
        <>
          <AuthField
            onFieldFocus={focus}
            label="First name"
            value={firstName}
            onChangeText={setFirstName}
            autoComplete="given-name"
            maxLength={100}
            editable={!busy}
          />
          <AuthField
            onFieldFocus={focus}
            label="Last name"
            value={lastName}
            onChangeText={setLastName}
            autoComplete="family-name"
            maxLength={100}
            editable={!busy}
          />
        </>
      )}
      <AuthField
        onFieldFocus={focus}
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        autoComplete="email"
        editable={!busy}
      />
      <AuthField
        onFieldFocus={focus}
        key={register ? "new-password" : "password"}
        label="Password"
        password
        value={password}
        onChangeText={setPassword}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={register ? "new-password" : "current-password"}
        editable={!busy}
        action={
          !register && (
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              hitSlop={8}
              onPress={() => void resetPassword()}
            >
              <Text style={styles.forgot}>Forgot password?</Text>
            </Pressable>
          )
        }
      />
      {register && (
        <AuthField
          onFieldFocus={focus}
          label="Confirm password"
          password
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          editable={!busy}
        />
      )}
      {!!(error || configurationError) && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error || configurationError}
        </Text>
      )}
      {!!notice && (
        <Text accessibilityLiveRegion="polite" style={styles.notice}>
          {notice}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={busy || !!configurationError}
        onPress={() => void submit()}
        style={[
          styles.submit,
          (busy || !!configurationError) && styles.disabled,
        ]}
      >
        <Text style={styles.submitText}>
          {busy ? "Please wait..." : register ? "CREATE ACCOUNT" : "LOG IN"}
        </Text>
      </Pressable>
      <AuthAlternatives
        busy={busy}
        register={register}
        onSwitch={switchMode}
        onGoogle={() => {
          setError("");
          setNotice(
            "Google sign-in is not available yet. Please use email and password.",
          );
        }}
      />
    </>
  );
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={[
        styles.root,
        { backgroundColor: register ? "#ffffff" : "#20ac89" },
      ]}
    >
      <SafeAreaView
        edges={["bottom"]}
        style={[styles.root, { backgroundColor: "#ffffff" }]}
      >
        <LogoLoadingOverlay
          visible={busy}
          label={register ? "Creating your account..." : "Please wait..."}
        />
        <KeyboardAvoidingView
          style={styles.root}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={insets.top}
        >
          <View
            ref={viewport}
            collapsable={false}
            style={styles.root}
            onLayout={reveal}
          >
            <ScrollView
              ref={scroll}
              style={styles.root}
              onLayout={reveal}
              onContentSizeChange={reveal}
              onScroll={onScroll}
              scrollEventThrottle={16}
              key={register ? "register" : "login"}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              contentContainerStyle={styles.content}
            >
              {register ? (
                <>
                  <View style={styles.header}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Back to login"
                      disabled={busy}
                      onPress={switchMode}
                      style={styles.back}
                    >
                      <Ionicons name="chevron-back" size={21} color="#34483f" />
                    </Pressable>
                    <Text style={styles.headerTitle}>Create an account</Text>
                  </View>
                  <Image
                    accessibilityLabel="Fitora"
                    source={require("../../assets/logo.png")}
                    style={styles.registerLogo}
                    resizeMode="contain"
                  />
                  <View style={styles.registerForm}>{form}</View>
                </>
              ) : (
                <>
                  <View
                    style={[
                      styles.hero,
                      { height: Math.max(275, height * 0.47) },
                    ]}
                  >
                    <Image
                      accessibilityLabel="Fitora"
                      source={require("../../assets/logo-white.png")}
                      style={styles.loginLogo}
                      resizeMode="contain"
                    />
                  </View>
                  <View style={styles.loginPanel}>{form}</View>
                </>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1 },
  hero: {
    backgroundColor: "#20ac89",
    overflow: "hidden",
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: 30,
  },
  loginLogo: { width: 220, height: 220, maxWidth: "80%" },
  loginPanel: {
    flex: 1,
    marginTop: -25,
    borderTopLeftRadius: 25,
    borderTopRightRadius: 25,
    backgroundColor: "#ffffff",
    paddingHorizontal: 24,
    paddingTop: 18,
    paddingBottom: 32,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  back: {
    width: 36,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontSize: 15, fontWeight: "500", color: "#20392e" },
  registerLogo: {
    width: 125,
    height: 125,
    alignSelf: "center",
    marginTop: 12,
    marginBottom: 20,
  },
  registerForm: { paddingHorizontal: 24, paddingBottom: 32 },
  forgot: { fontSize: 13, color: "#708178" },
  submit: {
    marginTop: 10,
    backgroundColor: "#20ac89",
    minHeight: 46,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
  },
  disabled: { opacity: 0.5 },
  submitText: { fontSize: 15, fontWeight: "700", color: "#fff" },
  error: { color: "#a52020", fontSize: 13, lineHeight: 19, marginBottom: 10 },
  notice: { color: "#285b47", fontSize: 13, lineHeight: 19, marginBottom: 10 },
});
