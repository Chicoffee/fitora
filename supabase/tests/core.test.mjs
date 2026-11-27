import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

// Isolated, disposable Postgres engine. This auth contract is a TEST DOUBLE,
// never a migration or seed and never executed against a Supabase project.
const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`);
const migrations = new URL('../migrations/', import.meta.url);
// Preserve Phase 2's read-only baseline; security.test.mjs tests the full migration chain.
for (const file of (await fs.readdir(migrations)).filter(f => f.endsWith('.sql') && f.startsWith('20261013')).sort()) {
  await db.exec(await fs.readFile(new URL(file, migrations), 'utf8'));
  console.log(`Applied ${file}`);
}
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
await db.exec(`
  insert into auth.users values ('${id(1)}'), ('${id(2)}'), ('${id(3)}');
  insert into public.profiles(id, first_name, last_name, username, role) values
    ('${id(1)}','Test','Customer','test_customer','customer'),
    ('${id(2)}','Test','Owner','test_owner','shop_owner'),
    ('${id(3)}','Other','Customer','other_customer','customer');
  insert into public.shops(shop_id,owner_id,shop_name,address,shop_status) values
    ('${id(10)}','${id(2)}','Test Shop','Test Address','active'),
    ('${id(11)}','${id(2)}','Other Shop','Other Address','active');
  insert into public.categories(category_id,category_name) values ('${id(20)}','Dresses');
  insert into public.items(item_id,shop_id,category_id,item_name,rental_price,status) values
    ('${id(30)}','${id(10)}','${id(20)}','Dress',450,'available'),
    ('${id(31)}','${id(11)}','${id(20)}','Other Dress',550,'available'),
    ('${id(32)}','${id(10)}','${id(20)}','Draft Dress',100,'draft');
  insert into public.item_variants(variant_id,item_id,size,color,quantity) values
    ('${id(40)}','${id(30)}','M','Pink',2),
    ('${id(41)}','${id(31)}','M','White',1);
  insert into public.item_images(item_id,storage_path,is_primary) values ('${id(30)}','dress.png',true);
`);
let passed = 0;
async function test(name, action) { await action(); passed++; console.log(`PASS ${name}`); }
async function scalar(sql) { return Object.values((await db.query(sql)).rows[0])[0]; }
async function rejected(sql, code) {
  await db.exec('begin');
  try {
    await db.exec(sql);
    await db.exec('set constraints all immediate');
    assert.fail('Expected database rejection');
  } catch (e) { assert.equal(e.code, code, e.message); }
  finally { await db.exec('rollback'); }
}
async function asUser(role, userId, action) {
  await db.exec('begin');
  try {
    await db.exec(`set local role ${role}; select set_config('request.jwt.claim.sub','${userId || ''}',true);`);
    await action();
  } finally { await db.exec('rollback'); }
}
const header = (rid, subtotal = 900) => `insert into public.rentals(rental_id,customer_id,shop_id,rental_start_date,return_date,subtotal) values ('${rid}','${id(1)}','${id(10)}','2026-11-01','2026-11-03',${subtotal});`;
const line = (rid, item = id(30), variant = id(40), days = 2) => `insert into public.rental_items(rental_id,item_id,variant_id,quantity,agreed_rental_price,rental_days) values ('${rid}','${item}','${variant}',1,450,${days});`;
await test('eight core tables, all with RLS', async () => assert.equal(await scalar("select count(*)::int from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relrowsecurity"), 8));
await test('all money columns use NUMERIC, no float', async () => assert.equal(await scalar("select count(*)::int from information_schema.columns where table_schema='public' and column_name in ('rental_price','security_deposit','subtotal','service_fee','delivery_fee','deposit_amount','penalty_amount','total_amount','agreed_rental_price') and data_type <> 'numeric'"), 0));
await test('profile must reference Auth identity', () => rejected(`insert into public.profiles(id,first_name,last_name,username) values ('${id(999)}','Missing','Auth','missing_auth')`, '23503'));
await test('unique username', () => rejected(`update public.profiles set username='test_customer' where id='${id(3)}'`, '23505'));
await test('role enum rejects unknown role', () => rejected(`update public.profiles set role='superuser' where id='${id(1)}'`, '22P02'));
await test('negative price rejected', () => rejected(`update public.items set rental_price=-1 where item_id='${id(30)}'`, '23514'));
await test('NUMERIC NaN rejected', () => rejected(`update public.items set rental_price='NaN' where item_id='${id(30)}'`, '23514'));
await test('negative stock rejected', () => rejected(`update public.item_variants set quantity=-1 where variant_id='${id(40)}'`, '23514'));
await test('case-insensitive variant uniqueness', () => rejected(`insert into public.item_variants(item_id,size,color) values ('${id(30)}','m','pink')`, '23505'));
await test('case-insensitive category uniqueness', () => rejected("insert into public.categories(category_name) values (' dresses ')", '23505'));
await test('only one primary image per item', () => rejected(`insert into public.item_images(item_id,storage_path,display_order,is_primary) values ('${id(30)}','second.png',1,true)`, '23505'));
await test('invalid calendar period rejected', () => rejected(`insert into public.rentals(customer_id,shop_id,rental_start_date,return_date) values ('${id(1)}','${id(10)}','2026-11-03','2026-11-01')`, '23514'));
await test('mismatched variant/item rejected', () => rejected(header(id(50)) + line(id(50), id(30), id(41)), '23503'));
await test('cross-shop rental line rejected', () => rejected(header(id(50)) + line(id(50), id(31), id(41)), '23514'));
await test('rental days must match calendar dates', () => rejected(header(id(50)) + line(id(50), id(30), id(40), 1), '23514'));
await test('header subtotal equals line sum at commit', () => rejected(header(id(50), 1) + line(id(50)), '23514'));
await test('valid rental transaction and generated totals', async () => {
  await db.exec('begin;' + header(id(50)) + line(id(50)) + 'commit;');
  assert.equal(Number(await scalar(`select total_amount from public.rentals where rental_id='${id(50)}'`)), 900);
});
await test('changing current item price preserves historical price and totals', async () => {
  await db.exec(`update public.items set rental_price=999 where item_id='${id(30)}'`);
  assert.equal(Number(await scalar(`select agreed_rental_price from public.rental_items where rental_id='${id(50)}'`)), 450);
  assert.equal(Number(await scalar(`select total_amount from public.rentals where rental_id='${id(50)}'`)), 900);
});
await test('agreed price cannot be rewritten', () => rejected(`update public.rental_items set agreed_rental_price=10 where rental_id='${id(50)}'`, '23514'));
await test('booked item cannot move shops', () => rejected(`update public.items set shop_id='${id(11)}' where item_id='${id(30)}'`, '23514'));
await test('booked variant cannot move items', () => rejected(`update public.item_variants set item_id='${id(31)}' where variant_id='${id(40)}'`, '23514'));
await test('historical item cannot be deleted', () => rejected(`delete from public.items where item_id='${id(30)}'`, '23001'));
await test('updated_at advances and created_at is preserved', async () => {
  const before = (await db.query(`select created_at, updated_at from public.items where item_id='${id(30)}'`)).rows[0];
  await db.exec(`update public.items set description='Edited',created_at='2000-01-01' where item_id='${id(30)}'`);
  const after = (await db.query(`select created_at, updated_at from public.items where item_id='${id(30)}'`)).rows[0];
  assert.equal(String(before.created_at), String(after.created_at));
  assert.ok(new Date(after.updated_at) >= new Date(before.updated_at));
});
await test('anonymous catalog excludes drafts', () => asUser('anon', null, async () => assert.equal(await scalar('select count(*)::int from public.items'), 2)));
await test('customer only reads own profile and rentals', () => asUser('authenticated', id(1), async () => {
  assert.equal(await scalar('select count(*)::int from public.profiles'), 1);
  assert.equal(await scalar('select count(*)::int from public.rentals'), 1);
  assert.equal(await scalar('select count(*)::int from public.rental_items'), 1);
}));
await test('different customer cannot see rentals or lines', () => asUser('authenticated', id(3), async () => {
  assert.equal(await scalar('select count(*)::int from public.rentals'), 0);
  assert.equal(await scalar('select count(*)::int from public.rental_items'), 0);
}));
await test('shop owner reads own rentals and draft inventory', () => asUser('authenticated', id(2), async () => {
  assert.equal(await scalar('select count(*)::int from public.rentals'), 1);
  assert.equal(await scalar('select count(*)::int from public.items'), 3);
}));
await test('customer cannot promote their role', () => rejected(`set local role authenticated; update public.profiles set role='admin' where id='${id(1)}'`, '42501'));
await test('customer cannot forge a paid rental', () => rejected(`set local role authenticated; update public.rentals set payment_status='paid'`, '42501'));
await test('anonymous role cannot read private profiles', () => rejected('set local role anon; select * from public.profiles', '42501'));
await test('private trigger functions are not exposed to clients', () => rejected('set local role authenticated; select private.set_timestamps()', '42501'));
console.log(`${passed} database tests passed (isolated PGlite; Auth service is not simulated).`);
await db.close();
