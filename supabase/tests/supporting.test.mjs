import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
const db = new PGlite();
const { storageContract } = await import("./storage-contract.mjs");
await db.exec(
  storageContract
    .replace("grant usage on schema storage to authenticated,anon;", "")
    .replace(
      "grant select,insert,update,delete on storage.objects to authenticated;",
      "",
    ),
);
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
await db.exec(
  "grant usage on schema storage to authenticated,anon; grant select,insert,update,delete on storage.objects to authenticated;",
);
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
await db.exec(`select set_config('request.jwt.claim.sub','${id(1)}',false)`);
const rid = await scalar(
  `select create_pickup_rental('${id(40)}',current_date+3,current_date+5,1)`,
);
const other = await scalar(
  `select create_pickup_rental('${id(41)}',current_date+3,current_date+5,1)`,
);
await db.exec(
  `update rentals set rental_status='completed' where rental_id='${rid}'`,
);
const review = (r = rid, item = 30, rating = 5) =>
  `insert into reviews(rental_id,item_id,rating,comment) values('${r}','${id(item)}',${rating},'Great fit')`;
await test("favorites persist uniquely and are private, active customers only", async () => {
  await asUser(1, async () => {
    await db.exec(`insert into favorites(item_id) values('${id(30)}')`);
    await denied(`insert into favorites(item_id) values('${id(30)}')`, "23505");
    assert.equal(await scalar("select count(*)::int from favorites"), 1);
    await db.exec(`select set_config('request.jwt.claim.sub','${id(2)}',true)`);
    assert.equal(await scalar("select count(*)::int from favorites"), 0);
    await db.exec(
      `delete from favorites where item_id='${id(30)}';select set_config('request.jwt.claim.sub','${id(1)}',true)`,
    );
    assert.equal(await scalar("select count(*)::int from favorites"), 1);
    await denied(`insert into favorites(item_id) values('${id(32)}')`);
  });
  await asUser(3, () =>
    denied(`insert into favorites(item_id) values('${id(30)}')`),
  );
  await asUser(null, () => denied("select * from favorites"), "anon");
});
await test("reviews require own completed rental and actual item; duplicates/forgery denied", async () => {
  await asUser(1, async () => {
    await db.exec(review());
    await denied(review(), "23505");
    await denied(review(other, 31));
    await denied(review(rid, 31));
    await denied(`update reviews set rating=1`);
  });
  await asUser(2, () => denied(review()));
  await asUser(3, () => denied(review()));
  await asUser(1, () => denied(review(rid, 30, 6), "23514"));
});
await test("public review projections omit private identities and rentals", async () => {
  await db.exec(
    `insert into reviews(customer_id,rental_id,item_id,rating,comment) values('${id(1)}','${rid}','${id(30)}',5,'Great fit')`,
  );
  await asUser(
    null,
    async () => {
      await denied("select * from reviews");
      const r = (await db.query(`select * from item_review_feed('${id(30)}')`))
        .rows[0];
      assert.deepEqual(Object.keys(r).sort(), [
        "comment",
        "created_at",
        "rating",
        "review_id",
      ]);
      assert.equal(
        Number(
          await scalar(
            `select rating from item_rating_stats(array['${id(30)}'::uuid])`,
          ),
        ),
        5,
      );
    },
    "anon",
  );
  await asUser(2, async () =>
    assert.equal(await scalar("select count(*)::int from reviews"), 0),
  );
  await asUser(3, async () =>
    assert.equal(await scalar("select count(*)::int from reviews"), 1),
  );
  await asUser(4, async () =>
    assert.equal(await scalar("select count(*)::int from reviews"), 0),
  );
});
await test("notifications generated atomically, private, content immutable and read time server-set", async () => {
  await asUser(3, async () => {
    assert.equal(
      await scalar(
        "select count(*)::int from notifications where kind='new_booking'",
      ),
      1,
    );
    await denied("update notifications set body='Forged'");
    await denied("insert into notifications(title) values('fake')");
    await db.exec("update notifications set read_at='2000-01-01'");
    assert.equal(
      await scalar(
        "select count(*)::int from notifications where read_at>'2000-01-02'",
      ),
      1,
    );
  });
  await asUser(2, async () =>
    assert.equal(await scalar("select count(*)::int from notifications"), 0),
  );
  await asUser(1, async () =>
    assert.equal(
      await scalar(
        "select count(*)::int from notifications where kind='completed'",
      ),
      1,
    ),
  );
  await asUser(null, () => denied("select * from notifications"), "anon");
});
await test("reminders are deduplicated daily and cannot be triggered by mobile roles", async () => {
  await db.exec("begin");
  try {
    await db.exec(`insert into rentals(rental_id,customer_id,shop_id,rental_start_date,return_date,subtotal,rental_status)
   values('${id(99)}','${id(1)}','${id(10)}',current_date-3,current_date-1,0,'rented')`);
    await db.exec(
      "select private.generate_rental_reminders(); select private.generate_rental_reminders()",
    );
    assert.equal(
      await scalar(
        `select count(*)::int from notifications where rental_id='${id(99)}' and kind='overdue'`,
      ),
      2,
    );
    await db.exec(
      `set local role authenticated;select set_config('request.jwt.claim.sub','${id(1)}',true)`,
    );
    await denied("select private.generate_rental_reminders()");
  } finally {
    await db.exec("rollback");
  }
});
await test("customer cancellation releases stock, notifies owner, cannot cancel other/active rentals", async () => {
  await asUser(1, async () => {
    await db.exec(`select customer_cancel_rental('${other}')`);
    assert.equal(
      await scalar(
        `select rental_status::text from rentals where rental_id='${other}'`,
      ),
      "cancelled",
    );
    await db.exec(`select customer_cancel_rental('${other}')`);
    await denied(`select customer_cancel_rental('${rid}')`, "22023");
    await db.exec(`select set_config('request.jwt.claim.sub','${id(4)}',true)`);
    assert.equal(
      await scalar(
        "select count(*)::int from notifications where kind='cancelled'",
      ),
      1,
    );
  });
  await asUser(2, () => denied(`select customer_cancel_rental('${other}')`));
  await asUser(3, () => denied(`select customer_cancel_rental('${other}')`));
});
await test("receipts have authoritative relation only and participant RLS", async () => {
  await asUser(1, async () => {
    assert.equal(await scalar("select count(*)::int from receipts"), 2);
    await denied(
      "insert into receipts(rental_id,receipt_reference) values(gen_random_uuid(),'fake')",
    );
  });
  await asUser(2, async () =>
    assert.equal(await scalar("select count(*)::int from receipts"), 0),
  );
  await asUser(3, async () =>
    assert.equal(await scalar("select count(*)::int from receipts"), 1),
  );
  await asUser(4, async () =>
    assert.equal(await scalar("select count(*)::int from receipts"), 1),
  );
});
await test("analytics scoped to owner; revenue excludes deposits and unpaid charges", async () => {
  await db.exec(
    `update rentals set payment_status='paid' where rental_id='${rid}'`,
  );
  await asUser(3, async () => {
    const a = (await db.query(`select * from owner_analytics('${id(10)}')`))
      .rows[0];
    assert.equal(Number(a.total_rentals), 1);
    assert.equal(Number(a.completed_rentals), 1);
    assert.equal(Number(a.revenue), 900);
    assert.equal(a.popular_items[0].units_rented, 1);
  });
  for (const user of [1, 2, 4])
    await asUser(user, () =>
      denied(`select * from owner_analytics('${id(10)}')`),
    );
});
await test("avatars isolated; shop photos owned; referenced files and forged paths protected", async () => {
  await asUser(1, async () => {
    const own = id(1) + "/avatar.png",
      foreign = id(2) + "/avatar.png";
    await db.exec(
      `insert into storage.objects(bucket_id,name) values('avatars','${own}')`,
    );
    await denied(
      `insert into storage.objects(bucket_id,name) values('avatars','${foreign}')`,
    );
    await db.exec(
      `update profiles set profile_image_path='${own}' where id='${id(1)}'`,
    );
    await db.exec(`delete from storage.objects where name='${own}'`);
    assert.equal(
      await scalar(
        "select count(*)::int from storage.objects where bucket_id='avatars'",
      ),
      1,
    );
    await db.exec(`select set_config('request.jwt.claim.sub','${id(2)}',true)`);
    assert.equal(
      await scalar(
        "select count(*)::int from storage.objects where bucket_id='avatars'",
      ),
      0,
    );
  });
  await asUser(3, async () => {
    const own = id(10) + "/logo.png";
    await db.exec(
      `insert into storage.objects(bucket_id,name) values('shop-images','${own}')`,
    );
    await db.exec(
      `update shops set logo_path='${own}' where shop_id='${id(10)}'`,
    );
    await denied(
      `update shops set cover_image_path='${id(11)}/fake.png' where shop_id='${id(10)}'`,
      "22023",
    );
    await denied(
      `insert into storage.objects(bucket_id,name) values('shop-images','${id(11)}/fake.png')`,
    );
  });
});
await test("receipt bucket is private and client uploads denied", async () => {
  await db.exec(
    `insert into storage.objects(bucket_id,name) values('receipts','${rid}/receipt.pdf')`,
  );
  await asUser(1, async () => {
    assert.equal(
      await scalar(
        "select count(*)::int from storage.objects where bucket_id='receipts'",
      ),
      1,
    );
    await denied(
      `insert into storage.objects(bucket_id,name) values('receipts','${rid}/fake.pdf')`,
    );
  });
  await asUser(2, async () =>
    assert.equal(
      await scalar(
        "select count(*)::int from storage.objects where bucket_id='receipts'",
      ),
      0,
    ),
  );
  await asUser(3, async () =>
    assert.equal(
      await scalar(
        "select count(*)::int from storage.objects where bucket_id='receipts'",
      ),
      1,
    ),
  );
  await asUser(4, async () =>
    assert.equal(
      await scalar(
        "select count(*)::int from storage.objects where bucket_id='receipts'",
      ),
      0,
    ),
  );
  assert.equal(
    await scalar("select public from storage.buckets where id='receipts'"),
    false,
  );
});
console.log(`${passed} Phase 8 supporting feature tests passed`);
await db.close();
