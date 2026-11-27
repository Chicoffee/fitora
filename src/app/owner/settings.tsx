import { OwnerPage } from "../../components/owner-ui";
import { AccountSettings } from "../../components/account-settings";
export default function Settings() {
  return (
    <OwnerPage title="Settings" back>
      <AccountSettings owner />
    </OwnerPage>
  );
}
