import { Text } from "./typography";
import { BetaNotice } from "./beta-notice";
import { isBetaFeature } from "../lib/beta-features";
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { Button, Field, Heading, Note } from "./ui";
import { DataState, Pagination } from "./data-state";
import { supportingRepository } from "../repositories";
import { useResource } from "../hooks/use-resource";
import { useAuth } from "../state/auth";
import type { Rental } from "../repositories/rentals";
function ActiveReviewList({
  itemId,
  shopId,
  customerId,
}: {
  itemId?: string;
  shopId?: string;
  customerId?: string;
}) {
  const [page, setPage] = useState(0);
  const result = useResource(
    useCallback(
      async (signal: AbortSignal) => {
        if (itemId) {
          const data = await supportingRepository().publicReviews(
            itemId,
            page,
            signal,
          );
          return {
            ...data,
            rows: data.rows.map((r) => ({ ...r, name: null as string | null })),
          };
        }
        const data = await supportingRepository().reviews(
          { shopId, customerId },
          page,
          signal,
        );
        return {
          ...data,
          rows: data.rows.map((r) => ({
            ...r,
            name: r.item?.item_name ?? null,
          })),
        };
      },
      [itemId, shopId, customerId, page],
    ),
  );
  return (
    <>
      <DataState
        {...result}
        empty={!result.data?.rows.length}
        emptyText="No verified reviews yet."
      />
      {result.data?.rows.map((review) => (
        <View
          key={review.review_id}
          className="mb-3 rounded-xl border border-[#e3ebe5] p-4"
        >
          <Text className="font-bold text-amber-600">
            {"★".repeat(review.rating)}
            {"☆".repeat(5 - review.rating)}
          </Text>
          <Note>
            Verified renter ·{" "}
            {new Date(review.created_at).toLocaleDateString("en-PH")}
          </Note>
          {review.name && <Text className="font-semibold">{review.name}</Text>}
          <Text className="mt-2 text-slate-700">
            {review.comment || "No written comment."}
          </Text>
        </View>
      ))}
      <Pagination
        page={page}
        hasMore={result.data?.hasMore ?? false}
        loading={result.loading}
        onChange={setPage}
      />
    </>
  );
}
function ReviewForm({
  rentalId,
  itemId,
  name,
  onSaved,
}: {
  rentalId: string;
  itemId: string;
  name: string;
  onSaved: () => void;
}) {
  const [rating, setRating] = useState(5),
    [comment, setComment] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit() {
    setBusy(true);
    setError("");
    try {
      await supportingRepository().review({
        rental_id: rentalId,
        item_id: itemId,
        rating,
        comment,
      });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save review.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <View className="my-3 rounded-xl border border-[#e3ebe5] p-4">
      <Text className="font-semibold">{name}</Text>
      <View className="my-3 flex-row gap-3">
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityLabel={`Rate ${name} ${n} stars`}
            accessibilityState={{ selected: rating === n }}
            disabled={busy}
            onPress={() => setRating(n)}
          >
            <Text className="text-2xl text-amber-500">
              {n <= rating ? "★" : "☆"}
            </Text>
          </Pressable>
        ))}
      </View>
      <Field
        label={`Review ${name}`}
        value={comment}
        onChangeText={setComment}
        multiline
        maxLength={2000}
        editable={!busy}
      />
      {!!error && (
        <Text accessibilityRole="alert" className="mb-3 text-red-700">
          {error}
        </Text>
      )}
      <Button
        title={busy ? "Submitting…" : "Submit review"}
        disabled={busy}
        onPress={() => {
          void submit();
        }}
      />
    </View>
  );
}
function ActiveRentalReviews({ rental: r }: { rental: Rental }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? "";
  const result = useResource(
    useCallback(
      (signal: AbortSignal) =>
        supportingRepository().reviews(
          { rentalId: r.rental_id, customerId: userId },
          0,
          signal,
        ),
      [r.rental_id, userId],
    ),
  );
  const items = [...new Map(r.lines.map((l) => [l.item_id, l])).values()];
  const submitted = result.data?.rows;
  return (
    <>
      <Heading>Review your rented items</Heading>
      <Note>
        One review per item in this completed rental. Reviews are public; avoid
        including private contact or payment information.
      </Note>
      <DataState {...result} />
      {submitted &&
        items.map((l) =>
          submitted.some((rv) => rv.item_id === l.item_id) ? (
            <Note key={l.item_id}>{l.name}: review submitted.</Note>
          ) : (
            <ReviewForm
              key={l.item_id}
              rentalId={r.rental_id}
              itemId={l.item_id}
              name={l.name}
              onSaved={result.retry}
            />
          ),
        )}
    </>
  );
}

export function ReviewList(props: {
  itemId?: string;
  shopId?: string;
  customerId?: string;
}) {
  return isBetaFeature("Reviews") ? (
    <BetaNotice feature="Reviews" />
  ) : (
    <ActiveReviewList {...props} />
  );
}
export function RentalReviews(props: { rental: Rental }) {
  return isBetaFeature("Reviews") ? (
    <BetaNotice feature="Reviews" />
  ) : (
    <ActiveRentalReviews {...props} />
  );
}
