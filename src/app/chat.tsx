import { Text } from "../components/typography";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { Button, Field, Note, Page } from "../components/ui";
import { useStore } from "../state/store";
import { BetaNotice } from "../components/beta-notice";
import { isBetaFeature } from "../lib/beta-features";
export default function Chat() {
  if (isBetaFeature("Messaging")) {
    return (
      <Page title="Chat" back>
        <BetaNotice feature="Messaging" />
      </Page>
    );
  }
  return <ChatContent />;
}
function ChatContent() {
  const [draft, setDraft] = useState("");
  const { messages, send } = useStore();
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Page title="Orbong’s Rental Shop" back>
        <Note>Demo conversation · Messages stay in this session.</Note>
        <View className="mb-5 mr-8 rounded-2xl bg-[#f0f5f2] p-4">
          <Text className="leading-6 text-[#34483f]">
            Hello! Welcome to our store. Browse our outfits and choose the
            perfect look for your special occasion.
          </Text>
        </View>
        {messages.map((m, i) => (
          <View key={i} className="mb-3 ml-8 rounded-2xl bg-[#dcf4e9] p-4">
            <Text className="text-[#23533e]">{m}</Text>
            <Text className="mt-2 text-[10px] text-emerald-700">
              You · Demo only
            </Text>
          </View>
        ))}
        <View className="mt-6">
          <Field
            label="Message"
            placeholder="Write a message..."
            value={draft}
            onChangeText={setDraft}
            multiline
          />
          <Button
            title="Send demo message"
            disabled={!draft.trim()}
            onPress={() => {
              send(draft.trim());
              setDraft("");
            }}
          />
        </View>
      </Page>
    </KeyboardAvoidingView>
  );
}
