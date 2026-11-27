import { type Client, type Row, checkError } from "./shared";
export type Profile = Row<"profiles">;
export type ProfileEdit = Pick<
  Profile,
  "first_name" | "last_name" | "username" | "phone_number"
>;
export function createProfileRepository(client: Client) {
  return {
    async get(id: string) {
      const { data, error } = await client
        .from("profiles")
        .select("*")
        .eq("id", id)
        .single();
      checkError(error);
      if (!data) throw new Error("Profile unavailable.");
      return data;
    },
    async update(id: string, changes: ProfileEdit) {
      const { data, error } = await client
        .from("profiles")
        .update({
          first_name: changes.first_name.trim(),
          last_name: changes.last_name.trim(),
          username: changes.username.trim().toLowerCase(),
          phone_number: changes.phone_number?.trim() || null,
        })
        .eq("id", id)
        .select("*")
        .single();
      checkError(error);
      if (!data) throw new Error("Profile could not be saved.");
      return data;
    },
  };
}
