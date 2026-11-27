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
await db.exec(`select set_config('request.jwt.claim.sub','${id(1)}',false)`);
const rid=await scalar(`select public.create_pickup_rental('${id(40)}',current_date+3,current_date+5,1)`);
await db.exec(`update rentals set rental_status='pending' where rental_id='${rid}'`);
await test('only rental shop owner receives customer contact projection',async()=>{
 await asUser(3,async()=>{const rows=(await db.query(`select * from owner_booking_customers('${id(10)}')`)).rows;assert.equal(rows.length,1);assert.equal(rows[0].first_name,'Customer');assert.deepEqual(Object.keys(rows[0]).sort(),['first_name','last_name','phone_number','rental_id']);});
 for(const user of [1,2,4])await asUser(user,async()=>assert.equal(await scalar(`select count(*)::int from owner_booking_customers('${id(10)}')`),0));
});
await test('owner dashboard is scoped and counts actual stock',async()=>{
 await asUser(3,async()=>{const d=(await db.query(`select * from owner_dashboard('${id(10)}')`)).rows[0];assert.equal(Number(d.total_bookings),1);assert.equal(Number(d.to_pick_up),0);});
 await asUser(4,()=>denied(`select * from owner_dashboard('${id(10)}')`));
});
await test('own pending booking can be confirmed or rejected',async()=>{
 for(const decision of ['confirmed','rejected'])await asUser(3,async()=>{
 await db.exec(`select owner_booking_decision('${rid}','${decision}')`);
 assert.equal(await scalar(`select rental_status::text from rentals where rental_id='${rid}'`),decision);
 await db.exec(`select owner_booking_decision('${rid}','${decision}')`);
 });
});
await test('customers and unrelated owners cannot decide or trigger QR/return statuses',async()=>{
 for(const user of [1,4])await asUser(user,()=>denied(`select owner_booking_decision('${rid}','confirmed')`));
 await asUser(3,()=>denied(`select owner_booking_decision('${rid}','picked_up')`,'22023'));
});
await test('paid booking cannot be rejected without refund workflow',async()=>{
 await db.exec(`update rentals set payment_status='paid' where rental_id='${rid}'`);
 await asUser(3,()=>denied(`select owner_booking_decision('${rid}','rejected')`,'22023'));
 await db.exec(`update rentals set payment_status='unpaid' where rental_id='${rid}'`);
});
const item={category_id:id(20),item_name:'QA inventory',description:'New item',rental_price:123.45,security_deposit:50,condition:'good',status:'available'};
const variant={variant_id:id(81),size:'S',color:'Blue',quantity:3,status:'available'};
const save=(shop=10,values=[variant],itemId=80,images=[])=>`select owner_save_item('${id(shop)}','${id(itemId)}','${JSON.stringify(item)}','${JSON.stringify(values)}','${JSON.stringify(images)}')`;
await test('atomic owner item + variants save and safe edit',()=>asUser(3,async()=>{
 assert.equal(await scalar(save()),id(80));assert.equal(Number(await scalar(`select rental_price from items where item_id='${id(80)}'`)),123.45);
 await scalar(save(10,[{...variant,quantity:4}]));assert.equal(await scalar(`select quantity from item_variants where variant_id='${id(81)}'`),4);
}));
await test('bad variants roll back entire item save',()=>asUser(3,async()=>{
 await denied(save(10,[{...variant,quantity:-1}]),'23514');
 assert.equal(await scalar(`select count(*)::int from items where item_id='${id(80)}'`),0);
}));
await test('customer and other owner cannot save inventory',async()=>{
 await asUser(1,()=>denied(save()));await asUser(4,()=>denied(save()));
});
await test('existing variants cannot be reassigned',()=>asUser(3,async()=>{
 await scalar(save());await denied(save(10,[{...variant,size:'L'}]),'22023');
}));
await test('photos can only be uploaded into owned shop folders',async()=>{
 const object=`${id(10)}/test.jpg`;
 await asUser(3,async()=>{await db.exec(`insert into storage.objects(bucket_id,name) values('item-images','${object}')`);
 await scalar(save(10,[variant],80,[{image_id:id(82),storage_path:object}]));
 await db.exec(`delete from storage.objects where name='${object}'`);
 assert.equal(await scalar(`select count(*)::int from storage.objects where name='${object}'`),1);
 });
 await asUser(4,()=>denied(`insert into storage.objects(bucket_id,name) values('item-images','${object}')`));
 await asUser(1,()=>denied(`insert into storage.objects(bucket_id,name) values('item-images','${object}')`));
});
console.log(`${passed} owner tests passed`);await db.close();
