import { Text } from "./typography";
import { View } from "react-native";
import { Skeleton, type SkeletonVariant } from "./skeleton";
import { Button, Note } from "./ui";
export function DataState({
  loading,
  error,
  retry,
  empty,
  emptyText = "Nothing here yet.",
  skeleton = "list",
}: {
  loading: boolean;
  error: string | null;
  retry: () => void;
  empty?: boolean;
  emptyText?: string;
  skeleton?: SkeletonVariant;
}) {
  if (loading) return <Skeleton variant={skeleton} />;
  if (error)
    return (
      <View className="gap-3 py-5">
        <Text accessibilityRole="alert" className="text-red-600">
          Could not load this content. Check your connection and try again.
        </Text>
        <Button title="Try again" outline onPress={retry} />
      </View>
    );
  return empty ? <Note>{emptyText}</Note> : null;
}
export function Pagination({
  page,
  hasMore,
  loading,
  onChange,
}: {
  page: number;
  hasMore: boolean;
  loading: boolean;
  onChange: (page: number) => void;
}) {
  if (page === 0 && !hasMore) return null;
  return (
    <View className="my-4 flex-row items-center justify-between gap-3">
      <Button
        title="Previous"
        disabled={page === 0 || loading}
        outline
        onPress={() => onChange(page - 1)}
      />
      <Text className="text-slate-500">Page {page + 1}</Text>
      <Button
        title="Next"
        disabled={!hasMore || loading}
        outline
        onPress={() => onChange(page + 1)}
      />
    </View>
  );
}
