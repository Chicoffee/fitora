import { AccountSettings } from "../components/account-settings";
import { ReviewList } from "../components/reviews";
import { Inbox } from "../components/inbox";
import { useAuth } from "../state/auth";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Button, Note, Page } from "../components/ui";
import { SavedOutfits } from "../components/saved-outfits";
import { BetaNotice } from "../components/beta-notice";
import { isBetaFeature } from "../lib/beta-features";
const copy: Record<string, string> = {
  Addresses: "Saved delivery addresses are not available yet.",
  "Payment methods":
    "Saved payment methods and online payments are not available yet.",
  "Help & support":
    "Browse outfits and shops, select a size and rental dates, then check availability to reserve. Track your booking and pickup QR in My Rentals. Contact the shop about pickup or return arrangements.",
  "About Fitora":
    "Fitora · Version 0.3.0\nRent. Wear. Return.\nDiscover local rental outfits.",
};
export default function Account() {
  const { section = "About Fitora" } = useLocalSearchParams<{
    section: string;
  }>();
  const { session } = useAuth();
  if (section === "Addresses") return <Redirect href="/addresses" />;
  if (isBetaFeature(section))
    return (
      <Page title={section} back>
        <BetaNotice feature={section} />
      </Page>
    );
  return (
    <Page title={section} back>
      {section === "Settings" ? (
        <AccountSettings />
      ) : section === "Favorites" ? (
        <SavedOutfits />
      ) : section === "Reviews" ? (
        <ReviewList customerId={session?.user.id} />
      ) : section === "Notifications" ? (
        <Inbox />
      ) : (
        <Note>{copy[section] || "This section is not available."}</Note>
      )}
      {section === "Help & support" && (
        <Button
          title="Open demo conversation"
          onPress={() => router.push("/chat")}
        />
      )}
    </Page>
  );
}
