export function addCalendarDays(date: string, days: number) {
  const value = new Date(date + "T12:00:00Z");
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
export function calendarLabel(date: string) {
  return new Date(date + "T12:00:00Z").toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
export function calendarMonth(month: string) {
  const first = new Date(month + "-01T12:00:00Z");
  const count = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate();
  return Array.from(
    { length: Math.ceil((first.getUTCDay() + count) / 7) * 7 },
    (_, i) => {
      const day = i - first.getUTCDay() + 1;
      return day >= 1 && day <= count
        ? `${month}-${String(day).padStart(2, "0")}`
        : null;
    },
  );
}
export function shiftMonth(month: string, offset: number) {
  const date = new Date(month + "-01T12:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}
