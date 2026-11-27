import { Text, TextInput } from "./typography";
import { useRef, useState, type ReactNode, type ComponentRef } from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  View,
  type TextInputProps,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

export function AuthField({
  label,
  password = false,
  action,
  onFieldFocus,
  ...props
}: TextInputProps & {
  label: string;
  password?: boolean;
  action?: ReactNode;
  onFieldFocus?: (field: ComponentRef<typeof View>) => void;
}) {
  const field = useRef<ComponentRef<typeof View>>(null);
  const [visible, setVisible] = useState(false);
  return (
    <View ref={field} collapsable={false} style={styles.field}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        {action}
      </View>
      <View style={styles.inputRow}>
        <TextInput
          {...props}
          onFocus={(event) => {
            props.onFocus?.(event);
            if (field.current) onFieldFocus?.(field.current);
          }}
          accessibilityLabel={label}
          secureTextEntry={password && !visible}
          style={styles.input}
          placeholderTextColor="#708178"
        />
        {password && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
            onPress={() => setVisible(!visible)}
            style={styles.eye}
            disabled={props.editable === false}
          >
            <Ionicons
              name={visible ? "eye-off-outline" : "eye-outline"}
              size={20}
              color="#708178"
            />
          </Pressable>
        )}
      </View>
    </View>
  );
}

export function AuthAlternatives({
  busy,
  register,
  onSwitch,
  onGoogle,
}: {
  busy: boolean;
  register: boolean;
  onSwitch: () => void;
  onGoogle: () => void;
}) {
  return (
    <>
      <View style={styles.divider}>
        <View style={styles.line} />
        <Text style={styles.or}>OR</Text>
        <View style={styles.line} />
      </View>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={onGoogle}
        style={styles.google}
      >
        <Image
          source={require("../../assets/google.png")}
          style={styles.googleIcon}
        />
        <Text style={styles.googleText}>Continue with Google</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={onSwitch}
        style={styles.switch}
      >
        <Text style={styles.switchText}>
          {register ? "Already have an account? " : "New to Fitora? "}
          <Text style={styles.switchLink}>
            {register ? "Log in" : "Create an account"}
          </Text>
        </Text>
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  field: { marginBottom: 10 },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 20,
    paddingHorizontal: 6,
    marginBottom: 3,
  },
  label: { fontSize: 14, fontWeight: "600", color: "#20392e" },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 46,
    backgroundColor: "#f0f4f2",
    borderWidth: 1,
    borderColor: "#dce5e0",
    borderRadius: 9,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#20392e",
    fontSize: 16,
  },
  eye: {
    minHeight: 46,
    width: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  divider: {
    flexDirection: "row",
    alignItems: "center",
    gap: 38,
    marginTop: 25,
    marginBottom: 15,
  },
  line: { flex: 1, height: 1, backgroundColor: "#dce5e0" },
  or: { color: "#708178", fontSize: 13 },
  google: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: "#dce5e0",
    borderRadius: 9,
    backgroundColor: "#f0f4f2",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 44,
  },
  googleIcon: { width: 20, height: 20, position: "absolute", left: 16 },
  googleText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#20392e",
    textAlign: "center",
  },
  switch: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
  },
  switchText: { fontSize: 14, color: "#708178", textAlign: "center" },
  switchLink: {
    color: "#087f62",
    fontWeight: "700",
    textDecorationLine: "underline",
  },
});
