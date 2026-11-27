import { Text } from "./typography";
import { SizeGuideEditor } from "./size-guide-editor";
import { buildGuide, guideDraft, parseSizeGuide } from "../lib/size-guide";
import { useRef, useState } from "react";
import { Image, Pressable, View } from "react-native";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { randomUUID } from "expo-crypto";
import { Button, Field, Heading, Icon, Note } from "./ui";
import { OwnerPage } from "./owner-ui";
import { CatalogImage } from "./catalog-image";
import { ownerRepository } from "../repositories";
import {
  type OwnerItem,
  type ItemDraft,
  type VariantDraft,
  type PhotoDraft,
} from "../repositories/owner";
import { type Row, imageUrl } from "../repositories/shared";
import { authClient } from "../lib/supabase";
import { useOwner } from "../state/owner";
import { readPhoto } from "../lib/read-photo";
type Photo = PhotoDraft & { uri?: string; mime?: string };
const standardSizes = ["XS", "S", "M", "L", "XL"];
export function OwnerItemForm({
  item,
  categories,
}: {
  item: OwnerItem | null;
  categories: Row<"categories">[];
}) {
  const { shop } = useOwner();
  const [id] = useState(() => item?.item_id ?? randomUUID());
  const [name, setName] = useState(item?.item_name ?? "");
  const [price, setPrice] = useState(String(item?.rental_price ?? ""));
  const [deposit, setDeposit] = useState(String(item?.security_deposit ?? 0));
  const [description, setDescription] = useState(item?.description ?? "");
  const [category, setCategory] = useState(
    item?.category_id ?? categories[0]?.category_id ?? "",
  );
  const [status, setStatus] = useState<ItemDraft["status"]>(
    item?.status ?? "draft",
  );
  const [condition, setCondition] = useState<ItemDraft["condition"]>(
    item?.condition ?? "good",
  );
  const [variants, setVariants] = useState<VariantDraft[]>(
    () =>
      item?.variants.map((v) => ({
        variant_id: v.variant_id,
        size: v.size,
        color: v.color,
        quantity: v.quantity,
        status: v.status,
      })) ?? [],
  );
  const existingIds = new Set(item?.variants.map((v) => v.variant_id) ?? []);
  const [photos, setPhotos] = useState<Photo[]>(
    () =>
      item?.images.map((p) => ({
        image_id: p.image_id,
        storage_path: p.storage_path,
      })) ?? [],
  );
  const [guide, setGuide] = useState(() =>
    guideDraft(parseSizeGuide(item?.size_guide)),
  );
  const [guidePhoto, setGuidePhoto] = useState<Photo | null>(null);
  const uploaded = useRef(new Set<string>());
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const disabled = busy || shop.shop_status === "suspended";
  function patchVariant(index: number, fields: Partial<VariantDraft>) {
    setVariants((prev) =>
      prev.map((v, i) => (i === index ? { ...v, ...fields } : v)),
    );
  }
  async function pick(forGuide = false) {
    if (!forGuide && photos.length >= 8) {
      setError("Use at most 8 photos.");
      return;
    }
    setError("");
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.8,
        exif: false,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      const mime = asset.mimeType ?? "image/jpeg";
      if (!["image/jpeg", "image/png", "image/webp"].includes(mime))
        throw new Error("Choose a JPEG, PNG or WebP photo.");
      if (asset.fileSize && asset.fileSize > 6 * 1024 * 1024)
        throw new Error("Choose a photo smaller than 6 MB.");
      const photoId = randomUUID();
      const ext =
        mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
      if (forGuide) {
        const path = shop.shop_id + "/" + photoId + "." + ext;
        setGuidePhoto({
          image_id: photoId,
          storage_path: path,
          uri: asset.uri,
          mime,
        });
        setGuide((prev) => ({ ...prev, image_path: path }));
        return;
      }
      setPhotos((prev) => [
        ...prev,
        {
          image_id: photoId,
          storage_path: shop.shop_id + "/" + photoId + "." + ext,
          uri: asset.uri,
          mime,
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to select photo.");
    }
  }
  async function save() {
    if (saving.current) return;
    const validMoney = (s: string) =>
      /^\d+(\.\d{1,2})?$/.test(s) && Number(s) <= 9999999999.99;
    if (
      !name.trim() ||
      !category ||
      !validMoney(price) ||
      !validMoney(deposit) ||
      !variants.length ||
      variants.some(
        (v) =>
          !v.size.trim() ||
          !v.color.trim() ||
          !Number.isInteger(v.quantity) ||
          v.quantity < 0,
      )
    ) {
      setError(
        "Enter a name, category, valid prices and at least one size/color with a whole stock quantity.",
      );
      return;
    }
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const sizeGuide = buildGuide(
        guide,
        variants.map((v) => v.size),
      );
      const repo = ownerRepository();
      for (const p of [...photos, ...(guidePhoto ? [guidePhoto] : [])]) {
        if (p.uri && !uploaded.current.has(p.storage_path)) {
          const { bytes, mime } = await readPhoto(p.uri);
          await repo.uploadPhoto(p.storage_path, bytes, mime);
          uploaded.current.add(p.storage_path);
        }
      }
      await repo.saveItem(
        shop.shop_id,
        id,
        {
          size_guide: { ...sizeGuide },
          item_name: name.trim(),
          category_id: category,
          description,
          rental_price: Number(price),
          security_deposit: Number(deposit),
          condition,
          status,
        },
        variants,
        photos.map((p) => ({
          image_id: p.image_id,
          storage_path: p.storage_path,
        })),
      );
      const retained = new Set([
        ...photos.map((p) => p.storage_path),
        sizeGuide.image_path,
      ]);
      const removed = [
        ...(item?.images.map((i) => i.storage_path) ?? []),
        ...(parseSizeGuide(item?.size_guide).image_path
          ? [parseSizeGuide(item?.size_guide).image_path!]
          : []),
        ...uploaded.current,
      ].filter((p) => !retained.has(p));
      // Detached photos can be cleaned up independently; never hide a successful save.
      void repo.removeUnusedPhotos(removed).catch(() => {});
      router.replace("/owner/inventory");
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Unable to save item. Retry to safely update the same item.",
      );
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  return (
    <OwnerPage
      title={item ? "Edit item" : "Add item"}
      back
      floatingAction={
        <View style={{ alignItems: "flex-end", maxWidth: "100%", gap: 12 }}>
          {!!error && (
            <Text
              accessibilityRole="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-3 text-red-700"
              style={{ maxWidth: 340 }}
            >
              {error}
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={busy ? "Saving item..." : "Save item"}
            accessibilityState={{ disabled, busy }}
            disabled={disabled}
            onPress={() => {
              void save();
            }}
            className={
              "min-h-14 flex-row items-center justify-center gap-2 rounded-full px-5 py-4 " +
              (disabled ? "bg-gray-200" : "bg-[#20ac89]")
            }
            style={{
              elevation: 5,
              shadowColor: "#20392e",
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: 0.18,
              shadowRadius: 6,
            }}
          >
            <Icon name="save-outline" color={disabled ? "#708178" : "white"} />
            <Text
              className={
                "font-semibold " + (disabled ? "text-gray-500" : "text-white")
              }
            >
              {busy ? "Saving item..." : "Save item"}
            </Text>
          </Pressable>
        </View>
      }
    >
      <Heading>Photos</Heading>
      <Note>
        The first photo is the primary image. Up to 8 photos, 6 MB each.
      </Note>
      <View className="mb-3 flex-row flex-wrap gap-3">
        {photos.map((p, index) => (
          <View key={p.image_id} style={{ width: 95 }}>
            {p.uri ? (
              <Image
                source={{ uri: p.uri }}
                style={{ width: 95, height: 110, borderRadius: 12 }}
              />
            ) : (
              <CatalogImage
                uri={imageUrl(authClient(), p.storage_path)}
                label={"Item photo " + (index + 1)}
                style={{ width: 95, height: 110, borderRadius: 12 }}
              />
            )}
            <Pressable
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={"Remove photo " + (index + 1)}
              onPress={() =>
                setPhotos((prev) =>
                  prev.filter((i) => i.image_id !== p.image_id),
                )
              }
              className="p-2"
            >
              <Text className="text-red-600">Remove</Text>
            </Pressable>
            {index > 0 && (
              <Pressable
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel={"Make photo " + (index + 1) + " primary"}
                onPress={() =>
                  setPhotos((prev) => [
                    p,
                    ...prev.filter((i) => i.image_id !== p.image_id),
                  ])
                }
              >
                <Text className="text-emerald-700">Make primary</Text>
              </Pressable>
            )}
          </View>
        ))}
      </View>
      <Button
        title="Add photos"
        outline
        disabled={disabled || photos.length >= 8}
        onPress={() => {
          void pick();
        }}
      />
      <Heading>Item information</Heading>
      <Field
        label="Item name"
        value={name}
        onChangeText={setName}
        editable={!disabled}
        maxLength={150}
      />
      <Field
        label="Rental price per day (PHP)"
        value={price}
        onChangeText={setPrice}
        keyboardType="decimal-pad"
        editable={!disabled}
      />
      <Field
        label="Security deposit (PHP)"
        value={deposit}
        onChangeText={setDeposit}
        keyboardType="decimal-pad"
        editable={!disabled}
      />
      <Heading>Category / tags</Heading>
      <View className="mb-3 flex-row flex-wrap gap-2">
        {categories.map((c) => (
          <Button
            key={c.category_id}
            title={c.category_name}
            outline={category !== c.category_id}
            disabled={disabled}
            onPress={() => setCategory(c.category_id)}
          />
        ))}
      </View>
      <Note>
        One category is supported. Additional tags are not available yet.
      </Note>
      <Field
        label="Description"
        value={description}
        onChangeText={setDescription}
        multiline
        editable={!disabled}
      />
      <Heading>Item status</Heading>
      <View className="mb-3 flex-row flex-wrap gap-2">
        {(["draft", "available", "unavailable", "archived"] as const).map(
          (s) => (
            <Button
              key={s}
              title={s}
              outline={status !== s}
              disabled={disabled}
              onPress={() => setStatus(s)}
            />
          ),
        )}
      </View>
      <Heading>Condition</Heading>
      <View className="mb-3 flex-row flex-wrap gap-2">
        {(["new", "excellent", "good", "fair"] as const).map((s) => (
          <Button
            key={s}
            title={s}
            outline={condition !== s}
            disabled={disabled}
            onPress={() => setCondition(s)}
          />
        ))}
      </View>
      <Heading>Available sizes</Heading>
      <View className="mb-3 flex-row flex-wrap gap-2">
        {standardSizes.map((size) => (
          <Button
            key={size}
            title={"Add " + size}
            outline
            disabled={disabled || variants.length >= 50}
            onPress={() =>
              setVariants((prev) => [
                ...prev,
                {
                  variant_id: randomUUID(),
                  size,
                  color: "",
                  quantity: 1,
                  status: "available",
                },
              ])
            }
          />
        ))}
      </View>
      {variants.map((v, index) => (
        <View
          key={v.variant_id}
          className="mb-4 rounded-xl border border-[#e3ebe5] p-4"
        >
          <Field
            label={"Size " + (index + 1)}
            value={v.size}
            editable={!disabled && !existingIds.has(v.variant_id)}
            onChangeText={(size) => patchVariant(index, { size })}
          />
          <Field
            label={"Color " + (index + 1)}
            value={v.color}
            editable={!disabled && !existingIds.has(v.variant_id)}
            onChangeText={(color) => patchVariant(index, { color })}
          />
          <Field
            label={"Stock quantity " + (index + 1)}
            value={Number.isNaN(v.quantity) ? "" : String(v.quantity)}
            keyboardType="number-pad"
            editable={!disabled}
            onChangeText={(s) =>
              patchVariant(index, { quantity: s === "" ? NaN : Number(s) })
            }
          />
          <View className="flex-row flex-wrap gap-2">
            {(["available", "unavailable", "archived"] as const).map((s) => (
              <Button
                key={s}
                title={s}
                outline={v.status !== s}
                disabled={disabled}
                onPress={() => patchVariant(index, { status: s })}
              />
            ))}
          </View>
          {!existingIds.has(v.variant_id) && (
            <Button
              title={"Remove size " + (index + 1)}
              outline
              disabled={disabled}
              onPress={() =>
                setVariants((prev) =>
                  prev.filter((x) => x.variant_id !== v.variant_id),
                )
              }
            />
          )}
        </View>
      ))}
      <Note>
        Existing size/color names stay fixed to preserve booking history.
        Archive an old variant and add a new one when needed. Stock cannot be
        reduced below reservations.
      </Note>
      <Heading>Size guide</Heading>
      <SizeGuideEditor
        value={guide}
        onChange={setGuide}
        sizes={variants.map((v) => v.size)}
        category={
          categories.find((c) => c.category_id === category)?.category_name ??
          ""
        }
        disabled={disabled}
      />
      <Heading>Optional guide image</Heading>
      <Note>
        Add a measurement illustration or supplier chart. JPEG, PNG or WebP, up
        to 6 MB. This is separate from product photos.
      </Note>
      {!!guide.image_path && (
        <CatalogImage
          uri={guidePhoto?.uri ?? imageUrl(authClient(), guide.image_path)}
          label="Size guide preview"
          resizeMode="contain"
          style={{ width: "100%", height: 240 }}
        />
      )}
      <View className="my-3 gap-3">
        <Button
          title={guide.image_path ? "Replace guide image" : "Add guide image"}
          outline
          disabled={disabled}
          onPress={() => {
            void pick(true);
          }}
        />
        {!!guide.image_path && (
          <Button
            title="Remove guide image"
            outline
            disabled={disabled}
            onPress={() => {
              setGuidePhoto(null);
              setGuide((prev) => ({ ...prev, image_path: null }));
            }}
          />
        )}
      </View>
    </OwnerPage>
  );
}
