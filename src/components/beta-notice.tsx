import { Text } from "./typography";
import { View } from "react-native";
import { Icon } from "./ui";

export function BetaNotice({ feature }: { feature: string }) {
  return (
    <View className="my-6 items-center rounded-3xl border border-[#dcebe3] bg-[#f3f9f6] px-6 py-10">
      <View className="mb-5 h-20 w-20 items-center justify-center rounded-full bg-[#def2e8]">
        <Icon name="construct-outline" size={36} color="#20ac89" />
      </View>
      <Text className="mb-3 text-xs font-bold tracking-widest text-emerald-700">
        FITORA BETA
      </Text>
      <Text
        accessibilityRole="header"
        className="mb-3 text-center text-2xl font-bold text-[#20392e]"
      >
        We’re still working on this
      </Text>
      <Text className="text-center text-base leading-6 text-[#65766c]">
        FITORA is currently in beta. {feature} is temporarily unavailable while
        we finish building and improving it.
      </Text>
      <Text className="mt-5 text-center text-sm leading-5 text-[#65766c]">
        Thank you for testing FITORA and for your patience.
        Please check back in a future update.
      </Text>
    </View>
  );
}
