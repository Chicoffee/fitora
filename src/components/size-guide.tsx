import { Text } from "./typography";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { Button, Note } from "./ui";
import { RentalDetailSheet } from "./rental-detail-sheet";
import { CatalogImage } from "./catalog-image";
import { authClient } from "../lib/supabase";
import { imageUrl } from "../repositories/shared";
import {
  measurementLabels,
  parseSizeGuide,
  type Measurement,
} from "../lib/size-guide";

export function SizeGuideButton({
  value,
  sizes,
}: {
  value: unknown;
  sizes: string[];
}) {
  const [open, setOpen] = useState(false);
  const guide = parseSizeGuide(value);
  const rows = guide.rows.filter((row) => sizes.includes(row.size));
  const columns = (Object.keys(measurementLabels) as Measurement[]).filter(
    (key) => rows.some((row) => row.measurements[key] !== undefined),
  );
  if (!rows.length && !guide.image_path)
    return (
      <Note>
        The shop has not added a size guide yet. Ask for measurements before
        reserving.
      </Note>
    );
  return (
    <>
      <Note>
        {guide.basis === "body" ? "Body measurements" : "Garment measurements"}{" "}
        · {guide.unit === "cm" ? "Centimeters" : "Inches"}
      </Note>
      <Button title="View size guide" outline onPress={() => setOpen(true)} />
      <RentalDetailSheet
        title="Size guide"
        visible={open}
        onClose={() => setOpen(false)}
      >
        <Note>
          {guide.basis === "body"
            ? "Compare these values with your body measurements."
            : "Compare these values with a similar garment that fits you well."}{" "}
          All values are in {guide.unit === "cm" ? "centimeters" : "inches"}.
        </Note>
        {!!rows.length && (
          <>
            <Note>
              Swipe across the table to see all measurements. — means not
              provided.
            </Note>
            <ScrollView horizontal>
              <View>
                <View
                  style={{ flexDirection: "row", backgroundColor: "#dff3e9" }}
                >
                  {[
                    "Size",
                    ...columns.map((key) => measurementLabels[key]),
                  ].map((label) => (
                    <Text
                      key={label}
                      style={{
                        width: 90,
                        padding: 12,
                        fontWeight: "700",
                        color: "#20392e",
                      }}
                    >
                      {label}
                    </Text>
                  ))}
                </View>
                {rows.map((row, index) => (
                  <View
                    key={row.size}
                    style={{
                      flexDirection: "row",
                      backgroundColor: index % 2 ? "#f0f4f2" : "white",
                    }}
                  >
                    <Text style={{ width: 90, padding: 12, fontWeight: "600" }}>
                      {row.size}
                    </Text>
                    {columns.map((key) => (
                      <Text key={key} style={{ width: 90, padding: 12 }}>
                        {row.measurements[key] ?? "—"}
                      </Text>
                    ))}
                  </View>
                ))}
              </View>
            </ScrollView>
          </>
        )}
        {!!guide.image_path && (
          <CatalogImage
            uri={imageUrl(authClient(), guide.image_path)}
            label="Shop size guide illustration"
            resizeMode="contain"
            style={{ width: "100%", height: 420, marginTop: 16 }}
          />
        )}
        <Note>
          Measurements are provided by the shop. Fit can vary by fabric and
          style.
        </Note>
      </RentalDetailSheet>
    </>
  );
}
