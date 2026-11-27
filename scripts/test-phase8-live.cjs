require("./register-typescript.cjs");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { createClient } = require("@supabase/supabase-js");
const { createOwnerRepository } = require("../src/repositories/owner.ts");
const { createRentalRepository } = require("../src/repositories/rentals.ts");
const { createBookingRepository } = require("../src/repositories/booking.ts");
const {
  createLifecycleRepository,
} = require("../src/repositories/lifecycle.ts");
const {
  createSupportingRepository,
} = require("../src/repositories/supporting.ts");
const { createMediaRepository } = require("../src/repositories/media.ts");
process.loadEnvFile(".env.local");
process.loadEnvFile(".env.auth-test.local");
assert.equal(
  process.env.EXPO_PUBLIC_SUPABASE_URL,
  "https://pkxuxdkgrdnddfcmmiyw.supabase.co",
  "Live tests are restricted to FITORA Development",
);
assert.ok(
  !fs.existsSync(".tools/phase8-fixtures.json"),
  "Clean up and archive the previous Phase 8 fixture manifest before another run",
);
const make = () =>
  createClient(
    process.env.EXPO_PUBLIC_SUPABASE_URL,
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
const owner = make(),
  customer = make(),
  anon = make();
const date = (n) =>
  new Date(Date.now() + 8 * 3600000 + n * 86400000).toISOString().slice(0, 10);
const f = {
  itemId: randomUUID(),
  variantId: randomUUID(),
  rentalIds: [],
  storage: [],
};
const save = () =>
  fs.writeFileSync(".tools/phase8-fixtures.json", JSON.stringify(f, null, 2));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
(async () => {
  let channel;
  try {
    for (const [client, prefix] of [
      [owner, "FITORA_OWNER_TEST"],
      [customer, "FITORA_TEST"],
    ]) {
      const { error } = await client.auth.signInWithPassword({
        email: process.env[prefix + "_EMAIL"],
        password: process.env[prefix + "_PASSWORD"],
      });
      assert.ok(!error, error?.message);
    }
    f.customerId = (await customer.auth.getUser()).data.user.id;
    f.ownerId = (await owner.auth.getUser()).data.user.id;
    const o = createOwnerRepository(owner),
      c = createRentalRepository(customer),
      b = createBookingRepository(customer),
      ol = createLifecycleRepository(owner),
      cl = createLifecycleRepository(customer),
      cs = createSupportingRepository(customer),
      os = createSupportingRepository(owner);
    f.shopId = (await o.shops(f.ownerId))[0].shop_id;
    save();
    await o.saveItem(
      f.shopId,
      f.itemId,
      {
        item_name: "Phase 8 QA Outfit",
        category_id: "10000000-0000-4000-8000-000000000001",
        description: "Temporary integration outfit",
        rental_price: 125,
        security_deposit: 50,
        condition: "good",
        status: "available",
      },
      [
        {
          variant_id: f.variantId,
          size: "M",
          color: "Green",
          quantity: 2,
          status: "available",
        },
      ],
      [],
    );
    await cs.setFavorite(f.customerId, f.itemId, true);
    await cs.setFavorite(f.customerId, f.itemId, true);
    assert.ok((await cs.favorites(f.customerId)).includes(f.itemId));
    assert.equal(
      (await owner.from("favorites").select("item_id").eq("item_id", f.itemId))
        .data.length,
      0,
    );
    console.log("PASS persistent unique favorites and cross-role isolation");
    const inbox = [];
    channel = owner.channel("phase8-inbox-" + randomUUID()).on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: "recipient_id=eq." + f.ownerId,
      },
      (p) => inbox.push(p.new),
    );
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Inbox subscription timeout")),
        15000,
      );
      channel
        .on("system", {}, (e) => {
          if (e.status === "ok") {
            clearTimeout(timer);
            resolve();
          }
        })
        .subscribe();
    });
    async function book(start = 0, method = "gcash") {
      const input = {
        p_variant_id: f.variantId,
        p_start_date: date(start),
        p_return_date: date(start + 2),
        p_quantity: 1,
        p_fulfillment: "pickup",
      };
      const q = await b.quote(input);
      const rid = await b.reserve({
        ...input,
        p_request_id: q.request_id,
        p_expected_total: q.total_amount,
        p_delivery_address: "",
        p_payment_method: method,
      });
      f.rentalIds.push(rid);
      save();
      return rid;
    }
    const rid = await book();
    f.completedRentalId = rid;
    save();
    assert.ok((await c.detail(f.customerId, rid)).receipt?.receipt_reference);
    await assert.rejects(
      cs.review({
        rental_id: rid,
        item_id: f.itemId,
        rating: 5,
        comment: "Too soon",
      }),
    );
    for (let n = 0; n < 50 && !inbox.some((x) => x.rental_id === rid); n++)
      await wait(200);
    assert.ok(
      inbox.some((x) => x.rental_id === rid && x.kind === "new_booking"),
    );
    await ol.transition(rid, "confirmed");
    await ol.transition(rid, "ready_for_pickup");
    const qr = await cl.qr(rid);
    await ol.verify(f.shopId, rid, qr.token);
    await ol.pickup(f.shopId, rid, qr.token);
    await ol.recordReturn({
      p_rental_id: rid,
      p_condition_after: "Good",
      p_late_daily_rate: 0,
      p_damage_fee: 0,
      p_notes: "Phase 8 integration",
    });
    await ol.transition(rid, "completed");
    await cs.review({
      rental_id: rid,
      item_id: f.itemId,
      rating: 5,
      comment: "Great fit from completed rental",
    });
    await assert.rejects(
      cs.review({
        rental_id: rid,
        item_id: f.itemId,
        rating: 1,
        comment: "duplicate",
      }),
      /already reviewed/,
    );
    const feed = await createSupportingRepository(anon).publicReviews(f.itemId);
    assert.equal(feed.rows[0].rating, 5);
    assert.equal("customer_id" in feed.rows[0], false);
    const stats = await os.analytics(f.shopId);
    assert.ok(stats.revenue >= 250);
    assert.ok(stats.popular_items.some((x) => x.item_id === f.itemId));
    console.log(
      "PASS live booking→owner inbox→confirm→ready→QR pickup→return→complete→verified review; derived receipt and analytics",
    );
    const entries = (
      await customer.from("notifications").select("*").eq("rental_id", rid)
    ).data;
    for (const kind of [
      "confirmed",
      "ready_for_pickup",
      "rented",
      "returned",
      "completed",
    ])
      assert.ok(entries.some((n) => n.kind === kind));
    await cs.markRead(f.customerId, entries[0].notification_id);
    assert.ok(
      (
        await customer
          .from("notifications")
          .select("read_at")
          .eq("notification_id", entries[0].notification_id)
          .single()
      ).data.read_at,
    );
    assert.equal(
      (
        await owner
          .from("notifications")
          .select("*")
          .eq("recipient_id", f.customerId)
      ).data.length,
      0,
    );
    const cancel = await book(15);
    await cs.cancel(cancel);
    assert.equal(
      (await c.detail(f.customerId, cancel)).rental_status,
      "cancelled",
    );
    assert.equal(
      (await c.detail(f.customerId, cancel)).payment.payment_status,
      "refunded",
    );
    assert.ok(
      (
        await owner.from("notifications").select("kind").eq("rental_id", cancel)
      ).data.some((n) => n.kind === "cancelled"),
    );
    console.log(
      "PASS all lifecycle inbox events, read state, private inbox, cancellation and simulated refund",
    );
    const bytes = fs.readFileSync("tests/fixtures/photo.png");
    const buffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    );
    const avatar = f.customerId + "/" + randomUUID() + ".png",
      shop = f.shopId + "/" + randomUUID() + ".png";
    for (const [client, bucket, path] of [
      [customer, "avatars", avatar],
      [owner, "shop-images", shop],
    ]) {
      f.storage.push({ bucket, path });
      save();
      await createMediaRepository(client).upload(
        bucket,
        path,
        buffer,
        "image/png",
      );
    }
    const signed = await createMediaRepository(customer).url("avatars", avatar);
    assert.equal((await fetch(signed)).status, 200);
    assert.ok(
      (await owner.storage.from("avatars").createSignedUrl(avatar, 60)).error,
    );
    assert.equal(
      (await fetch(await createMediaRepository(anon).url("shop-images", shop)))
        .status,
      200,
    );
    assert.ok(
      (
        await customer.storage
          .from("shop-images")
          .upload(f.shopId + "/" + randomUUID() + ".png,", buffer, {
            contentType: "image/png",
          })
      ).error,
    );
    assert.ok(
      (
        await customer.storage
          .from("receipts")
          .upload(rid + "/fake.pdf", Buffer.from("fake"), {
            contentType: "application/pdf",
          })
      ).error,
    );
    console.log(
      "PASS private avatar signed access, cross-user denial, public shop image and blocked client receipt upload",
    );
    f.uiRentalId = await book(0, "cash");
    save();
  } finally {
    if (channel) await owner.removeChannel(channel);
    for (const client of [owner, customer])
      await client.auth.signOut({ scope: "local" });
  }
})().catch((e) => {
  console.error("FAIL " + e.message);
  process.exitCode = 1;
});
