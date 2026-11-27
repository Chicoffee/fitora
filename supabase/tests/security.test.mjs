import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
const { storageContract } = await import('./storage-contract.mjs');
await db.exec(storageContract.replace('grant usage on schema storage to authenticated,anon;', '').replace('grant select,insert,update,delete on storage.objects to authenticated;', ''));
// Local-only Auth contract. Production identities are created only by Supabase Auth.
await db.exec(`
create role anon; create role authenticated; create role service_role bypassrls;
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
const booking = (variant = 40, qty = 1, start = 1, end = 3) =>
  `select public.create_pickup_rental('${id(variant)}',current_date+${start},current_date+${end},${qty})`;
await test("signup ignores role/status metadata", async () => {
  assert.equal(
    await scalar(`select role::text from public.profiles where id='${id(1)}'`),
    "customer",
  );
  assert.equal(
    await scalar(`select role::text from public.profiles where id='${id(2)}'`),
    "customer",
  );
});
await test("duplicate username safely receives unique fallback", async () =>
  assert.equal(
    await scalar(`select username from public.profiles where id='${id(5)}'`),
    "user_" + id(5).replaceAll("-", ""),
  ));
await test("Customer A cannot read Customer B profile", () =>
  asUser(1, async () =>
    assert.equal(
      await scalar(
        `select count(*)::int from public.profiles where id='${id(2)}'`,
      ),
      0,
    ),
  ));
await test("customer reads only own profile", () =>
  asUser(1, async () =>
    assert.equal(await scalar("select count(*)::int from public.profiles"), 1),
  ));
await test("customer edits own allowed fields", () =>
  asUser(1, async () =>
    assert.equal(
      (
        await db.query(
          `update public.profiles set first_name='Edited',phone_number='+639171234567' where id='${id(1)}' returning first_name`,
        )
      ).rows[0].first_name,
      "Edited",
    ),
  ));
await test("Customer A cannot edit Customer B", () =>
  asUser(1, async () =>
    assert.equal(
      (
        await db.query(
          `update public.profiles set first_name='Stolen' where id='${id(2)}' returning id`,
        )
      ).rows.length,
      0,
    ),
  ));
for (const [label, sql] of [
  [
    "customer cannot change role",
    `update public.profiles set role='admin' where id='${id(1)}'`,
  ],
  [
    "customer cannot change account status",
    `update public.profiles set account_status='active' where id='${id(1)}'`,
  ],
  [
    "customer cannot insert a profile",
    `insert into public.profiles(id,first_name,last_name,username) values('${id(1)}','A','B','bad')`,
  ],
  [
    "customer cannot mark rentals paid",
    "update public.rentals set payment_status='paid'",
  ],
  [
    "customer cannot complete rentals",
    "update public.rentals set rental_status='completed'",
  ],
  [
    "customer cannot forge rental totals",
    "insert into public.rentals(customer_id,shop_id,rental_start_date,return_date,subtotal) values(auth.uid(),'" +
      id(10) +
      "',current_date+1,current_date+2,1)",
  ],
  ["private trigger is not callable", "select private.create_auth_profile()"],
])
  await test(label, () => asUser(1, () => denied(sql)));
// Expected SQL errors abort a transaction; the outer helper always rolls it back.
await test("customer cannot modify item prices", () =>
  asUser(1, async () =>
    assert.equal(
      (
        await db.query(
          "update public.items set rental_price=1 returning item_id",
        )
      ).rows.length,
      0,
    ),
  ));
await test("customer cannot modify shops", () =>
  asUser(1, async () =>
    assert.equal(
      (
        await db.query(
          "update public.shops set shop_name='Stolen' returning shop_id",
        )
      ).rows.length,
      0,
    ),
  ));
await test("owner edits own shop", () =>
  asUser(3, async () =>
    assert.equal(
      (
        await db.query(
          `update public.shops set description='Edited' where shop_id='${id(10)}' returning shop_id`,
        )
      ).rows.length,
      1,
    ),
  ));
await test("Owner A cannot modify Owner B shop", () =>
  asUser(3, async () =>
    assert.equal(
      (
        await db.query(
          `update public.shops set description='Stolen' where shop_id='${id(11)}' returning shop_id`,
        )
      ).rows.length,
      0,
    ),
  ));
await test("owner edits own item price", () =>
  asUser(3, async () =>
    assert.equal(
      (
        await db.query(
          `update public.items set rental_price=500 where item_id='${id(30)}' returning item_id`,
        )
      ).rows.length,
      1,
    ),
  ));
await test("owner cannot modify another owners items", () =>
  asUser(3, async () =>
    assert.equal(
      (
        await db.query(
          `update public.items set rental_price=1 where item_id='${id(31)}' returning item_id`,
        )
      ).rows.length,
      0,
    ),
  ));
await test("owner manages own variants/images only", () =>
  asUser(3, async () => {
    assert.equal(
      (
        await db.query(
          "update public.item_variants set quantity=3 returning variant_id",
        )
      ).rows.length,
      1,
    );
    assert.equal(
      (
        await db.query(
          "update public.item_images set storage_path='edit.png' returning image_id",
        )
      ).rows.length,
      1,
    );
  }));
await test("owner cannot read customer private profile", () =>
  asUser(3, async () =>
    assert.equal(
      await scalar(
        `select count(*)::int from public.profiles where id='${id(1)}'`,
      ),
      0,
    ),
  ));
await test("owner cannot promote themselves", () =>
  asUser(3, () => denied("update public.profiles set role='admin'")));
await test("anonymous public catalog excludes drafts", () =>
  asUser(
    null,
    async () => {
      assert.equal(await scalar("select count(*)::int from public.items"), 2);
      assert.equal(await scalar("select count(*)::int from public.shops"), 2);
    },
    "anon",
  ));
for (const table of ["profiles", "rentals", "rental_items"])
  await test("anonymous cannot read " + table, () =>
    asUser(null, () => denied("select * from public." + table), "anon"),
  );
await test("atomic booking calculates price/deposit and pending/unpaid status", () =>
  asUser(1, async () => {
    const rid = await scalar(booking());
    const r = (
      await db.query(`select * from public.rentals where rental_id='${rid}'`)
    ).rows[0];
    assert.equal(r.customer_id, id(1));
    assert.equal(Number(r.subtotal), 900);
    assert.equal(Number(r.deposit_amount), 500);
    assert.equal(Number(r.total_amount), 1400);
    assert.equal(r.payment_status, "unpaid");
    assert.equal(r.rental_status, "pending");
    assert.equal(
      await scalar("select count(*)::int from public.rental_items"),
      1,
    );
  }));
await test("booking rejects unavailable quantity", () =>
  asUser(1, () => denied(booking(40, 3), "22023")));
await test("booking rejects invalid calendar dates", () =>
  asUser(1, () => denied(booking(40, 1, 3, 1), "22023")));
await test("anonymous cannot book", () =>
  asUser(null, () => denied(booking()), "anon"));
await test("owner cannot call customer booking RPC", () =>
  asUser(3, () => denied(booking())));
await db.exec(
  `begin; set local role authenticated; select set_config('request.jwt.claim.sub','${id(1)}',true); ${booking()}; commit;`,
);
await test("Customer B cannot read Customer A rentals or lines", () =>
  asUser(2, async () => {
    assert.equal(await scalar("select count(*)::int from public.rentals"), 0);
    assert.equal(
      await scalar("select count(*)::int from public.rental_items"),
      0,
    );
  }));
await test("owning shop reads booking, unrelated owner cannot", async () => {
  await asUser(3, async () =>
    assert.equal(await scalar("select count(*)::int from public.rentals"), 1),
  );
  await asUser(4, async () =>
    assert.equal(await scalar("select count(*)::int from public.rentals"), 0),
  );
});
await test("overlapping reservations cannot exceed stock", () =>
  asUser(2, () => denied(booking(40, 2), "22023")));
await test("non-overlapping booking allowed", () =>
  asUser(2, async () => assert.ok(await scalar(booking(40, 2, 3, 5)))));
await db.exec(
  `update public.profiles set account_status='suspended' where id='${id(1)}'`,
);
await test("suspended customer cannot book", () =>
  asUser(1, () => denied(booking())));
await test("suspended customer cannot update profile", () =>
  asUser(1, async () =>
    assert.equal(
      (await db.query("update public.profiles set first_name='X' returning id"))
        .rows.length,
      0,
    ),
  ));
await test("authenticated role without a user cannot book", () =>
  asUser(null, () => denied(booking())));
await test("owner cannot transfer shop ownership", () =>
  asUser(3, () =>
    denied(
      `update public.shops set owner_id='${id(4)}' where shop_id='${id(10)}'`,
    ),
  ));
await test("owner cannot assign suspended status", () =>
  asUser(3, () =>
    denied(
      `update public.shops set shop_status='suspended' where shop_id='${id(10)}'`,
    ),
  ));
await test("customer cannot insert inventory", () =>
  asUser(2, () =>
    denied(
      `insert into public.items(shop_id,category_id,item_name,rental_price) values('${id(10)}','${id(20)}','Unauthorized',1)`,
    ),
  ));
await test("owner cannot insert inventory into another shop", () =>
  asUser(3, () =>
    denied(
      `insert into public.items(shop_id,category_id,item_name,rental_price) values('${id(11)}','${id(20)}','Unauthorized',1)`,
    ),
  ));
await test("owner cannot delete another shop", () =>
  asUser(3, async () =>
    assert.equal(
      (
        await db.query(
          `delete from public.shops where shop_id='${id(11)}' returning shop_id`,
        )
      ).rows.length,
      0,
    ),
  ));
await db.exec(
  `update public.profiles set account_status='suspended' where id='${id(3)}'`,
);
await test("suspended owner loses inventory writes", () =>
  asUser(3, async () =>
    assert.equal(
      (
        await db.query(
          `update public.items set rental_price=1 where item_id='${id(30)}' returning item_id`,
        )
      ).rows.length,
      0,
    ),
  ));
await db.exec(`
 update public.profiles set account_status='active' where id in ('${id(1)}','${id(3)}');
 update public.shops set shop_status='closed' where shop_id='${id(10)}';
 update public.items set status='archived' where item_id='${id(30)}';
 update public.item_variants set status='archived' where variant_id='${id(40)}';
 insert into public.item_variants(variant_id,item_id,size,color,quantity,status) values('${id(42)}','${id(30)}','XL','Pink',1,'archived');
`);
await test("rental customer can read closed shop and archived booked item", () =>
  asUser(1, async () => {
    assert.equal(
      await scalar(
        `select count(*)::int from public.shops where shop_id='${id(10)}'`,
      ),
      1,
    );
    assert.equal(
      await scalar(
        `select count(*)::int from public.items where item_id='${id(30)}'`,
      ),
      1,
    );
  }));
await test("rental customer can read selected archived variant and item images", () =>
  asUser(1, async () => {
    assert.equal(
      await scalar(
        `select count(*)::int from public.item_variants where variant_id='${id(40)}'`,
      ),
      1,
    );
    assert.equal(
      await scalar(
        `select count(*)::int from public.item_images where item_id='${id(30)}'`,
      ),
      1,
    );
  }));
await test("historical reads do not expose other draft items or unbooked archived variants", () =>
  asUser(1, async () => {
    assert.equal(
      await scalar(
        `select count(*)::int from public.items where item_id='${id(32)}'`,
      ),
      0,
    );
    assert.equal(
      await scalar(
        `select count(*)::int from public.item_variants where variant_id='${id(42)}'`,
      ),
      0,
    );
  }));
await test("unrelated customer cannot read historical-only catalog", () =>
  asUser(2, async () => {
    assert.equal(
      await scalar(
        `select count(*)::int from public.shops where shop_id='${id(10)}'`,
      ),
      0,
    );
    assert.equal(
      await scalar(
        `select count(*)::int from public.items where item_id='${id(30)}'`,
      ),
      0,
    );
    assert.equal(
      await scalar(
        `select count(*)::int from public.item_variants where variant_id='${id(40)}'`,
      ),
      0,
    );
  }));
await test("anonymous catalog still excludes historical-only items", () =>
  asUser(
    null,
    async () =>
      assert.equal(
        await scalar(
          `select count(*)::int from public.items where item_id='${id(30)}'`,
        ),
        0,
      ),
    "anon",
  ));
await test("historical catalog read does not grant customer price changes", () =>
  asUser(1, async () =>
    assert.equal(
      (
        await db.query(
          `update public.items set rental_price=1 where item_id='${id(30)}' returning item_id`,
        )
      ).rows.length,
      0,
    ),
  ));
await test("rental nested relations do not recurse through RLS", () =>
  asUser(1, async () =>
    assert.equal(
      await scalar(
        `select count(*)::int from public.rentals r join public.shops s on s.shop_id=r.shop_id join public.rental_items ri on ri.rental_id=r.rental_id join public.items i on i.item_id=ri.item_id join public.item_variants v on v.variant_id=ri.variant_id`,
      ),
      1,
    ),
  ));
console.log(
  passed +
    " security tests passed (isolated PostgreSQL, including Phase 4 history reads).",
);
await db.close();
