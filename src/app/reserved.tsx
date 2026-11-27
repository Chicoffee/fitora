import { Text } from "../components/typography";
import { useState } from "react";

import { Button, Page, Note } from "../components/ui";
import { useAuth } from "../state/auth";
export default function Reserved() {
  const { signOut } = useAuth();
  const [error, setError] = useState("");
  return (
    <Page title="System account">
      <Note>
        The admin role is reserved. Administration tools are not available in
        the mobile app.
      </Note>
      <Text>{error}</Text>
      <Button
        title="Log out"
        onPress={() => {
          void signOut().catch(() => setError("Unable to log out. Try again."));
        }}
      />
    </Page>
  );
}
