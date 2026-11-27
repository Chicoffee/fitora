import { Text } from "./typography";
import { useState } from "react";
import {
  Animated,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Icon } from "./ui";
import { calendarLabel, calendarMonth, shiftMonth } from "../lib/calendar";
import { usePopupMotion } from "../hooks/use-popup-motion";

export function CalendarField({
  label,
  value,
  minimum,
  maximum,
  disabled,
  onChange,
  isUnavailable,
}: {
  label: string;
  value: string;
  minimum: string;
  maximum: string;
  disabled: boolean;
  onChange: (date: string) => void;
  isUnavailable?: (date: string) => boolean;
}) {
  const [open, setOpen] = useState(false);
  const { present, progress, reduceMotion } = usePopupMotion(open && !disabled);
  const [draft, setDraft] = useState(value);
  const [month, setMonth] = useState(value.slice(0, 7));
  function show() {
    Keyboard.dismiss();
    const initial =
      value < minimum ? minimum : value > maximum ? maximum : value;
    setDraft(initial);
    setMonth(initial.slice(0, 7));
    setOpen(true);
  }
  const previousDisabled = month <= minimum.slice(0, 7);
  const nextDisabled = month >= maximum.slice(0, 7);
  return (
    <View style={{ marginBottom: 16 }}>
      <Text className="mb-2 text-sm font-semibold text-slate-700">{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Choose ${label.toLowerCase()}`}
        accessibilityValue={{ text: calendarLabel(value) }}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={show}
        style={{
          minHeight: 48,
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderWidth: 1,
          borderColor: "#dce5e0",
          backgroundColor: "#f6f8f7",
          borderRadius: 12,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <Text style={{ color: "#20392e", fontSize: 16 }}>
          {calendarLabel(value)}
        </Text>
        <Icon name="calendar-outline" color="#16846b" />
      </Pressable>
      <Modal
        visible={present}
        transparent
        animationType="none"
        onRequestClose={() => setOpen(false)}
      >
        <SafeAreaView
          style={{
            flex: 1,
            justifyContent: "center",
            padding: 16,
          }}
        >
          <Animated.View
            pointerEvents="none"
            style={{
              position: "absolute",
              inset: 0,
              backgroundColor: "#00000066",
              opacity: progress,
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss calendar"
            onPress={() => setOpen(false)}
            style={{ position: "absolute", inset: 0 }}
          />
          <Animated.View
            accessibilityViewIsModal
            testID="date-calendar"
            style={{
              backgroundColor: "white",
              borderRadius: 24,
              padding: 16,
              maxWidth: 420,
              width: "100%",
              alignSelf: "center",
              maxHeight: "100%",
              opacity: progress,
              transform: [
                {
                  scale: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [reduceMotion ? 1 : 0.96, 1],
                  }),
                },
              ],
            }}
          >
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text
                accessibilityRole="header"
                style={{ fontSize: 20, fontWeight: "700", color: "#20392e" }}
              >
                {label}
              </Text>
              <Text style={{ fontSize: 12, color: "#708178", marginTop: 5 }}>
                Choose a date · Philippine calendar
              </Text>
              {isUnavailable && (
                <Text style={{ fontSize: 12, color: "#708178", marginTop: 5 }}>
                  Crossed-out dates are unavailable for this selection.
                </Text>
              )}
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginVertical: 12,
                }}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Previous month"
                  accessibilityState={{ disabled: previousDisabled }}
                  disabled={previousDisabled}
                  onPress={() => setMonth(shiftMonth(month, -1))}
                  style={{ padding: 10, opacity: previousDisabled ? 0.3 : 1 }}
                >
                  <Icon name="chevron-back" />
                </Pressable>
                <Text
                  accessibilityLiveRegion="polite"
                  style={{ fontSize: 16, fontWeight: "600", color: "#20392e" }}
                >
                  {new Date(month + "-01T12:00:00Z").toLocaleDateString(
                    "en-PH",
                    { month: "long", year: "numeric", timeZone: "UTC" },
                  )}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Next month"
                  accessibilityState={{ disabled: nextDisabled }}
                  disabled={nextDisabled}
                  onPress={() => setMonth(shiftMonth(month, 1))}
                  style={{ padding: 10, opacity: nextDisabled ? 0.3 : 1 }}
                >
                  <Icon name="chevron-forward" />
                </Pressable>
              </View>
              <View style={{ flexDirection: "row" }}>
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                  (day) => (
                    <Text
                      key={day}
                      style={{
                        width: "14.285714%",
                        textAlign: "center",
                        color: "#708178",
                        fontSize: 11,
                        paddingBottom: 8,
                      }}
                    >
                      {day}
                    </Text>
                  ),
                )}
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                {calendarMonth(month).map((date, i) => {
                  const unavailable = !!date && !!isUnavailable?.(date);
                  const blocked =
                    !date || date < minimum || date > maximum || unavailable;
                  return (
                    <View
                      key={date ?? `blank-${i}`}
                      style={{ width: "14.285714%", padding: 2 }}
                    >
                      {date ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={calendarLabel(date)}
                          accessibilityState={{
                            selected: date === draft,
                            disabled: blocked,
                          }}
                          disabled={blocked}
                          onPress={() => setDraft(date)}
                          style={{
                            minHeight: 40,
                            justifyContent: "center",
                            alignItems: "center",
                            borderRadius: 20,
                            backgroundColor:
                              date === draft && !blocked
                                ? "#20ac89"
                                : "transparent",
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 14,
                              textDecorationLine: unavailable
                                ? "line-through"
                                : "none",
                              color: blocked
                                ? "#c4cdc7"
                                : date === draft
                                  ? "white"
                                  : "#20392e",
                              fontWeight: date === draft ? "700" : "400",
                            }}
                          >
                            {Number(date.slice(-2))}
                          </Text>
                        </Pressable>
                      ) : (
                        <View style={{ height: 40 }} />
                      )}
                    </View>
                  );
                })}
              </View>
              <Text
                style={{
                  color: "#16846b",
                  textAlign: "center",
                  marginVertical: 12,
                }}
              >
                {calendarLabel(draft)}
              </Text>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Button
                    title="Cancel"
                    outline
                    onPress={() => setOpen(false)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    title="Select date"
                    disabled={
                      draft < minimum ||
                      draft > maximum ||
                      !!isUnavailable?.(draft)
                    }
                    onPress={() => {
                      onChange(draft);
                      setOpen(false);
                    }}
                  />
                </View>
              </View>
            </ScrollView>
          </Animated.View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}
