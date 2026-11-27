import { OwnerPage, FeatureNotice } from "../../../components/owner-ui";
import { BetaNotice } from "../../../components/beta-notice";
import { isBetaFeature } from "../../../lib/beta-features";
export default function Messages() {
  return (
    <OwnerPage title="Messages">
      {isBetaFeature("Messaging") ? (
        <BetaNotice feature="Messaging" />
      ) : (
        <FeatureNotice
        title="No conversations yet"
        text="Shop messaging is not connected yet. Customer contact information is available in your booking details."
        />
      )}
    </OwnerPage>
  );
}
