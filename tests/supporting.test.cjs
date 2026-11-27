require("../scripts/register-typescript.cjs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createClient } = require("@supabase/supabase-js");
const {
  createSupportingRepository,
} = require("../src/repositories/supporting.ts");
const { createCatalogRepository } = require("../src/repositories/catalog.ts");
const { reminderPlan } = require("../src/lib/reminder-plan.ts");
const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
function setup(responses) {
  const calls = [];
  let index = 0;
  const client = createClient(
    "https://test.supabase.co",
    "sb_publishable_test",
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async (url, init) => {
          calls.push({
            url: new URL(url),
            body: init?.body ? JSON.parse(init.body) : null,
          });
          const r = responses[index++];
          assert.ok(r, "Unexpected request");
          return new Response(JSON.stringify(r.body), {
            status: r.status ?? 200,
            headers: { "Content-Type": "application/json" },
          });
        },
      },
    },
  );
  return { client, repo: createSupportingRepository(client), calls };
}
test("favorites duplicate insert is idempotent and does not send a forged customer ID", async () => {
  const { repo, calls } = setup([
    { status: 409, body: { code: "23505", message: "duplicate" } },
    { body: null },
  ]);
  await repo.setFavorite(id(1), id(2), true);
  await repo.setFavorite(id(1), id(2), false);
  assert.deepEqual(calls[0].body, { item_id: id(2) });
  assert.equal(calls[1].url.searchParams.get("customer_id"), "eq." + id(1));
});
test("review insert forwards only permitted fields and reports duplicates", async () => {
  const { repo, calls } = setup([
    { status: 409, body: { code: "23505", message: "duplicate" } },
  ]);
  await assert.rejects(
    repo.review({
      rental_id: id(1),
      item_id: id(2),
      rating: 5,
      comment: " Great ",
      customer_id: id(99),
      role: "admin",
    }),
    /already reviewed/,
  );
  assert.deepEqual(calls[0].body, {
    rental_id: id(1),
    item_id: id(2),
    rating: 5,
    comment: "Great",
  });
});
test("inbox queries and read changes explicitly scope recipient", async () => {
  const { repo, calls } = setup([{ body: [] }, { body: null }]);
  await repo.notifications(id(1));
  await repo.markRead(id(1), id(2));
  for (const c of calls)
    assert.equal(c.url.searchParams.get("recipient_id"), "eq." + id(1));
  assert.deepEqual(Object.keys(calls[1].body), ["read_at"]);
});
test("public reviews use sanitized paginated RPC", async () => {
  const { repo, calls } = setup([{ body: [] }]);
  await repo.publicReviews(id(1), 2);
  assert.deepEqual(calls[0].body, { p_item_id: id(1), p_offset: 48 });
});
test("cancellation delegates status/refund to backend", async () => {
  const { repo, calls } = setup([{ body: null }]);
  await repo.cancel(id(1));
  assert.deepEqual(calls[0].body, { p_rental_id: id(1) });
  assert.match(calls[0].url.pathname, /customer_cancel_rental$/);
});
test("rating comes from aggregate RPC, never a fabricated default", async () => {
  const item = {
    item_id: id(1),
    item_name: "Dress",
    images: [],
    shop: { shop_id: id(2) },
    category: null,
  };
  const { client, calls } = setup([
    { body: [item] },
    { body: [{ item_id: id(1), rating: 4.5, review_count: 2 }] },
  ]);
  const list = await createCatalogRepository(client).list();
  assert.equal(list.rows[0].rating, 4.5);
  assert.deepEqual(calls[1].body, { p_item_ids: [id(1)] });
});
test("local reminders use Manila time, future dates only and stay below device schedule limits", () => {
  const now = Date.parse("2026-10-15T00:00:00+08:00");
  const plan = reminderPlan(
    [{ rental_id: id(1), return_date: "2026-10-16" }],
    false,
    now,
  );
  assert.equal(plan.length, 3);
  assert.equal(plan[0].date, Date.parse("2026-10-15T09:00:00+08:00"));
  assert.ok(
    reminderPlan([{ rental_id: id(1), return_date: "2026-10-10" }], true, now)
      .length === 0,
  );
  assert.equal(
    reminderPlan(
      Array.from({ length: 30 }, (_, n) => ({
        rental_id: id(n),
        return_date: "2026-10-16",
      })),
      true,
      now,
    ).length,
    48,
  );
});
