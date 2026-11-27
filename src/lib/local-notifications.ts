import type { ReminderRental } from "./reminder-plan";
export async function localAlertsEnabled(_userId: string): Promise<boolean> {
  return false;
}
export function setNotificationUser(_userId: string | null): void {}
export async function enableLocalAlerts(_userId: string): Promise<void> {
  throw new Error(
    "Device alerts are available in the Android/iOS app. Your inbox works here.",
  );
}
export async function disableLocalAlerts(_userId: string): Promise<void> {}
export async function syncLocalReminders(
  _userId: string,
  _owner: boolean,
  _rentals: ReminderRental[],
): Promise<void> {}
export async function showLocalUpdate(
  _userId: string,
  _notificationId: string,
  _rentalId: string,
  _title: string,
): Promise<void> {}
export function observeNotificationTaps(
  _userId: string,
  _callback: (rentalId: string) => void,
): () => void {
  return () => {};
}
