import { Text } from "../../components/typography";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { Page, Icon, Note } from "../../components/ui";
import { useStore } from "../../state/store";
import { BetaNotice } from "../../components/beta-notice";
import { isBetaFeature } from "../../lib/beta-features";
export default function Messages() {
  if (isBetaFeature("Messaging")) {
    return (
      <Page title="Messages">
        <BetaNotice feature="Messaging" />
      </Page>
    );
  }
  return <MessagesContent />;
}
function MessagesContent() {
  const { messages } = useStore();
  return (
    <Page title="Messages">
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push("/chat")}
        className="flex-row items-center gap-4 border-b border-[#edf1ee] py-5"
      >
        <View className="rounded-full bg-[#e4f4ec] p-4">
          <Icon name="storefront-outline" />
        </View>
        <View className="flex-1">
          <Text className="font-bold text-[#20392e]">Orbong’s Rental Shop</Text>
          <Text numberOfLines={1} className="mt-2 text-sm text-slate-500">
            {messages.at(-1) || "Hello! Welcome to our store."}
          </Text>
        </View>
        <Text className="text-xs text-slate-400">Demo</Text>
      </Pressable>
      <Note>Try a conversation with the sample rental shop.</Note>
    </Page>
  );
}
