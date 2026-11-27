import { useCallback } from "react";
import { OwnerPage } from "../../components/owner-ui";
import { Row, Heading, Note } from "../../components/ui";
import { DataState } from "../../components/data-state";
import { useOwner } from "../../state/owner";
import { useResource } from "../../hooks/use-resource";
import { supportingRepository } from "../../repositories";
import { useRentalUpdates } from "../../hooks/use-rental-updates";
import { money } from "../../lib/format";
import { BetaNotice } from "../../components/beta-notice";
import { isBetaFeature } from "../../lib/beta-features";
export default function Reports() {
  if (isBetaFeature("Reports")) {
    return (
      <OwnerPage title="Reports" back>
        <BetaNotice feature="Reports" />
      </OwnerPage>
    );
  }
  return <ReportsContent />;
}
function ReportsContent() {
  const { shop } = useOwner();
  const id = shop.shop_id;
  const result = useResource(
    useCallback(
      (signal: AbortSignal) => supportingRepository().analytics(id, signal),
      [id],
    ),
  );
  const d = result.data;
  useRentalUpdates("shop_id", id, result.retry);
  return (
    <OwnerPage title="Reports" back>
      <Heading>All-time shop overview</Heading>
      <DataState skeleton="dashboard" {...result} empty={false} />
      {d && (
        <>
          <Row label="Total rentals" value={String(d.total_rentals)} />
          <Row label="Active rentals" value={String(d.active_rentals)} />
          <Row label="Completed rentals" value={String(d.completed_rentals)} />
          <Row label="Pending rentals" value={String(d.pending_rentals)} />
          <Row label="Overdue rentals" value={String(d.overdue_rentals)} />
          <Row label="Simulated revenue" value={money(d.revenue)} />
          <Note>
            Completed, paid rental/service/delivery amounts only. Deposits,
            refunds and uncollected penalties are excluded. This is simulated
            gross revenue, not net income.
          </Note>
          <Heading>Popular items</Heading>
          {d.popular_items.map((i) => (
            <Row
              key={i.item_id}
              label={i.item_name}
              value={`${i.units_rented} units · ${i.rentals} rentals`}
            />
          ))}
          {!d.popular_items.length && <Note>No picked-up rentals yet.</Note>}
        </>
      )}
    </OwnerPage>
  );
}
