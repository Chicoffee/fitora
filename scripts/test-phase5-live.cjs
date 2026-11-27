require("./register-typescript.cjs");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { createClient } = require("@supabase/supabase-js");
const { createBookingRepository } = require("../src/repositories/booking.ts");
const { createRentalRepository } = require("../src/repositories/rentals.ts");
process.loadEnvFile(".env.local");
process.loadEnvFile(".env.auth-test.local");
const client = createClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL,
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const variant = "f5050000-0000-4000-8000-000000000001";
const date = (n) =>
  new Date(Date.now() + 8 * 3600000 + n * 86400000).toISOString().slice(0, 10);
(async () => {
  try {
    const login = await client.auth.signInWithPassword({
      email: process.env.FITORA_TEST_EMAIL,
      password: process.env.FITORA_TEST_PASSWORD,
    });
    assert.ok(!login.error, login.error?.message);
    const repo = createBookingRepository(client);
    const input = {
      p_variant_id: variant,
      p_start_date: date(20),
      p_return_date: date(22),
      p_quantity: 1,
      p_fulfillment: "pickup",
    };
    const q = await repo.quote(input);
    assert.equal(q.available_quantity, 1);
    assert.equal(q.total_amount, 1400);
    const base = {
      ...input,
      p_request_id: randomUUID(),
      p_expected_total: q.total_amount,
      p_delivery_address: "",
      p_payment_method: "cash",
    };
    const attempts = Array.from({ length: 8 }, () => ({
      ...base,
      p_request_id: randomUUID(),
    }));
    const results = await Promise.all(
      attempts.map((a) => client.rpc("reserve_rental", a)),
    );
    const wins = results.filter((r) => !r.error);
    assert.equal(wins.length, 1);
    assert.ok(
      results
        .filter((r) => r.error)
        .every((r) => r.error.message === "DATES_CONFLICT"),
    );
    console.log(
      "PASS 8 simultaneous requests for 1 unit: exactly 1 reservation and 7 conflicts",
    );
    const winner = attempts[results.findIndex((r) => !r.error)];
    const retries = await Promise.all(
      Array.from({ length: 5 }, () => repo.reserve(winner)),
    );
    assert.ok(retries.every((r) => r === wins[0].data));
    console.log("PASS 5 concurrent retries return the same reservation");
    const rental = await createRentalRepository(client).detail(
      login.data.user.id,
      wins[0].data,
    );
    assert.equal(rental.payment.payment_status, "unpaid");
    assert.equal(rental.total_amount, 1400);
    assert.equal(rental.lines.length, 1);
    assert.equal(rental.rental_status, "confirmed");
    assert.match(rental.reservation_reference, /^FT-\d{10}$/);
    console.log(
      "PASS live nested rental, historical price, payment and reference",
    );
    for (const [index, method] of ["gcash", "maya", "qr_ph"].entries()) {
      const next = {
        ...input,
        p_start_date: date(22 + index * 2),
        p_return_date: date(24 + index * 2),
        p_fulfillment: "delivery",
      };
      const price = await repo.quote(next);
      assert.equal(price.total_amount, 1500);
      const id = await repo.reserve({
        ...next,
        p_request_id: price.request_id,
        p_expected_total: price.total_amount,
        p_delivery_address: "123 Phase 5 QA Street",
        p_payment_method: method,
      });
      const r = await createRentalRepository(client).detail(
        login.data.user.id,
        id,
      );
      assert.equal(r.payment.payment_method, method);
      assert.equal(r.payment.payment_status, "paid");
      assert.ok(r.payment.paid_at);
      assert.equal(r.payment.is_simulated, true);
    }
    console.log(
      "PASS adjacent periods plus all 3 simulated electronic payment methods",
    );
    await assert.rejects(
      repo.quote({ ...input, p_quantity: 2 }),
      /enough units/,
    );
    await assert.rejects(
      repo.quote({ ...input, p_return_date: input.p_start_date }),
      /valid dates/,
    );
    await assert.rejects(
      repo.reserve({
        ...base,
        p_request_id: randomUUID(),
        p_start_date: date(40),
        p_return_date: date(42),
        p_expected_total: 1,
      }),
      /price has changed/,
    );
    console.log("PASS useful invalid date, quantity and changed-price errors");
    const noauth = createClient(
      process.env.EXPO_PUBLIC_SUPABASE_URL,
      process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const denied = await noauth.rpc("reserve_rental", base);
    assert.ok(denied.error);
    const forged = await client
      .from("payments")
      .update({ payment_status: "paid" })
      .eq("rental_id", rental.rental_id);
    assert.ok(forged.error);
    console.log("PASS anonymous booking and direct payment mutation denied");
  } finally {
    await client.auth.signOut({ scope: "local" });
  }
})().catch((e) => {
  console.error("FAIL " + e.message);
  process.exitCode = 1;
});
