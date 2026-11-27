import { Text } from "../components/typography";
import { LogoLoadingOverlay } from "../components/logo-loading";
import { AccountPhoto } from "../components/account-photo";
import { useState } from "react";
import { useLocalSearchParams } from "expo-router";

import { Button, Field, Page } from "../components/ui";
import { useAuth } from "../state/auth";
export default function EditProfile() {
  const { profile, updateProfile, updateAvatar } = useAuth();
  const { photoMessage } = useLocalSearchParams<{ photoMessage?: string }>();
  const [first, setFirst] = useState(profile?.first_name ?? "");
  const [last, setLast] = useState(profile?.last_name ?? "");
  const [username, setUsername] = useState(profile?.username ?? "");
  const [phone, setPhone] = useState(profile?.phone_number ?? "");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function save() {
    if (
      !first.trim() ||
      !last.trim() ||
      !/^[a-z0-9_]{3,40}$/.test(username) ||
      (phone.trim() && !/^\+?[0-9]{7,15}$/.test(phone.trim()))
    ) {
      setMessage(
        "Enter your name, a valid lowercase username, and a phone number with 7–15 digits (optional +).",
      );
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await updateProfile({
        first_name: first,
        last_name: last,
        username,
        phone_number: phone || null,
      });
      setMessage("Profile saved.");
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : "Could not save your profile.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Page title="Edit profile" back>
      <LogoLoadingOverlay visible={busy} label="Saving your profile?" />
      {!!photoMessage && (
        <Text accessibilityRole="alert" className="mb-3 text-slate-600">
          {photoMessage}
        </Text>
      )}
      {profile && (
        <AccountPhoto
          bucket="avatars"
          preview="avatar"
          folder={profile.id}
          path={profile.profile_image_path}
          label="Profile photo"
          onSave={updateAvatar}
        />
      )}
      <Field
        label="First name"
        value={first}
        onChangeText={setFirst}
        maxLength={100}
        editable={!busy}
      />
      <Field
        label="Last name"
        value={last}
        onChangeText={setLast}
        maxLength={100}
        editable={!busy}
      />
      <Field
        label="Username"
        value={username}
        onChangeText={(v) => setUsername(v.toLowerCase())}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={40}
        editable={!busy}
      />
      <Field
        label="Phone number"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        editable={!busy}
      />
      <Text accessibilityRole="alert" className="mb-4 text-slate-600">
        {message}
      </Text>
      <Button
        title={busy ? "Saving…" : "Save changes"}
        disabled={busy}
        onPress={() => {
          void save();
        }}
      />
    </Page>
  );
}
