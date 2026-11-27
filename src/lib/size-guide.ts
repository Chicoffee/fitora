export const measurementLabels = {
  bust: "Bust",
  chest: "Chest",
  waist: "Waist",
  hips: "Hips",
  shoulder: "Shoulder",
  sleeve: "Sleeve",
  inseam: "Inseam",
  length: "Length",
};
export type Measurement = keyof typeof measurementLabels;
export type SizeGuide = {
  unit: "cm" | "in";
  basis: "body" | "garment";
  rows: { size: string; measurements: Partial<Record<Measurement, number>> }[];
  image_path: string | null;
};
export const emptyGuide = (): SizeGuide => ({
  unit: "cm",
  basis: "body",
  rows: [],
  image_path: null,
});
export type GuideDraft = Omit<SizeGuide, "rows"> & {
  rows: { size: string; measurements: Partial<Record<Measurement, string>> }[];
};
export function guideDraft(guide: SizeGuide): GuideDraft {
  return {
    ...guide,
    rows: guide.rows.map((row) => ({
      ...row,
      measurements: Object.fromEntries(
        Object.entries(row.measurements).map(([k, n]) => [k, String(n)]),
      ),
    })),
  };
}
export function buildGuide(draft: GuideDraft, sizes: string[]): SizeGuide {
  const rows: SizeGuide["rows"] = [];
  for (const size of [...new Set(sizes.map((s) => s.trim()).filter(Boolean))]) {
    const source = draft.rows.find((row) => row.size === size);
    const measurements: SizeGuide["rows"][number]["measurements"] = {};
    for (const key of Object.keys(measurementLabels) as Measurement[]) {
      const text = source?.measurements[key]?.trim();
      if (!text) continue;
      if (
        !/^\d+(\.\d{1,2})?$/.test(text) ||
        Number(text) <= 0 ||
        Number(text) > 1000
      )
        throw new Error(
          `${size}: ${measurementLabels[key]} must be greater than 0 and at most 1000, with up to 2 decimal places.`,
        );
      measurements[key] = Number(text);
    }
    if (Object.keys(measurements).length) rows.push({ size, measurements });
  }
  return { ...draft, rows };
}
export function parseSizeGuide(value: unknown): SizeGuide {
  if (
    !value ||
    typeof value !== "object" ||
    !("unit" in value) ||
    !("basis" in value) ||
    !("rows" in value)
  )
    return emptyGuide();
  if (
    (value.unit !== "cm" && value.unit !== "in") ||
    (value.basis !== "body" && value.basis !== "garment") ||
    !Array.isArray(value.rows)
  )
    return emptyGuide();
  const rows: SizeGuide["rows"] = [];
  for (const row of value.rows) {
    if (
      !row ||
      typeof row !== "object" ||
      typeof row.size !== "string" ||
      !row.measurements ||
      typeof row.measurements !== "object"
    )
      continue;
    const measurements: SizeGuide["rows"][number]["measurements"] = {};
    for (const key of Object.keys(measurementLabels) as Measurement[]) {
      const n: unknown = row.measurements[key];
      if (typeof n === "number" && Number.isFinite(n) && n > 0 && n <= 1000)
        measurements[key] = n;
    }
    if (Object.keys(measurements).length)
      rows.push({ size: row.size, measurements });
  }
  return {
    unit: value.unit,
    basis: value.basis,
    rows,
    image_path:
      "image_path" in value && typeof value.image_path === "string"
        ? value.image_path
        : null,
  };
}
export function suggestedMeasurements(category: string): Measurement[] {
  if (/dress|gown|skirt/i.test(category))
    return ["bust", "waist", "hips", "length"];
  if (/trouser|pant|short/i.test(category))
    return ["waist", "hips", "inseam", "length"];
  return ["chest", "waist", "shoulder", "sleeve", "length"];
}
export function convertGuide(
  guide: SizeGuide,
  unit: SizeGuide["unit"],
): SizeGuide {
  if (unit === guide.unit) return guide;
  const factor = unit === "cm" ? 2.54 : 1 / 2.54;
  return {
    ...guide,
    unit,
    rows: guide.rows.map((row) => ({
      ...row,
      measurements: Object.fromEntries(
        Object.entries(row.measurements).map(([k, n]) => [
          k,
          Math.round(n * factor * 100) / 100,
        ]),
      ),
    })),
  };
}
