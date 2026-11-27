import { Text, TextInput } from "./typography";
import React from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  View,
  TextInputProps,
  type ColorValue,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { money } from "../lib/format";
import type { Product } from "../repositories/catalog";
import { CatalogImage } from "./catalog-image";
import { useStore } from "../state/store";
import { useAuth } from "../state/auth";
import { roleHome } from "../lib/role-home";
export const green = "#20ac89";
export function Icon({
  name,
  color = "#34483f",
  size = 22,
}: {
  name: React.ComponentProps<typeof Ionicons>["name"];
  color?: ColorValue;
  size?: number;
}) {
  return (
    <Ionicons name={name} style={{ color: color ?? "#34483f" }} size={size} />
  );
}
export function Button({
  title,
  accessibilityLabel,
  onPress,
  outline = false,
  danger = false,
  disabled = false,
}: {
  title: string;
  accessibilityLabel?: string;
  onPress: () => void;
  outline?: boolean;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-12 items-center justify-center rounded-2xl border px-5 py-3 ${disabled ? "border-gray-200 bg-gray-200" : danger ? (outline ? "border-red-600 bg-white" : "border-red-600 bg-red-600") : outline ? "border-emerald-600 bg-white" : "border-transparent bg-[#20ac89]"}`}
    >
      <Text
        className={`font-semibold ${disabled ? "text-gray-500" : outline ? (danger ? "text-red-600" : "text-emerald-700") : "text-white"}`}
      >
        {title}
      </Text>
    </Pressable>
  );
}
export function Page({
  children,
  title,
  back = false,
  floatingAction,
  onRefresh,
  refreshing = false,
}: React.PropsWithChildren<{
  title?: string;
  back?: boolean;
  floatingAction?: React.ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
}>) {
  const { profile } = useAuth();
  const insets = useSafeAreaInsets();
  return (
    <SafeAreaView
      edges={["top", "bottom", "left", "right"]}
      className="flex-1 bg-white"
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        alwaysBounceVertical={!!onRefresh}
        refreshControl={onRefresh ? (
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[green]} tintColor={green} />
        ) : undefined}
        contentContainerStyle={{
          padding: 20,
          paddingBottom: floatingAction ? 120 : 36,
        }}
      >
        {title && (
          <View className="mb-6 flex-row items-center gap-3">
            {back && (
              <Pressable
                accessibilityLabel="Go back"
                onPress={() =>
                  router.canGoBack()
                    ? router.back()
                    : router.replace(roleHome(profile?.role))
                }
                className="p-2"
              >
                <Icon name="arrow-back" />
              </Pressable>
            )}
            <Text className="flex-1 text-2xl font-bold text-[#20392e]">
              {title}
            </Text>
          </View>
        )}
        {children}
      </ScrollView>
      {floatingAction && (
        <View
          pointerEvents="box-none"
          style={{
            position: "absolute",
            left: 20 + insets.left,
            right: 20 + insets.right,
            bottom: 20 + insets.bottom,
            alignItems: "flex-end",
          }}
        >
          {floatingAction}
        </View>
      )}
    </SafeAreaView>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View className="mb-4">
      <Text className="mb-2 text-sm font-semibold text-slate-700">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#85938c"
        className="min-h-12 rounded-xl border border-[#dce5e0] bg-[#f6f8f7] px-4 text-base text-slate-800"
        {...props}
      />
    </View>
  );
}
export function Heading({ children }: React.PropsWithChildren) {
  return (
    <Text className="mb-3 mt-5 text-lg font-bold text-[#20392e]">
      {children}
    </Text>
  );
}
export function Note({ children }: React.PropsWithChildren) {
  return (
    <Text className="my-3 text-sm leading-5 text-[#708178]">{children}</Text>
  );
}
export function Row({ label, value }: { label: string; value: string }) {
  return (
    <View className="my-2 flex-row justify-between gap-4">
      <Text className="flex-1 text-slate-500">{label}</Text>
      <Text className="max-w-[65%] text-right font-medium text-slate-800">
        {value}
      </Text>
    </View>
  );
}
export function SearchBar({
  value,
  onChangeText,
  onPress,
}: {
  value?: string;
  onChangeText?: (s: string) => void;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel="Search outfits"
      onPress={onPress}
      className="flex-row items-center gap-2 rounded-xl bg-[#f0f4f2] px-3 py-2"
    >
      <Icon name="search-outline" size={19} />
      {onChangeText ? (
        <TextInput
          accessibilityLabel="Search outfits"
          autoFocus
          value={value}
          onChangeText={onChangeText}
          placeholder="Search gowns, suits, dresses"
          className="min-h-9 flex-1 text-sm"
        />
      ) : (
        <Text className="flex-1 py-2 text-sm text-slate-500">
          Search gowns, suits, dresses
        </Text>
      )}
    </Pressable>
  );
}
export function ProductCard({ product }: { product: Product }) {
  const { favorites, toggleFavorite } = useStore();
  return (
    <View className="mb-4 w-[48%] overflow-hidden rounded-2xl border border-[#e4ebe7] bg-white">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`View ${product.name}`}
        onPress={() =>
          router.push({ pathname: "/product/[id]", params: { id: product.id } })
        }
      >
        <CatalogImage
          uri={product.imageUrl}
          label={product.name}
          style={{ width: "100%", height: 200 }}
        />
        <View className="p-3">
          <Text numberOfLines={1} className="text-sm font-bold text-[#20392e]">
            {product.name}
          </Text>
          <Text numberOfLines={2} className="mt-1 text-[10px] text-slate-500">
            {product.shop?.shop_name} · {product.shop?.address}
          </Text>
          <View className="my-3 flex-row items-center justify-between">
            <Text className="rounded bg-[#e8f7f1] px-2 py-1 text-[10px] text-emerald-700">
              {product.category}
            </Text>
            {product.rating !== null && (
              <Text className="text-xs text-amber-600">★ {product.rating}</Text>
            )}
          </View>
          <Text className="text-base font-bold text-[#20392e]">
            {money(product.price)}
            <Text className="text-[10px] font-normal text-slate-400">
              {" "}
              / day
            </Text>
          </Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityLabel={`${favorites.includes(product.id) ? "Unsave" : "Save"} ${product.name}`}
        onPress={() => toggleFavorite(product.id)}
        className="absolute right-2 top-2 rounded-full bg-white p-2"
      >
        <Icon
          name={favorites.includes(product.id) ? "heart" : "heart-outline"}
          color={green}
          size={18}
        />
      </Pressable>
    </View>
  );
}
export function ProductGrid({ products }: { products: Product[] }) {
  return (
    <View className="flex-row flex-wrap justify-between">
      {products.map((p) => (
        <ProductCard key={p.id} product={p} />
      ))}
    </View>
  );
}
