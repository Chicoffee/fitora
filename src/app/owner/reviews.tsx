import { OwnerPage } from "../../components/owner-ui";
import { ReviewList } from "../../components/reviews";
import { useOwner } from "../../state/owner";
export default function Screen() {
  const { shop } = useOwner();
  return (
    <OwnerPage title="Reviews" back>
      <ReviewList shopId={shop.shop_id} />
    </OwnerPage>
  );
}
