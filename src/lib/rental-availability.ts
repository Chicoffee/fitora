import { addCalendarDays } from "./calendar";

// Same occupancy boundary as the database: return day + one full cleaning day.
// Availability already accounts for other rentals' buffers; include our own too.
export function rentalRangeAvailable(
  pickup: string,
  returned: string,
  quantity: number,
  days: readonly { calendar_date: string; available_quantity: number }[],
) {
  if (!Number.isInteger(quantity) || quantity < 1 || returned <= pickup)
    return false;
  const byDate = new Map(days.map((day) => [day.calendar_date, day.available_quantity]));
  const end = addCalendarDays(returned, 2);
  for (let day = pickup; day < end; day = addCalendarDays(day, 1)) {
    // Missing dates cannot be assumed available (loading or calendar horizon).
    if ((byDate.get(day) ?? 0) < quantity) return false;
  }
  return true;
}
