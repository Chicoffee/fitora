import { useCallback, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { OwnerPage } from "../../components/owner-ui";
import { Row, Note, Button } from "../../components/ui";
import { DataState, Pagination } from "../../components/data-state";
import { useOwner } from "../../state/owner";
import { useResource } from "../../hooks/use-resource";
import { ownerRepository } from "../../repositories";
import { money } from "../../lib/format";
import { statusLabel } from "../../repositories/shared";
import { paymentLabels } from "../../repositories/booking";
export default function Transactions() {
  const { shop } = useOwner();
  const id = shop.shop_id;
  const [page, setPage] = useState(0);
  const result = useResource(
    useCallback(
      (signal: AbortSignal) => ownerRepository().transactions(id, page, signal),
      [id, page],
    ),
  );
  return (
    <OwnerPage title="Transactions" back>
      <Note>
        Simulation history only. These entries do not represent money received.
      </Note>
      <DataState
        {...result}
        empty={!result.data?.rows.length}
        emptyText="No transactions yet."
      />
      {result.data?.rows.map((p) => (
        <View
          key={p.payment_id}
          className="mb-4 rounded-2xl border border-[#e3ebe5] p-4"
        >
          <Row label={p.rental.reservation_reference} value={money(p.amount)} />
          <Row label="Method" value={paymentLabels[p.payment_method]} />
          <Row label="Status" value={statusLabel(p.payment_status)} />
          <Row
            label="Recorded"
            value={new Date(p.created_at).toLocaleDateString("en-PH", {
              timeZone: "Asia/Manila",
            })}
          />
          <Button
            title="View booking"
            outline
            onPress={() =>
              router.push({
                pathname: "/owner/booking/[id]",
                params: { id: p.rental.rental_id },
              })
            }
          />
        </View>
      ))}
      <Pagination
        page={page}
        hasMore={result.data?.hasMore ?? false}
        loading={result.loading}
        onChange={setPage}
      />
    </OwnerPage>
  );
}
