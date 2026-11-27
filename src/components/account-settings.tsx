import { Text } from "./typography";
import { useState } from "react";

import { router } from "expo-router";
import { Button, Field, Heading, Note, Row } from "./ui";
import { authClient } from "../lib/supabase";
export function AccountSettings({ owner = false }: { owner?: boolean }) {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function save() {
    if (password.length < 8) {
      setMessage("Use at least 8 characters.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await authClient().auth.updateUser({ password });
      if (error) throw error;
      setPassword("");
      setMessage("Password updated.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to update password.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Heading>Account & security</Heading>
      <Button
        title="Edit account profile"
        outline
        onPress={() => router.push("/edit-profile")}
      />
      <Field
        label="New password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        editable={!busy}
      />
      <Button
        title={busy ? "Saving…" : "Change password"}
        disabled={busy}
        onPress={() => {
          void save();
        }}
      />
      <Text accessibilityRole="alert" className="my-3">
        {message}
      </Text>
      {owner && (
        <>
          <Heading>Shop</Heading>
          <Button
            title="Change shop address"
            outline
            onPress={() => router.push("/owner/shop-profile")}
          />
        </>
      )}
      <Heading>Notifications</Heading>
      <Button
        title="View notifications"
        outline
        onPress={() =>
          router.push(
            owner
              ? "/owner/notifications"
              : { pathname: "/account", params: { section: "Notifications" } },
          )
        }
      />
      <Heading>Appearance</Heading>
      <Row label="Theme" value="Light" />
      <Row label="Language" value="English" />
      <Note>Additional themes and languages are not available yet.</Note>
    </>
  );
}
