import { authClient } from "../lib/supabase";
import { checkError } from "./shared";
import type { Database } from "../types/database";
export type BusinessDetails = Pick<
  Database["public"]["Tables"]["shop_applications"]["Insert"],
  | "shop_name"
  | "description"
  | "address"
  | "phone_number"
  | "email"
  | "opening_time"
  | "closing_time"
>;
export const businessRepository = {
  async latest(userId: string, signal?: AbortSignal) {
    const { data, error } = await authClient()
      .from("shop_applications")
      .select("*")
      .eq("applicant_id", userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .abortSignal(signal ?? new AbortController().signal)
      .maybeSingle();
    checkError(error);
    return data;
  },
  async submit(details: BusinessDetails) {
    const { data, error } = await authClient()
      .from("shop_applications")
      .insert(details)
      .select("*")
      .single();
    if (error?.code === "23505")
      throw new Error(
        "You already have a shop application. Refresh to see its status.",
      );
    checkError(error);
    return data;
  },
};
