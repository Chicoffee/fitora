import { Heading, Note, Row } from "./ui";
import { money } from "../lib/format";
import type { Rental } from "../repositories/rentals";
export const eventTime = (date: string) =>
  new Date(date).toLocaleString("en-PH", { timeZone: "Asia/Manila" });
export function RentalEvents({ rental: r }: { rental: Rental }) {
  const ret = r.return_record;
  return (
    <>
      {r.picked_up_at && (
        <Row label="Picked up" value={eventTime(r.picked_up_at)} />
      )}
      {ret && (
        <>
          <Heading>Return inspection</Heading>
          <Row label="Returned" value={eventTime(ret.returned_at)} />
          <Row label="Condition at pickup" value={ret.condition_before} />
          <Row label="Condition on return" value={ret.condition_after} />
          <Row label="Late days" value={String(ret.late_days)} />
          <Row
            label="Agreed late rate / day"
            value={money(ret.late_daily_rate)}
          />
          <Row label="Late fee" value={money(ret.late_fee)} />
          <Row label="Damage fee" value={money(ret.damage_fee)} />
          {!!ret.notes && <Note>{ret.notes}</Note>}
          <Note>
            Return fees are recorded charges. Payment and deposit settlement are
            not processed here.
          </Note>
        </>
      )}
      {r.completed_at && (
        <Row label="Completed" value={eventTime(r.completed_at)} />
      )}
    </>
  );
}
