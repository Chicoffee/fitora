import { authClient } from "../lib/supabase";
import type { Row } from "./shared";
export type Address = Row<"addresses">;
export type AddressInput = Pick<Address, "street_address" | "region" | "province" | "city" | "barangay" | "phone_number">;
export const addressFields: { key: keyof AddressInput; label: string; limit: number }[] = [
  { key: "street_address", label: "Street name, building, house no.", limit: 200 },
  { key: "region", label: "Region", limit: 100 },
  { key: "province", label: "Province", limit: 100 },
  { key: "city", label: "City", limit: 100 },
  { key: "barangay", label: "Barangay", limit: 100 },
  { key: "phone_number", label: "Phone number", limit: 24 },
];
export function normalizeAddressPhone(value: string) {
  return value.trim().replace(/[\s()-]/g, "");
}
export function addressValidationError(input: AddressInput) {
  for (const field of addressFields) {
    if (!input[field.key].trim()) return field.label + " is required.";
    if (input[field.key].trim().length > field.limit) return field.label + " is too long.";
  }
  if (!/^\+?[0-9]{7,15}$/.test(normalizeAddressPhone(input.phone_number)))
    return "Enter a valid phone number with 7 to 15 digits, optionally starting with +.";
  return null;
}
export function formatAddress(address: AddressInput) {
  return [address.street_address, address.barangay, address.city, address.province, address.region].join(", ");
}
export const addressRepository = {
  async get(userId: string, signal: AbortSignal) {
    if (!userId) throw new Error("Sign in to view your address.");
    const { data, error } = await authClient().from("addresses").select("*").eq("user_id", userId).abortSignal(signal).maybeSingle();
    if (error) throw new Error("Unable to load your address. Please try again.");
    return data;
  },
  async save(userId: string, input: AddressInput, editing: boolean) {
    if (!userId) throw new Error("Sign in to save your address.");
    const validationError = addressValidationError(input);
    if (validationError) throw new Error(validationError);
    const values: AddressInput = {
      street_address: input.street_address,
      region: input.region,
      province: input.province,
      city: input.city,
      barangay: input.barangay,
      phone_number: input.phone_number,
    };
    for (const field of addressFields) {
      values[field.key] = input[field.key].trim();
      if (!values[field.key] || values[field.key].length > field.limit)
        throw new Error("Complete all address fields within their character limits.");
    }
    values.phone_number = normalizeAddressPhone(values.phone_number);
    const table = authClient().from("addresses");
    const { data, error } = await (editing
      ? table.update(values).eq("user_id", userId)
      : table.insert({ ...values, user_id: userId })).select("user_id").single();
    if (error?.code === "23505") throw new Error("You already have an address. Go back and edit it instead.");
    if (error || !data) throw new Error("Unable to save your address. Please try again.");
  },
};
