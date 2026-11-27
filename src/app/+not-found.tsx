import { router } from "expo-router";
import { Button, Note, Page } from "../components/ui";
import { useAuth } from "../state/auth";
import { roleHome } from "../lib/role-home";
export default function NotFound() {
  const { profile, session } = useAuth();
  return (
    <Page title="Page not found">
      <Note>Let’s get you back to the outfits.</Note>
      <Button title="Back to home" onPress={() => router.replace(session ? roleHome(profile?.role) : "/")} />
    </Page>
  );
}
