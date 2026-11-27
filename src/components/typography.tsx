import type { ComponentRef } from "react";
import { forwardRef } from "react";
import {
  Platform,
  Text as NativeText,
  TextInput as NativeTextInput,
  type TextProps,
  type TextInputProps,
} from "react-native";

export const appFontFamily = Platform.select({
  android: "sans-serif",
  ios: "System",
  default:
    "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
});
const baseText = { fontFamily: appFontFamily };
export const Text = forwardRef<ComponentRef<typeof NativeText>, TextProps>(
  function AppText({ style, ...props }, ref) {
    return <NativeText {...props} ref={ref} style={[baseText, style]} />;
  },
);
export const TextInput = forwardRef<
  ComponentRef<typeof NativeTextInput>,
  TextInputProps
>(function AppTextInput({ style, ...props }, ref) {
  return <NativeTextInput {...props} ref={ref} style={[baseText, style]} />;
});
