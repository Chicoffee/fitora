import { Text } from "./typography";
import { useState } from "react";
import { View } from "react-native";
import { Button, Field, Note } from "./ui";
import {
  buildGuide,
  convertGuide,
  guideDraft,
  measurementLabels,
  suggestedMeasurements,
  type GuideDraft,
  type Measurement,
} from "../lib/size-guide";

export function SizeGuideEditor({
  value,
  onChange,
  sizes,
  category,
  disabled,
}: {
  value: GuideDraft;
  onChange: (v: GuideDraft) => void;
  sizes: string[];
  category: string;
  disabled: boolean;
}) {
  const [error, setError] = useState("");
  const [selected, setSelected] = useState("");
  const [more, setMore] = useState(false);
  const unique = [...new Set(sizes.map((s) => s.trim()).filter(Boolean))];
  const size = unique.includes(selected) ? selected : unique[0];
  const row = value.rows.find((r) => r.size === size);
  const fields = more
    ? (Object.keys(measurementLabels) as Measurement[])
    : [
        ...new Set([
          ...suggestedMeasurements(category),
          ...(Object.keys(row?.measurements ?? {}) as Measurement[]),
        ]),
      ];
  function change(key: Measurement, text: string) {
    const next = { size, measurements: { ...row?.measurements, [key]: text } };
    onChange({
      ...value,
      rows: [...value.rows.filter((r) => r.size !== size), next],
    });
  }
  return (
    <View className="gap-3">
      <Note>
        Optional. Select a size, then enter measurements. Blank fields are
        omitted. The same size guide applies to every color of that size.
      </Note>
      <View className="flex-row flex-wrap gap-2">
        {(["cm", "in"] as const).map((unit) => (
          <Button
            key={unit}
            title={unit === "cm" ? "Centimeters" : "Inches"}
            outline={value.unit !== unit}
            disabled={disabled}
            onPress={() => {
              try {
                onChange(
                  guideDraft(convertGuide(buildGuide(value, unique), unit)),
                );
                setError("");
              } catch (e) {
                setError(
                  e instanceof Error ? e.message : "Check the measurements.",
                );
              }
            }}
          />
        ))}
      </View>
      <Note>Changing units converts entered values automatically.</Note>
      <View className="flex-row flex-wrap gap-2">
        {(["body", "garment"] as const).map((basis) => (
          <Button
            key={basis}
            title={
              basis === "body" ? "Body measurements" : "Garment measurements"
            }
            outline={value.basis !== basis}
            disabled={disabled}
            onPress={() => onChange({ ...value, basis })}
          />
        ))}
      </View>
      <View className="flex-row flex-wrap gap-2">
        {unique.map((s) => (
          <Button
            key={s}
            title={s}
            outline={s !== size}
            disabled={disabled}
            onPress={() => setSelected(s)}
          />
        ))}
      </View>
      {!size ? (
        <Note>Add an available size above to enter its measurements.</Note>
      ) : (
        fields.map((key) => (
          <Field
            key={`${size}:${key}`}
            label={`${size} ${measurementLabels[key]} (${value.unit})`}
            keyboardType="decimal-pad"
            value={row?.measurements[key] ?? ""}
            editable={!disabled}
            maxLength={7}
            onChangeText={(text) => change(key, text)}
          />
        ))
      )}
      <Button
        title={
          more ? "Show suggested measurements" : "Show all measurement fields"
        }
        outline
        disabled={disabled}
        onPress={() => setMore(!more)}
      />
      {!!error && (
        <Text accessibilityRole="alert" className="text-red-700">
          {error}
        </Text>
      )}
    </View>
  );
}
