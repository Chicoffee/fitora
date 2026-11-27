import { OwnerPage } from "../../components/owner-ui";
import { Inbox } from "../../components/inbox";
export default function Screen() {
  return (
    <OwnerPage title="Notifications" back>
      <Inbox owner />
    </OwnerPage>
  );
}
