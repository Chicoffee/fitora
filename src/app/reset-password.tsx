import { Text } from "../components/typography";
import { useState } from "react";

import { Button, Field, Page } from "../components/ui";
import { authClient } from "../lib/supabase";
import { useAuth } from "../state/auth";
export default function ResetPassword() {
  const { finishRecovery, signOut } = useAuth();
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
      finishRecovery();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to update password.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page title="Choose a new password">
      <Field
        label="New password"
        secureTextEntry
        autoComplete="new-password"
        value={password}
        onChangeText={setPassword}
        editable={!busy}
      />
      <Text className="mb-4">{message}</Text>
      <Button
        title={busy ? "Saving…" : "Save password"}
        disabled={busy}
        onPress={() => {
          void save();
        }}
      />
      <Button
        title="Log out"
        outline
        disabled={busy}
        onPress={() => {
          void signOut().catch((e) => setMessage(e.message));
        }}
      />
    </Page>
  );
}
