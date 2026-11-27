import { router } from "expo-router";
import { Button, Note, Page } from "../components/ui";
import { SavedOutfits } from "../components/saved-outfits";
export default function Cart() {
  return (
    <Page title="Saved outfits" back>
      <Note>
        Saved outfits stay in this session. Open an outfit to view its sizes and
        shop.
      </Note>
      <SavedOutfits />
      <Button title="Browse outfits" onPress={() => router.push("/(tabs)")} />
    </Page>
  );
}
