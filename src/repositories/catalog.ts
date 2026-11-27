import type { QueryData } from "@supabase/supabase-js";
import {
  type Client,
  type Row,
  PAGE_SIZE,
  pageOf,
  checkError,
  imageUrl,
  imageOrder,
  isUuid,
  literalPattern,
} from "./shared";
const listingQuery = (client: Client) =>
  client
    .from("items")
    .select(
      `
 item_id,item_name,description,size_guide,rental_price,security_deposit,condition,status,category_id,shop_id,
 category:categories(category_id,category_name),
 shop:shops!inner(shop_id,shop_name,address,description,opening_time,closing_time,shop_status,phone_number,email),
 images:item_images(image_id,storage_path,is_primary,display_order)
`,
    )
    .eq("status", "available")
    .eq("shop.shop_status", "active");
type ItemRecord = QueryData<ReturnType<typeof listingQuery>>[number];
export type Product = ReturnType<typeof toProduct>;
function toProduct(client: Client, row: ItemRecord) {
  const images = [...row.images]
    .sort(imageOrder)
    .map((i) => ({ id: i.image_id, url: imageUrl(client, i.storage_path) }));
  return {
    ...row,
    id: row.item_id,
    name: row.item_name,
    price: row.rental_price,
    category: row.category?.category_name ?? "Uncategorized",
    categoryId: row.category_id,
    imageUrl: images[0]?.url ?? null,
    images,
    rating: null as number | null,
  };
}
export type CatalogFilters = {
  query?: string;
  categoryId?: string;
  shopId?: string;
  ids?: string[];
  page?: number;
};
export function createCatalogRepository(client: Client) {
  async function withRatings(products: Product[], signal?: AbortSignal) {
    if (!products.length) return products;
    const { data, error } = await client
      .rpc("item_rating_stats", { p_item_ids: products.map((p) => p.id) })
      .abortSignal(signal ?? new AbortController().signal);
    checkError(error);
    const ratings = new Map((data ?? []).map((r) => [r.item_id, r]));
    return products.map((p) => ({
      ...p,
      rating:
        (ratings.get(p.id)?.review_count ?? 0) > 0
          ? ratings.get(p.id)!.rating
          : null,
    }));
  }
  return {
    async categories(signal?: AbortSignal) {
      const { data, error } = await client
        .from("categories")
        .select("*")
        .order("category_name")
        .abortSignal(signal ?? new AbortController().signal);
      checkError(error);
      return data ?? [];
    },
    async list(filters: CatalogFilters = {}, signal?: AbortSignal) {
      const page = Math.max(0, Math.floor(filters.page ?? 0));
      if (filters.ids?.length === 0) return pageOf<Product>([]);
      let query = listingQuery(client).order("item_name").order("item_id");
      if (filters.categoryId)
        query = query.eq("category_id", filters.categoryId);
      if (filters.shopId) query = query.eq("shop_id", filters.shopId);
      if (filters.ids) query = query.in("item_id", filters.ids.filter(isUuid));
      const term = filters.query?.trim().slice(0, 100);
      if (term) {
        const pattern = literalPattern(term);
        const { data: categories, error } = await client
          .from("categories")
          .select("category_id")
          .ilike("category_name", pattern)
          .abortSignal(signal ?? new AbortController().signal);
        checkError(error);
        const categoryIds = (categories ?? []).map((c) => c.category_id);
        query = categoryIds.length
          ? query.or(
              "item_name.ilike." +
                JSON.stringify(pattern) +
                ",category_id.in.(" +
                categoryIds.join(",") +
                ")",
            )
          : query.ilike("item_name", pattern);
      }
      const { data, error } = await query
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)
        .abortSignal(signal ?? new AbortController().signal);
      checkError(error);
      return pageOf(
        await withRatings(
          (data ?? []).map((row) => toProduct(client, row)),
          signal,
        ),
      );
    },
    async detail(id: string, signal?: AbortSignal) {
      if (!isUuid(id)) return null;
      const { data, error } = await listingQuery(client)
        .eq("item_id", id)
        .abortSignal(signal ?? new AbortController().signal)
        .maybeSingle();
      checkError(error);
      if (!data) return null;
      const variants = await client
        .from("item_variants")
        .select("*")
        .eq("item_id", id)
        .eq("status", "available")
        .order("size")
        .order("color")
        .abortSignal(signal ?? new AbortController().signal);
      checkError(variants.error);
      const order = ["XS", "S", "M", "L", "XL", "XXL"];
      return {
        ...(await withRatings([toProduct(client, data)], signal))[0],
        variants: (variants.data ?? []).sort((a, b) => {
          const aIndex = order.indexOf(a.size),
            bIndex = order.indexOf(b.size);
          return (
            (aIndex < 0 ? 100 : aIndex) - (bIndex < 0 ? 100 : bIndex) ||
            a.size.localeCompare(b.size) ||
            a.color.localeCompare(b.color)
          );
        }),
      };
    },
    async shops(page = 0, signal?: AbortSignal) {
      const { data, error } = await client
        .from("shops")
        .select("*")
        .eq("shop_status", "active")
        .order("shop_name")
        .order("shop_id")
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE)
        .abortSignal(signal ?? new AbortController().signal);
      checkError(error);
      return pageOf(data ?? []);
    },
    async shop(id: string, signal?: AbortSignal): Promise<Row<"shops"> | null> {
      if (!isUuid(id)) return null;
      const { data, error } = await client
        .from("shops")
        .select("*")
        .eq("shop_id", id)
        .eq("shop_status", "active")
        .abortSignal(signal ?? new AbortController().signal)
        .maybeSingle();
      checkError(error);
      return data;
    },
  };
}
export type ProductDetail = NonNullable<
  Awaited<ReturnType<ReturnType<typeof createCatalogRepository>["detail"]>>
>;
