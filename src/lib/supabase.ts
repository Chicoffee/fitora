import "react-native-url-polyfill/auto";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { Platform } from "react-native";
import type { Database } from "../types/database";
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const configurationError =
  !url || !key?.startsWith("sb_publishable_")
    ? "Set the public Supabase URL and publishable key in .env.local, then restart Expo."
    : null;
export const supabase = configurationError
  ? null
  : createClient<Database>(url!, key!, {
      auth: {
        ...(Platform.OS !== "web" ? { storage: AsyncStorage } : {}),
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        flowType: "pkce",
      },
    });
export function authClient() {
  if (!supabase) throw new Error(configurationError!);
  return supabase;
}
