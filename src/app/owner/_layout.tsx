import { Stack } from "expo-router";
import { OwnerProvider, useOwner } from "../../state/owner";
function OwnerStack() {
  const { shop } = useOwner();
  return (
    <Stack
      key={shop.shop_id}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: "white" },
      }}
    >
      <Stack.Screen name="(tabs)" />
    </Stack>
  );
}
export default function OwnerLayout() {
  return (
    <OwnerProvider>
      <OwnerStack />
    </OwnerProvider>
  );
}
