export type ReminderRental = {
  rental_id: string;
  return_date: string;
  owner?: boolean;
};
export type LocalReminder = {
  id: string;
  rentalId: string;
  date: number;
  title: string;
};
export function reminderPlan(
  rentals: ReminderRental[],
  owner: boolean,
  now = Date.now(),
): LocalReminder[] {
  return rentals
    .flatMap((r) => {
      const due = Date.parse(r.return_date + "T09:00:00+08:00");
      if (!Number.isFinite(due)) return [];
      return [
        {
          id: r.rental_id + ":upcoming",
          rentalId: r.rental_id,
          date: due - 86400000,
          title:
            (r.owner ?? owner) ? "Upcoming rental return" : "Return reminder",
        },
        {
          id: r.rental_id + ":due",
          rentalId: r.rental_id,
          date: due,
          title:
            (r.owner ?? owner) ? "Rental return due today" : "Return due today",
        },
        {
          id: r.rental_id + ":overdue",
          rentalId: r.rental_id,
          date: due + 86400000,
          title: "Check overdue rental",
        },
      ];
    })
    .filter((n) => n.date > now)
    .sort((a, b) => a.date - b.date)
    .slice(0, 48);
}
