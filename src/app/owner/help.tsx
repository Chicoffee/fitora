import { OwnerPage, FeatureNotice } from "../../components/owner-ui";
import { BetaNotice } from "../../components/beta-notice";
import { isBetaFeature } from "../../lib/beta-features";
export default function Screen() {
  return (
    <OwnerPage title="Help & support" back>
      {isBetaFeature("Help & support") ? (
        <BetaNotice feature="Help & support" />
      ) : (
        <FeatureNotice
          title="Help & support"
          text="Use Booking to review reservations, Inventory to manage outfits, and Shop profile to update your contact details. Contact your FITORA project administrator for account or shop-assignment issues."
        />
      )}
    </OwnerPage>
  );
}
