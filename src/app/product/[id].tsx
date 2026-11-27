import { Text } from "../../components/typography";
import { SizeGuideButton } from "../../components/size-guide";
import { ReviewList } from "../../components/reviews";
import { useCallback, useState } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ProductSheet } from "../../components/product-sheet";
import { ProductGallery } from "../../components/product-gallery";
import { useStore } from "../../state/store";
import { router, useLocalSearchParams } from "expo-router";
import { Button, Heading, Icon, Note, Page, Row } from "../../components/ui";
import { CatalogImage } from "../../components/catalog-image";
import { DataState } from "../../components/data-state";
import { money } from "../../lib/format";
import { catalogRepository } from "../../repositories";
import { useResource } from "../../hooks/use-resource";
export default function ProductDetail() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const result = useResource(
    useCallback(
      (signal: AbortSignal) => catalogRepository().detail(id, signal),
      [id],
    ),
  );
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [height, setHeight] = useState(window.height);
  const { favorites, toggleFavorite } = useStore();
  const [tab, setTab] = useState("Details");
  const [selection, setSelection] = useState("");
  const [imageId, setImageId] = useState("");
  const product = result.data;
  if (!product)
    return (
      <Page title="Outfit details" back>
        <DataState
          skeleton="product"
          {...result}
          empty
          emptyText="This outfit is unavailable."
        />
      </Page>
    );
  const available = product.variants.filter((v) => v.quantity > 0);
  const selected =
    available.find((v) => v.variant_id === selection) ?? available[0];
  const image =
    product.images.find((i) => i.id === imageId) ?? product.images[0];
  return (
    <View
      style={{ flex: 1, backgroundColor: "#dce7df" }}
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
    >
      <ProductGallery
        key={`gallery-${product.id}`}
        images={product.images}
        name={product.name}
        selectedId={image?.id ?? ""}
        onSelect={setImageId}
        topInset={insets.top}
      />
      <View
        style={{
          position: "absolute",
          top: insets.top + 12,
          left: 16,
          right: 16,
          flexDirection: "row",
          justifyContent: "space-between",
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace("/(tabs)")
          }
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: "#ffffffed",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name="arrow-back" />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            favorites.includes(product.id) ? "Unsave outfit" : "Save outfit"
          }
          onPress={() => toggleFavorite(product.id)}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: "#ffffffed",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon
            name={favorites.includes(product.id) ? "heart" : "heart-outline"}
            color="#20ac89"
          />
        </Pressable>
      </View>
      <ProductSheet
        key={`details-${product.id}`}
        height={height}
        topInset={insets.top}
        bottomInset={insets.bottom}
        fontScale={window.fontScale}
        summary={(expand) => (
          <>
            <Text
              numberOfLines={1}
              className="text-xl font-bold text-[#20392e]"
            >
              {product.name}
            </Text>
            <Text className="my-1 text-xs text-slate-500">
              {product.rating === null
                ? "No reviews yet"
                : "★ " + product.rating + " / 5"}
            </Text>
            <Text className="text-xl font-bold text-[#20392e]">
              {money(product.price)}
              <Text className="text-xs font-normal text-slate-500"> / day</Text>
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="View rental shop"
              accessibilityHint="Open this shop's profile and browse its available outfits"
              className="my-2 flex-row items-center gap-2 rounded-xl border border-[#cfe8dc] bg-[#e9f7f0] px-3 py-2"
              onPress={() =>
                router.push({
                  pathname: "/shop",
                  params: { id: product.shop_id },
                })
              }
            >
              <Icon name="storefront-outline" size={22} color="#168568" />
              <View className="flex-1">
                <Text
                  numberOfLines={1}
                  className="text-xs font-bold text-[#20392e]"
                >
                  {product.shop.shop_name}
                </Text>
                <Text className="mt-1 text-[10px] font-semibold text-emerald-700">
                  Visit shop · See all outfits
                </Text>
              </View>
              <Icon name="chevron-forward" size={18} color="#168568" />
            </Pressable>
            <View className="flex-row border-b border-[#e6ece8]">
              {["Details", "Size & Fit", "Reviews"].map((t) => (
                <Pressable
                  key={t}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: tab === t }}
                  onPress={() => {
                    setTab(t);
                    expand();
                  }}
                  className={
                    "flex-1 items-center border-b-2 py-2 " +
                    (tab === t ? "border-[#20ac89]" : "border-transparent")
                  }
                >
                  <Text
                    className={
                      "text-xs " +
                      (tab === t
                        ? "font-semibold text-emerald-700"
                        : "text-slate-500")
                    }
                  >
                    {t}
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
        footer={
          <View className="flex-row gap-3">
            <View className="flex-1">
              <Button
                title="Chat"
                outline
                onPress={() => router.push("/chat")}
              />
            </View>
            <View className="flex-1">
              <Button
                title="Rent now"
                disabled={!selected}
                onPress={() => {
                  if (selected)
                    router.push({
                      pathname: "/checkout",
                      params: {
                        productId: product.id,
                        variantId: selected.variant_id,
                      },
                    });
                }}
              />
            </View>
          </View>
        }
      >
        {product.images.length > 1 && (
          <View className="mt-4 flex-row flex-wrap gap-2">
            {product.images.map((i, index) => (
              <Pressable
                key={i.id}
                accessibilityRole="button"
                accessibilityLabel={"Show photo " + (index + 1)}
                accessibilityState={{ selected: image?.id === i.id }}
                onPress={() => setImageId(i.id)}
                style={{
                  borderWidth: 2,
                  borderColor: image?.id === i.id ? "#20ac89" : "transparent",
                  borderRadius: 10,
                }}
              >
                <CatalogImage
                  uri={i.url}
                  label={"Photo " + (index + 1)}
                  style={{ width: 50, height: 60, borderRadius: 8 }}
                />
              </Pressable>
            ))}
          </View>
        )}
        {tab === "Details" ? (
          <>
            <Heading>About this item</Heading>
            <Note>{product.description || "No description provided."}</Note>
            <View className="rounded-xl bg-[#e9f7f0] p-4">
              <Text className="font-semibold text-emerald-800">
                Product quality
              </Text>
              <Row label="Category" value={product.category} />
              <Row label="Condition" value={product.condition} />
              <Row
                label="Security deposit"
                value={money(product.security_deposit)}
              />
            </View>
          </>
        ) : tab === "Size & Fit" ? (
          <>
            <Heading>Size & fit</Heading>
            <SizeGuideButton
              value={product.size_guide}
              sizes={product.variants.map((v) => v.size)}
            />
            {product.variants.map((v) => (
              <Text
                key={v.variant_id}
                className="border-b border-slate-100 py-3 text-slate-600"
              >
                {v.size} · {v.color}
                {v.quantity === 0 ? " · Out of stock" : ""}
              </Text>
            ))}
          </>
        ) : (
          <>
            <Heading>Customer reviews</Heading>
            <ReviewList itemId={product.id} />
          </>
        )}
        <Heading>Available sizes</Heading>
        <View className="mb-6 flex-row flex-wrap gap-2">
          {product.variants.map((v) => (
            <Pressable
              key={v.variant_id}
              accessibilityRole="button"
              accessibilityLabel={`Select ${v.size} ${v.color}`}
              accessibilityState={{
                selected: selected?.variant_id === v.variant_id,
                disabled: v.quantity === 0,
              }}
              disabled={v.quantity === 0}
              onPress={() => setSelection(v.variant_id)}
              className={`min-w-12 items-center rounded-lg border px-3 py-3 ${v.quantity === 0 ? "border-gray-200 bg-gray-100" : selected?.variant_id === v.variant_id ? "border-[#20ac89] bg-[#20ac89]" : "border-[#cfe8dc]"}`}
            >
              <Text
                className={
                  selected?.variant_id === v.variant_id
                    ? "text-white"
                    : "text-emerald-700"
                }
              >
                {v.size} · {v.color}
              </Text>
            </Pressable>
          ))}
        </View>
        {!available.length && <Note>No variants are currently in stock.</Note>}
        <Note>
          Choose your rental dates at checkout to check size availability.
        </Note>
      </ProductSheet>
    </View>
  );
}
