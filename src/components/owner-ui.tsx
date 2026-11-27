import { Text } from "./typography";
import type { PropsWithChildren, ReactNode } from "react";
import { View, Pressable } from "react-native";
import { router } from "expo-router";
import { Page, Icon, Note } from "./ui";
import { CatalogImage } from "./catalog-image";
import type { OwnerBooking } from "../repositories/owner";
import { statusLabel } from "../repositories/shared";
export function OwnerPage({
  title,
  back = false,
  children,
  floatingAction,
  onRefresh,
  refreshing,
}: PropsWithChildren<{
  title: string;
  back?: boolean;
  floatingAction?: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
}>) {
  return (
    <Page floatingAction={floatingAction} onRefresh={onRefresh} refreshing={refreshing}>
      <View className="mb-5 flex-row items-center gap-3">
        {back && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace("/owner")
            }
          >
            <Icon name="arrow-back" />
          </Pressable>
        )}
        <Text className="flex-1 text-2xl font-bold text-[#20392e]">
          {title}
        </Text>
      </View>
      {children}
    </Page>
  );
}
export function OwnerBookingCard({ booking: r }: { booking: OwnerBooking }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`View booking ${r.reservation_reference}`}
      onPress={() => router.push({
        pathname: "/owner/booking/[id]",
        params: { id: r.rental_id },
      })}
      className="mb-4 rounded-2xl border border-[#e3ebe5] p-4"
    >
      <View className="flex-row gap-3">
        <CatalogImage
          uri={r.lines[0]?.imageUrl ?? null}
          label={r.lines[0]?.name ?? "Outfit"}
          style={{ width: 65, height: 85, borderRadius: 12 }}
        />
        <View className="flex-1">
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
          {r.lines.map((l) => (
            <Text key={l.rental_item_id} className="mb-1 font-semibold">
              {l.name} · {l.size} · {l.quantity} unit(s)
            </Text>
          ))}
            </View>
            <Text style={{ flexShrink: 0, maxWidth: "45%", textAlign: "right", fontSize: 12, color: "#047857" }}>
              {statusLabel(r.rental_status)}
            </Text>
          </View>
          <Note>
            {r.reservation_reference}
            {"\n"}
            {r.rental_start_date} → {r.return_date}
          </Note>
          <Text className="text-sm text-[#708178]">
            {r.customer
              ? [r.customer.first_name, r.customer.last_name].join(" ")
              : "Customer"}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}
export function FeatureNotice({
  title,
  text,
}: {
  title: string;
  text: string;
}) {
  return (
    <View className="rounded-2xl border border-[#e3ebe5] p-5">
      <Text className="font-semibold text-[#20392e]">{title}</Text>
      <Note>{text}</Note>
    </View>
  );
}
