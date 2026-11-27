import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
const { storageContract } = await import('./storage-contract.mjs');
await db.exec(storageContract.replace('grant usage on schema storage to authenticated,anon;', '').replace('grant select,insert,update,delete on storage.objects to authenticated;', ''));
// Local-only Auth contract. Production identities are created only by Supabase Auth.
await db.exec(`
set timezone='Asia/Manila'; create role anon; create role authenticated; create role service_role bypassrls;
create schema auth;
create table auth.users(id uuid primary key, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as
$$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to anon,authenticated;
`);
const migrations = new URL("../migrations/", import.meta.url);
await db.exec('grant usage on schema storage to authenticated,anon; grant select,insert,update,delete on storage.objects to authenticated;');
for (const f of (await fs.readdir(migrations))
  .filter((f) => f.endsWith(".sql"))
  .sort())
  await db.exec(await fs.readFile(new URL(f, migrations), "utf8"));
const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
await db.exec(`
insert into auth.users values
 ('${id(1)}','{"first_name":"Customer","last_name":"A","username":"customer_a","role":"admin","account_status":"active"}'),
 ('${id(2)}','{"first_name":"Customer","last_name":"B","username":"customer_b","role":"shop_owner"}'),
 ('${id(3)}','{"first_name":"Owner","last_name":"A","username":"owner_a"}'),
 ('${id(4)}','{"first_name":"Owner","last_name":"B","username":"owner_b"}'),
 ('${id(5)}','{"username":"customer_a","first_name":"","last_name":""}');
update public.profiles set role='shop_owner' where id in ('${id(3)}','${id(4)}');
insert into public.shops(shop_id,owner_id,shop_name,address,shop_status) values
 ('${id(10)}','${id(3)}','Shop A','Address A','active'), ('${id(11)}','${id(4)}','Shop B','Address B','active'),
 ('${id(12)}','${id(4)}','Hidden shop','Address B','draft');
insert into public.categories(category_id,category_name) values ('${id(20)}','Dresses');
insert into public.items(item_id,shop_id,category_id,item_name,rental_price,security_deposit,status) values
 ('${id(30)}','${id(10)}','${id(20)}','Dress A',450,500,'available'),
 ('${id(31)}','${id(11)}','${id(20)}','Dress B',550,700,'available'),
 ('${id(32)}','${id(10)}','${id(20)}','Draft',100,0,'draft');
insert into public.item_variants(variant_id,item_id,size,color,quantity) values
 ('${id(40)}','${id(30)}','M','Pink',2), ('${id(41)}','${id(31)}','M','Black',1);
insert into public.item_images(image_id,item_id,storage_path,is_primary) values
 ('${id(50)}','${id(30)}','a.png',true), ('${id(51)}','${id(31)}','b.png',true);
`);
let passed = 0;
const scalar = async (sql) => Object.values((await db.query(sql)).rows[0])[0];
async function test(name, fn) {
  await fn();
  passed++;
  console.log("PASS " + name);
}
async function asUser(user, fn, role = "authenticated") {
  await db.exec("begin");
  try {
    await db.exec(
      `set local role ${role}; select set_config('request.jwt.claim.sub','${user ? id(user) : ""}',true)`,
    );
    await fn();
    await db.exec("set constraints all immediate");
  } finally {
    await db.exec("rollback");
  }
}
async function denied(sql, code = "42501") {
  await db.exec("savepoint expected_denial");
  try {
    await assert.rejects(db.exec(sql), (e) => e.code === code);
  } finally {
    await db.exec("rollback to savepoint expected_denial");
  }
}
const reserve = ({
  request = 90,
  variant = 40,
  start = 10,
  end = 12,
  qty = 1,
  method = "cash",
  fulfillment = "pickup",
  address = "null",
  total = "null",
} = {}) =>
  `select public.reserve_rental('${id(request)}','${id(variant)}',current_date+${start},current_date+${end},${qty},'${fulfillment}',${address},'${method}',${total})`;
const quote = (start = 10, end = 12, qty = 1, variant = 40) =>
  `select * from public.rental_quote('${id(variant)}',current_date+${start},current_date+${end},${qty},'pickup')`;
await test("quote uses current daily prices, quantity, deposit and dates", () =>
  asUser(1, async () => {
    const q = (await db.query(quote(10, 13, 2))).rows[0];
    assert.equal(Number(q.subtotal), 2700);
    assert.equal(Number(q.deposit_amount), 1000);
    assert.equal(Number(q.total_amount), 3700);
    assert.equal(q.available_quantity, 2);
  }));
await test("cash reservation and payment are atomic, pending and unpaid", () =>
  asUser(1, async () => {
    const rid = await scalar(reserve());
    const r = (await db.query(`select * from rentals where rental_id='${rid}'`))
      .rows[0];
    const p = (
      await db.query(`select * from payments where rental_id='${rid}'`)
    ).rows[0];
    assert.match(r.reservation_reference, /^FT-\d{10}$/);
    assert.equal(r.rental_status, "pending");
    assert.equal(p.payment_status, "unpaid");
    assert.equal(p.paid_at, null);
    assert.equal(Number(p.amount), 1400);
    assert.equal(p.is_simulated, true);
  }));
for (const method of ["gcash", "maya", "qr_ph"])
  await test(method + " is simulated paid with timestamp", () =>
    asUser(1, async () => {
      const rid = await scalar(
        reserve({
          method,
          fulfillment: "delivery",
          address: "'123 Test Street'",
        }),
      );
      const p = (
        await db.query(`select * from payments where rental_id='${rid}'`)
      ).rows[0];
      assert.equal(p.payment_status, "paid");
      assert.ok(p.paid_at);
      assert.equal(Number(p.amount), 1500);
    }),
  );
await test("same request returns same booking, changed payload rejected", () =>
  asUser(1, async () => {
    const a = await scalar(reserve());
    assert.equal(await scalar(reserve()), a);
    assert.equal(await scalar("select count(*)::int from payments"), 1);
    await denied(reserve({ method: "maya" }), "22023");
  }));
await test("overlap consumes stock; dates after cleaning release it", () =>
  asUser(1, async () => {
    await scalar(reserve({ qty: 2 }));
    await denied(reserve({ request: 91, start: 11, end: 13 }), "22023");
    await scalar(reserve({ request: 92, start: 14, end: 16, qty: 2 }));
  }));
await test("disjoint existing rentals use peak not sum", () =>
  asUser(1, async () => {
    await scalar(reserve({ start: 10, end: 11 }));
    await scalar(reserve({ request: 91, start: 13, end: 14 }));
    await scalar(reserve({ request: 92, start: 10, end: 14 }));
    await denied(reserve({ request: 93, start: 10, end: 14 }), "22023");
  }));
await test("invalid dates, quantities, variants and delivery address rejected", () =>
  asUser(1, async () => {
    for (const args of [
      { start: -1 },
      { start: 0 },
      { end: 10 },
      { end: 101 },
      { start: 366, end: 368 },
      { qty: 0 },
      { qty: 3 },
      { variant: 999 },
      { fulfillment: "delivery" },
    ])
      await denied(reserve(args), "22023");
  }));
await test("stale or tampered total cannot create rows", () =>
  asUser(1, async () => {
    await denied(reserve({ total: "1" }), "22023");
    assert.equal(await scalar("select count(*)::int from rentals"), 0);
  }));
await test("dual-account owners can reserve; anonymous accounts cannot", async () => {
  await asUser(3, () => scalar(reserve()));
  await asUser(null, () => denied(reserve()), "anon");
});
await test("payments cannot be inserted, changed or deleted by a customer", () =>
  asUser(1, async () => {
    const rid = await scalar(reserve());
    await denied(
      `update payments set payment_status='paid' where rental_id='${rid}'`,
    );
    await denied(`delete from payments where rental_id='${rid}'`);
    await denied(
      `insert into payments(rental_id,amount,payment_method,payment_status,reference_number) values('${rid}',1,'cash','unpaid','fake')`,
    );
  }));
await test("historical price survives item repricing and stock cannot be reduced below bookings", async () => {
  await db.exec("begin");
  try {
    await db.exec(
      `set local role authenticated;select set_config('request.jwt.claim.sub','${id(1)}',true)`,
    );
    const rid = await scalar(reserve({ qty: 2 }));
    await db.exec("reset role");
    await db.exec(
      `update items set rental_price=900 where item_id='${id(30)}'`,
    );
    assert.equal(
      Number(
        await scalar(
          `select agreed_rental_price from rental_items where rental_id='${rid}'`,
        ),
      ),
      450,
    );
    await denied(
      `update item_variants set quantity=1 where variant_id='${id(40)}'`,
      "23514",
    );
    await db.exec(
      `set local role authenticated;select set_config('request.jwt.claim.sub','${id(2)}',true)`,
    );
    assert.equal(await scalar("select count(*)::int from payments"), 0);
    await db.exec(`select set_config('request.jwt.claim.sub','${id(3)}',true)`);
    assert.equal(await scalar("select count(*)::int from payments"), 1);
    await db.exec(`select set_config('request.jwt.claim.sub','${id(4)}',true)`);
    assert.equal(await scalar("select count(*)::int from payments"), 0);
  } finally {
    await db.exec("rollback");
  }
});
await test("cancelled/rejected/expired release stock; returned/completed retain cleaning holds", async () => {
  for (const status of [
    "pending",
    "confirmed",
    "picked_up",
    "ready_for_pickup",
    "rented",
    "returned",
    "completed",
    "cancelled",
    "rejected",
    "expired",
  ]) {
    await db.exec("begin");
    try {
      await db.exec(
        `set local role authenticated;select set_config('request.jwt.claim.sub','${id(1)}',true)`,
      );
      const rid = await scalar(reserve({ qty: 2 }));
      await db.exec("reset role");
      await db.exec(
        `update rentals set rental_status='${status}' where rental_id='${rid}'`,
      );
      await db.exec("set local role authenticated");
      if (["pending", "confirmed", "picked_up", "ready_for_pickup", "rented", "returned", "completed"].includes(status))
        await denied(quote(), "22023");
      else
        assert.equal((await db.query(quote())).rows[0].available_quantity, 2);
    } finally {
      await db.exec("rollback");
    }
  }
});
await test("unavailable item and variant reject both quote and booking", async () => {
  await db.exec("begin");
  try {
    await db.exec(
      `update items set status='unavailable' where item_id='${id(30)}';set local role authenticated;select set_config('request.jwt.claim.sub','${id(1)}',true)`,
    );
    await denied(quote(), "22023");
    await denied(reserve(), "22023");
    await db.exec(
      `reset role;update items set status='available' where item_id='${id(30)}';update item_variants set status='unavailable' where variant_id='${id(40)}';set local role authenticated`,
    );
    await denied(quote(), "22023");
    await denied(reserve(), "22023");
  } finally {
    await db.exec("rollback");
  }
});
await test("tomorrow is allowed; today is denied by quote and reservation", () =>
  asUser(1, async () => {
    await denied(quote(0, 2), "22023");
    await denied(reserve({ start: 0, end: 2 }), "22023");
    const rid = await scalar(reserve({ start: 1, end: 3 }));
    assert.equal(Number(await scalar(`select subtotal from rentals where rental_id='${rid}'`)), 900);
  }));
await test("calendar and quote block return day and cleaning day, release on D+2", () =>
  asUser(1, async () => {
    await scalar(reserve({ qty: 2 }));
    const days = (await db.query(`select * from rental_calendar('${id(40)}',current_date+9,current_date+15)`)).rows;
    assert.deepEqual(days.map(d => d.available_quantity), [2, 0, 0, 0, 0, 2, 2]);
    for (const start of [12, 13]) {
      await denied(quote(start, start + 1), "22023");
      await denied(reserve({ request: 91, start, end: start + 1 }), "22023");
    }
    assert.equal((await db.query(quote(14, 15, 2))).rows[0].available_quantity, 2);
  }));
await test("a new rental's cleaning tail cannot overlap an existing later booking", () =>
  asUser(1, async () => {
    await scalar(reserve({ start: 14, end: 16, qty: 2 }));
    await denied(quote(11, 13), "22023");
    await denied(reserve({ request: 91, start: 11, end: 13 }), "22023");
    await scalar(reserve({ request: 92, start: 10, end: 12, qty: 2 }));
  }));
await test("cleaning reserves the booked quantity, not every unit of the variant", () =>
  asUser(1, async () => {
    await scalar(reserve());
    assert.equal((await db.query(quote(13, 14))).rows[0].available_quantity, 1);
    await scalar(reserve({ request: 91, start: 13, end: 14 }));
    await denied(reserve({ request: 92, start: 13, end: 14 }), "22023");
  }));
await test("completed bookings still protect stock during their planned cleaning hold", () =>
  asUser(1, async () => {
    const rid = await scalar(reserve({ qty: 2 }));
    await db.exec(`reset role; update rentals set rental_status='completed' where rental_id='${rid}'`);
    await denied(`update item_variants set quantity=1 where variant_id='${id(40)}'`, "23514");
    await db.exec("set local role authenticated");
    await denied(quote(13, 14), "22023");
    assert.equal((await db.query(quote(14, 15))).rows[0].available_quantity, 2);
    await denied(`select * from private.rental_stock_holds('${id(40)}')`);
  }));
await test("an existing booking can still be retried on its pickup date", () =>
  asUser(1, async () => {
    // Import a historical booking fixture; client RPCs cannot edit its dates.
    await db.exec("reset role");
    const rid = await scalar(`insert into rentals(customer_id,shop_id,rental_start_date,return_date,subtotal,deposit_amount,booking_request_id)
      values('${id(1)}','${id(10)}',current_date,current_date+2,900,500,'${id(90)}') returning rental_id`);
    await db.exec(`insert into rental_items(rental_id,item_id,variant_id,quantity,agreed_rental_price,rental_days)
      values('${rid}','${id(30)}','${id(40)}',1,450,2);
      insert into payments(rental_id,amount,payment_method,payment_status,reference_number)
      select rental_id,1400,'cash','unpaid','SIM-'||reservation_reference from rentals where rental_id='${rid}';
      set local role authenticated`);
    assert.equal(await scalar(reserve({ start: 0, end: 2 })), rid);
    await denied(reserve({ request: 91, start: 0, end: 2 }), "22023");
  }));
console.log(`${passed} checkout tests passed`);
await db.close();
