import { Text } from "../../components/typography";
import { LogoLoadingOverlay } from "../../components/logo-loading";
import { AccountPhoto } from "../../components/account-photo";
import { ShopLocator } from "../../components/shop-locator";
import { useState } from "react";
import { View } from "react-native";
import { OwnerPage } from "../../components/owner-ui";
import { Button, Field, Note } from "../../components/ui";
import { useOwner } from "../../state/owner";
import { useAuth } from "../../state/auth";
import { mediaRepository, ownerRepository } from "../../repositories";
export default function ShopProfile() {
  const { shop, refresh } = useOwner();
  const { session } = useAuth();
  const [name, setName] = useState(shop.shop_name);
  const [description, setDescription] = useState(shop.description);
  const [address, setAddress] = useState(shop.address);
  const [phone, setPhone] = useState(shop.phone_number ?? "");
  const [email, setEmail] = useState(shop.email ?? "");
  const [opening, setOpening] = useState(shop.opening_time.slice(0, 5));
  const [closing, setClosing] = useState(shop.closing_time.slice(0, 5));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(publish = false) {
    if (busy || shop.shop_status === "suspended") return;
    if (
      !name.trim() ||
      !address.trim() ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(opening) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(closing) ||
      closing <= opening
    ) {
      setMessage("Enter a shop name, address and valid opening/closing times.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await ownerRepository().saveShop(shop.shop_id, session!.user.id, {
        shop_name: name.trim(),
        description,
        address: address.trim(),
        phone_number: phone.trim() || null,
        email: email.trim() || null,
        opening_time: opening,
        closing_time: closing,
        ...(publish ? { shop_status: "active" as const } : {}),
      });
      setMessage(
        publish
          ? "Shop published. Your available items are now visible to customers."
          : "Shop profile saved.",
      );
      refresh();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to save shop.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <OwnerPage title="Shop profile" back>
      <LogoLoadingOverlay visible={busy} label="Saving your shop profile?" />
      <View className="mb-4 rounded-2xl bg-[#e9f7f0] p-4">
        <Text className="font-bold text-[#20392e]">
          {shop.shop_status === "active"
            ? "Shop is published"
            : shop.shop_status === "suspended"
              ? "Shop is suspended"
              : "Shop is not published"}
        </Text>
        <Note>
          {shop.shop_status === "active"
            ? "Customers can find your shop and items marked Available."
            : shop.shop_status === "suspended"
              ? "Contact the administrator to restore shop access."
              : "Your shop and items are hidden from customers. Check your details, then save and publish when you are ready."}
        </Note>
      </View>
      <AccountPhoto
        bucket="shop-images"
        folder={shop.shop_id}
        path={shop.logo_path}
        label="Shop logo"
        preview="avatar"
        onSave={async (path) => {
          await mediaRepository().shopPhoto(shop.shop_id, "logo_path", path);
          refresh();
        }}
      />
      <Field label="Shop name" value={name} onChangeText={setName} />
      <Field
        label="Description"
        value={description}
        onChangeText={setDescription}
        multiline
      />
      <Field
        label="Address"
        value={address}
        onChangeText={setAddress}
        multiline
      />
      <Note>
        Enter the street/building, barangay, city, and province so customers can
        find your shop. Preview the address below, then save your shop profile
        to publish changes.
      </Note>
      <ShopLocator address={address} />
      <Field
        label="Phone number"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
      />
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
      />
      <Field
        label="Opening time (HH:MM)"
        value={opening}
        onChangeText={setOpening}
      />
      <Field
        label="Closing time (HH:MM)"
        value={closing}
        onChangeText={setClosing}
      />
      <Note>
        Shop ownership and account roles are managed by the administrator.
      </Note>
      <Text accessibilityRole="alert" className="mb-4">
        {message}
      </Text>
      <Button
        title={busy ? "Saving…" : "Save shop profile"}
        disabled={busy || shop.shop_status === "suspended"}
        onPress={() => {
          void save();
        }}
      />
      {shop.shop_status !== "active" && shop.shop_status !== "suspended" && (
        <View className="mt-3">
          <Button
            title={busy ? "Saving…" : "Save and publish shop"}
            disabled={busy}
            onPress={() => {
              void save(true);
            }}
          />
        </View>
      )}
    </OwnerPage>
  );
}
