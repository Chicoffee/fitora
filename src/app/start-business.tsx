import { Text } from "../components/typography";
import { useCallback, useRef, useState } from "react";
import { View } from "react-native";
import { Button, Field, Heading, Icon, Note, Page } from "../components/ui";
import { DataState } from "../components/data-state";
import { useAuth } from "../state/auth";
import { useResource } from "../hooks/use-resource";
import { businessRepository } from "../repositories/business";
import { router } from "expo-router";

export default function StartBusiness() {
  const { session, profile, refreshProfile } = useAuth();
  const userId = session?.user.id ?? "";
  const application = useResource(
    useCallback(
      (signal: AbortSignal) => businessRepository.latest(userId, signal),
      [userId],
    ),
  );
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState(profile?.phone_number ?? "");
  const [email, setEmail] = useState(session?.user.email ?? "");
  const [opens, setOpens] = useState("10:00");
  const [closes, setCloses] = useState("18:00");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  async function openShopProfile() {
    setBusy(true);
    setError("");
    try {
      const updated = await refreshProfile();
      if (updated.role !== "shop_owner")
        throw new Error(
          "Shop access is not approved yet. Refresh your application status.",
        );
      router.replace("/owner/(tabs)/profile");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to open your shop profile.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    if (submitting.current) return;
    setError("");
    if (!name.trim() || address.trim().length < 5) {
      setError("Enter your shop name and full address.");
      return;
    }
    if (!/^\+?[0-9]{7,15}$/.test(phone.trim())) {
      setError(
        "Enter a valid phone number (7–15 digits, optionally starting with +).",
      );
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Enter a valid business email.");
      return;
    }
    if (
      ![opens, closes].every((time) =>
        /^([01]\d|2[0-3]):[0-5]\d$/.test(time),
      ) ||
      closes <= opens
    ) {
      setError(
        "Use 24-hour times such as 10:00 and 18:00. Closing time must be after opening time.",
      );
      return;
    }
    submitting.current = true;
    setBusy(true);
    try {
      await businessRepository.submit({
        shop_name: name.trim(),
        description: description.trim(),
        address: address.trim(),
        phone_number: phone.trim(),
        email: email.trim(),
        opening_time: opens,
        closing_time: closes,
      });
      application.retry();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to submit. Please try again.",
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  const current = application.data;
  return (
    <Page title="Start a business" back>
      <View className="rounded-2xl bg-[#e9f7f0] p-5">
        <Icon name="storefront-outline" size={32} color="#168568" />
        <Heading>Your rental shop starts here</Heading>
        <Note>
          One account, two ways to use FITORA. Apply to open a rental shop, then
          switch between your customer and shop profiles after approval. Your
          personal rentals and favorites stay with you.
        </Note>
      </View>
      <DataState {...application} empty={false} />
      {!!error && (
        <Text accessibilityRole="alert" className="my-4 text-red-700">
          {error}
        </Text>
      )}
      {profile?.role === "shop_owner" && !current && !application.loading && (
        <Button
          title="Switch to shop profile"
          onPress={() => {
            void openShopProfile();
          }}
          disabled={busy}
        />
      )}
      {!application.loading && !application.error && current && (
        <View className="my-4 rounded-2xl border border-[#dce5e0] p-4">
          <Text className="font-bold text-[#20392e]">{current.shop_name}</Text>
          <Heading>
            {current.status === "pending"
              ? "Application under review"
              : current.status === "approved"
                ? "Your shop is approved"
                : "Application needs changes"}
          </Heading>
          <Note>
            {current.status === "pending"
              ? "Your details have been submitted. You can continue using your customer account while the FITORA team reviews your application."
              : current.status === "approved"
                ? "Your shop profile is unlocked. Add photos and inventory, and switch back to your customer profile whenever you want."
                : "Review the feedback below, then submit a new application with corrected details."}
          </Note>
          {!!current.decision_note && <Note>{current.decision_note}</Note>}
          <Button
            title={
              current.status === "approved"
                ? "Switch to shop profile"
                : "Refresh application status"
            }
            outline
            disabled={busy}
            onPress={
              current.status === "approved"
                ? () => {
                    void openShopProfile();
                  }
                : application.retry
            }
          />
        </View>
      )}
      {!application.loading &&
        !application.error &&
        profile?.role === "customer" &&
        (!current || current.status === "rejected") && (
          <View className="mt-5">
            <Field
              label="Shop name"
              value={name}
              onChangeText={setName}
              maxLength={150}
              editable={!busy}
            />
            <Field
              label="Shop description"
              value={description}
              onChangeText={setDescription}
              maxLength={2000}
              multiline
              editable={!busy}
            />
            <Field
              label="Full shop address"
              value={address}
              onChangeText={setAddress}
              maxLength={500}
              multiline
              editable={!busy}
            />
            <Note>
              Include the street, barangay, city, and province so customers can
              find your shop.
            </Note>
            <Field
              label="Business phone number"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              maxLength={16}
              editable={!busy}
            />
            <Field
              label="Business email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              maxLength={254}
              editable={!busy}
            />
            <Field
              label="Opening time (HH:MM)"
              value={opens}
              onChangeText={setOpens}
              maxLength={5}
              editable={!busy}
            />
            <Field
              label="Closing time (HH:MM)"
              value={closes}
              onChangeText={setCloses}
              maxLength={5}
              editable={!busy}
            />
            <Note>
              Approval adds a shop profile to your account. You can keep renting
              as a customer, even with ongoing bookings. Your shop starts as a
              draft until you publish it.
            </Note>
            <Button
              title={busy ? "Submitting…" : "Submit application"}
              disabled={busy}
              onPress={() => {
                void submit();
              }}
            />
          </View>
        )}
    </Page>
  );
}
