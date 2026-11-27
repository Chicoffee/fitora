import type { ComponentRef } from "react";
import { Text } from "./typography";
import { useEffect, useRef, useState } from "react";
import {
  Pressable,
  Platform,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import { CatalogImage } from "./catalog-image";
import { Icon } from "./ui";

export function ProductGallery({
  images,
  name,
  selectedId,
  onSelect,
  topInset,
}: {
  images: { id: string; url: string | null }[];
  name: string;
  selectedId: string;
  onSelect: (id: string) => void;
  topInset: number;
}) {
  const window = useWindowDimensions();
  const [width, setWidth] = useState(window.width);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const index = Math.max(
    0,
    images.findIndex((image) => image.id === selectedId),
  );
  useEffect(() => {
    scroll.current?.scrollTo({ x: index * width, animated: false });
  }, [index, width]);
  function move(next: number) {
    if (images[next]) onSelect(images[next].id);
  }
  return (
    <View
      style={{ position: "absolute", inset: 0 }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {images.length ? (
        <ScrollView
          ref={scroll}
          testID="product-photo-gallery"
          horizontal
          pagingEnabled
          directionalLockEnabled
          bounces={false}
          showsHorizontalScrollIndicator={false}
          scrollEnabled={images.length > 1}
          scrollEventThrottle={16}
          onScroll={
            Platform.OS === "web"
              ? (e) => {
                  // React Native Web does not emit momentum-end events.
                  const x = e.nativeEvent.contentOffset.x;
                  const page = Math.round(x / width);
                  if (Math.abs(x - page * width) < 1 && page !== index)
                    move(page);
                }
              : undefined
          }
          onMomentumScrollEnd={(e) =>
            move(
              Math.min(
                images.length - 1,
                Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width)),
              ),
            )
          }
          style={{ flex: 1 }}
        >
          {images.map((image, i) => (
            <CatalogImage
              key={image.id}
              uri={image.url}
              label={`${name}, photo ${i + 1} of ${images.length}`}
              style={{ width, height: "100%" }}
            />
          ))}
        </ScrollView>
      ) : (
        <CatalogImage uri={null} label={name} style={{ flex: 1 }} />
      )}
      {images.length > 1 && (
        <>
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: topInset + 20,
              alignSelf: "center",
              borderRadius: 16,
              backgroundColor: "#20392ecc",
              paddingHorizontal: 12,
              paddingVertical: 6,
            }}
          >
            <Text
              testID="product-photo-count"
              accessibilityLiveRegion="polite"
              accessibilityLabel={`Photo ${index + 1} of ${images.length}`}
              style={{ color: "white", fontSize: 12 }}
            >
              {index + 1} / {images.length}
            </Text>
          </View>
          {([-1, 1] as const).map((direction) => {
            const disabled =
              direction < 0 ? index === 0 : index === images.length - 1;
            return (
              <Pressable
                key={direction}
                accessibilityRole="button"
                accessibilityLabel={
                  direction < 0 ? "Previous photo" : "Next photo"
                }
                accessibilityState={{ disabled }}
                disabled={disabled}
                onPress={() => move(index + direction)}
                style={{
                  position: "absolute",
                  top: "50%",
                  marginTop: -22,
                  ...(direction < 0 ? { left: 16 } : { right: 16 }),
                  width: 44,
                  height: 44,
                  opacity: disabled ? 0.4 : 1,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Icon
                  name={direction < 0 ? "chevron-back" : "chevron-forward"}
                  size={32}
                />
              </Pressable>
            );
          })}
        </>
      )}
    </View>
  );
}
