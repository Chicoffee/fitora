import { View } from "react-native";
import { Text } from "./typography";
import { RentalDetailSheet } from "./rental-detail-sheet";
import { Button } from "./ui";
export function ConfirmationDialog({ title, busy, error, onConfirm, onClose }: {
  title: string; busy: boolean; error: string; onConfirm: () => void; onClose: () => void;
}) {
  return (
    <RentalDetailSheet title={title} visible onClose={() => { if (!busy) onClose(); }}>
      <View style={{ gap: 12 }}>
        {!!error && <Text accessibilityRole="alert" style={{ color: "#b91c1c" }}>{error}</Text>}
        <Button title={busy ? "Saving..." : "Yes"} disabled={busy} onPress={onConfirm} />
        <Button title="No" outline disabled={busy} onPress={onClose} />
      </View>
    </RentalDetailSheet>
  );
}
