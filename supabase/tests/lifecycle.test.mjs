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
const login = user => db.exec(`set local role authenticated;select set_config('request.jwt.claim.sub','${id(user)}',true)`);
const status = rid => scalar(`select rental_status::text from rentals where rental_id='${rid}'`);
const transition = (rid,next) => db.exec(`select owner_rental_transition('${rid}','${next}')`);
async function book(method='cash') {
 await login(1);
 return scalar(`select reserve_rental(gen_random_uuid(),'${id(40)}',(current_timestamp at time zone 'Asia/Manila')::date+1,(current_timestamp at time zone 'Asia/Manila')::date+3,1,'pickup',null,'${method}',null)`);
}
async function ready() {
 const rid=await book(); await login(3); await transition(rid,'confirmed');await transition(rid,'ready_for_pickup');
 await login(1);
 const token=await scalar(`select token from customer_pickup_qr('${rid}')`);
 return {rid,token};
}
const scan=(rid,token,shop=10)=>`select verify_pickup_qr('${id(shop)}','${rid}','${token}')`;
const pickup=(rid,token)=>`select confirm_pickup_qr('${id(10)}','${rid}','${token}')`;
const record=(rid,rate=0,damage=0)=>`select owner_record_return('${rid}','Good, cleaned',${rate},${damage},'Inspected in person')`;
async function transaction(fn) {await db.exec('begin');try{await fn();await db.exec('set constraints all immediate');}finally{await db.exec('rollback');}}

await test('full lifecycle, preview does not consume QR, condition snapshot and totals',()=>transaction(async()=>{
 const {rid,token}=await ready();
 assert.match(token,/^[0-9a-f]{64}$/);
 assert.equal(await scalar(`select token from customer_pickup_qr('${rid}')`),token);
 await login(3);assert.equal(await scalar(scan(rid,token)),rid);assert.equal(await status(rid),'ready_for_pickup');
 await db.exec(pickup(rid,token));assert.equal(await status(rid),'rented');
 await denied(pickup(rid,token),'22023');
 await denied(`update rentals set rental_status='completed' where rental_id='${rid}'`);
 await db.exec(`update items set condition='fair' where item_id='${id(30)}'`);
 await db.exec(record(rid,100,25.50));assert.equal(await status(rid),'returned');
 const ret=(await db.query(`select * from returns where rental_id='${rid}'`)).rows[0];
 assert.equal(ret.late_days,0);assert.equal(Number(ret.late_fee),0);assert.equal(Number(ret.damage_fee),25.5);
 assert.ok(!ret.condition_before.includes('fair'));assert.equal(ret.processed_by,id(3));
 assert.equal(Number(await scalar(`select penalty_amount from rentals where rental_id='${rid}'`)),25.5);
 assert.equal(Number(await scalar(`select total_amount from rentals where rental_id='${rid}'`)),1425.5);
 await denied(record(rid),'22023');await transition(rid,'completed');assert.equal(await status(rid),'completed');
 await transition(rid,'completed');await denied(`select owner_rental_transition('${rid}','rented')`,'22023');
 await login(1);assert.equal(await scalar('select count(*)::int from returns'),1);
 await login(2);assert.equal(await scalar('select count(*)::int from returns'),0);
 await login(4);assert.equal(await scalar('select count(*)::int from returns'),0);
}));
await test('QR table and mutation RPCs deny anonymous and unrelated participants',()=>transaction(async()=>{
 const {rid,token}=await ready();
 for(const user of [1,2,4]){
  await login(user);await denied(scan(rid,token));await denied(pickup(rid,token));await denied(record(rid));
  await denied(`select owner_rental_transition('${rid}','ready_for_pickup')`);
 }
 for(const user of [2,3,4]){await login(user);await denied(`select * from customer_pickup_qr('${rid}')`);}
 for(const user of [1,3]){await login(user);await denied('select token from rental_qr_codes');await denied("insert into returns(rental_id) values(gen_random_uuid())");}
 await db.exec("set local role anon;select set_config('request.jwt.claim.sub','',true)");
 for(const sql of [scan(rid,token),pickup(rid,token),record(rid),`select * from customer_pickup_qr('${rid}')`,'select * from returns'])await denied(sql);
}));
await test('expired, forged, wrong-shop, cancelled and wrong-booking QR rejected',()=>transaction(async()=>{
 const {rid,token}=await ready();await login(3);
 await denied(scan(rid,'0'.repeat(64)),'22023');await denied(scan(rid,token,11));await denied(scan(id(999),token),'22023');
 await db.exec('reset role');
 await db.exec(`update rental_qr_codes set created_at=clock_timestamp()-interval '2 hours',expires_at=clock_timestamp()-interval '1 hour' where rental_id='${rid}'`);
 await login(3);await denied(scan(rid,token),'22023');await denied(pickup(rid,token),'22023');
 await login(1);const replacement=await scalar(`select token from customer_pickup_qr('${rid}')`);assert.notEqual(token,replacement);
 await db.exec('reset role');await db.exec(`update rentals set rental_status='cancelled' where rental_id='${rid}'`);
 assert.equal(await scalar(`select status from rental_qr_codes where token='${replacement}'`),'revoked');
 await login(3);await denied(scan(rid,replacement),'22023');await denied(pickup(rid,replacement),'22023');
}));
await test('suspended owner and suspended shop fail closed',()=>transaction(async()=>{
 const {rid,token}=await ready();await db.exec('reset role');
 await db.exec(`update profiles set account_status='suspended' where id='${id(3)}'`);
 await login(3);await denied(scan(rid,token));await denied(pickup(rid,token));await denied(record(rid));
 await db.exec('reset role');await db.exec(`update profiles set account_status='active' where id='${id(3)}';update shops set shop_status='suspended' where shop_id='${id(10)}'`);
 await login(3);await denied(scan(rid,token));await denied(pickup(rid,token));
}));
await test('skipped/backward transitions denied; cash and simulated-paid rejection',()=>transaction(async()=>{
 for(const method of ['cash','gcash']){
  const rid=await book(method);await login(3);
  for(const next of ['ready_for_pickup','rented','returned','completed'])await denied(`select owner_rental_transition('${rid}','${next}')`,'22023');
  await denied(`select owner_rental_transition('${rid}',null)`,'22023');
  await transition(rid,'rejected');assert.equal(await status(rid),'rejected');
  if(method==='gcash')assert.equal(await scalar(`select payment_status::text from payments where rental_id='${rid}'`),'refunded');
  await denied(`select owner_rental_transition('${rid}','confirmed')`,'22023');
 }
 await login(1);assert.equal((await db.query(`select * from rental_quote('${id(40)}',current_date+3,current_date+5,2,'pickup')`)).rows[0].available_quantity,2);
}));
await test('early pickup allowed once ready; no QR before ready',()=>transaction(async()=>{
 await login(1);const rid=await scalar(`select create_pickup_rental('${id(40)}',current_date+5,current_date+7,1)`);
 await denied(`select * from customer_pickup_qr('${rid}')`,'22023');
 await login(3);await transition(rid,'confirmed');await transition(rid,'ready_for_pickup');
 await login(1);const token=await scalar(`select token from customer_pickup_qr('${rid}')`);
 await login(3);await db.exec(pickup(rid,token));assert.equal(await status(rid),'rented');
}));
await test('late fees server-calculated; overdue stock held until return',()=>transaction(async()=>{
 // Historical imported rental fixture, not client-created or date-editable.
 await db.exec(`insert into rentals(rental_id,customer_id,shop_id,rental_start_date,return_date,subtotal,deposit_amount,rental_status)
 values('${id(90)}','${id(1)}','${id(10)}',(current_timestamp at time zone 'Asia/Manila')::date-5,(current_timestamp at time zone 'Asia/Manila')::date-2,2700,1000,'rented');
 insert into rental_items(rental_id,item_id,variant_id,quantity,agreed_rental_price,rental_days)
 values('${id(90)}','${id(30)}','${id(40)}',2,450,3)`);
 await login(1);await denied(`select * from rental_quote('${id(40)}',current_date+20,current_date+22,1,'pickup')`,'22023');
 await login(3);await denied(`update item_variants set quantity=1 where variant_id='${id(40)}'`,'23514');
 for(const [rate,damage] of [[-1,0],[0,-1],['null',0],["'NaN'",0],[0,1.001]])await denied(record(id(90),rate,damage),'22023');
 await db.exec(record(id(90),125,50));
 const ret=(await db.query(`select * from returns where rental_id='${id(90)}'`)).rows[0];
 assert.equal(ret.late_days,2);assert.equal(Number(ret.late_fee),250);
 await login(1);await denied(`select * from rental_quote('${id(40)}',current_date+1,current_date+2,1,'pickup')`,'22023');
 assert.equal((await db.query(`select * from rental_quote('${id(40)}',current_date+2,current_date+3,2,'pickup')`)).rows[0].available_quantity,2);
 await login(1);assert.equal((await db.query(`select * from rental_quote('${id(40)}',current_date+20,current_date+22,2,'pickup')`)).rows[0].available_quantity,2);
}));
await test('pickup blocks garments still out on a previous rental and leaves QR unused',()=>transaction(async()=>{
 const {rid,token}=await ready();await db.exec('reset role');
 await db.exec(`insert into rentals(rental_id,customer_id,shop_id,rental_start_date,return_date,subtotal,rental_status)
 values('${id(91)}','${id(2)}','${id(10)}',current_date-5,current_date-2,2700,'rented');
 insert into rental_items(rental_id,item_id,variant_id,quantity,agreed_rental_price,rental_days)
 values('${id(91)}','${id(30)}','${id(40)}',2,450,3)`);
 await login(3);await denied(pickup(rid,token),'22023');
 assert.equal(await status(rid),'ready_for_pickup');
 await db.exec(record(id(91)));await denied(pickup(rid,token),'22023');
 assert.equal(await status(rid),'ready_for_pickup');
 await db.exec('reset role');
 assert.equal(await scalar(`select status from rental_qr_codes where token='${token}'`),'active');
 // Move the recorded return back two business days to simulate cleaning elapsing.
 await db.exec(`update returns set returned_at=(current_date-2)::timestamp at time zone 'Asia/Manila' where rental_id='${id(91)}'`);
 await login(3);await db.exec(pickup(rid,token));assert.equal(await status(rid),'rented');
}));
const resolvePayment=(rid,action)=>`select owner_resolve_payment('${rid}','${action}')`;
await test('owner closes unpaid ready booking, releases stock and revokes QR',()=>transaction(async()=>{
 const {rid,token}=await ready();await login(3);
 await db.exec(resolvePayment(rid,'void'));
 assert.equal(await status(rid),'cancelled');
 assert.equal(await scalar(`select payment_status::text from rentals where rental_id='${rid}'`),'voided');
 assert.equal(await scalar(`select payment_status::text from payments where rental_id='${rid}'`),'voided');
 assert.equal(Number(await scalar(`select amount from payments where rental_id='${rid}'`)),1400);
 assert.equal(await scalar(`select payment_closed_by from rentals where rental_id='${rid}'`),id(3));
 const audit=await scalar(`select payment_closed_at::text from rentals where rental_id='${rid}'`);
 assert.ok(audit);await db.exec(resolvePayment(rid,'void'));
 assert.equal(await scalar(`select payment_closed_at::text from rentals where rental_id='${rid}'`),audit);
 await denied(pickup(rid,token),'22023');await db.exec('reset role');
 assert.equal(await scalar(`select status from rental_qr_codes where token='${token}'`),'revoked');
 assert.equal(await scalar(`select count(*)::int from notifications where rental_id='${rid}' and kind='payment_updated'`),2);
 await login(1);assert.equal((await db.query(`select * from rental_quote('${id(40)}',current_date+1,current_date+3,2,'pickup')`)).rows[0].available_quantity,2);
}));
await test('unpaid cancellation works before confirmation and after confirmation',()=>transaction(async()=>{
 for(const confirm of [false,true]){
  const rid=await book();await login(3);if(confirm)await transition(rid,'confirmed');
  await db.exec(resolvePayment(rid,'void'));assert.equal(await status(rid),'cancelled');
 }
}));
await test('closed unpaid bookings keep their terminal rental status',()=>transaction(async()=>{
 for(const state of ['cancelled','rejected','expired']){
  const rid=await book();await db.exec(`reset role;update rentals set rental_status='${state}' where rental_id='${rid}'`);
  await login(3);await db.exec(resolvePayment(rid,'void'));assert.equal(await status(rid),state);
 }
}));
await test('cancelled paid booking can be marked refunded once, using recorded amount',()=>transaction(async()=>{
 const rid=await book('gcash');
 // Legacy cancelled-but-not-refunded fixture; normal demo cancellation already refunds.
 await db.exec(`reset role;update rentals set rental_status='cancelled' where rental_id='${rid}'`);
 await login(3);await db.exec(resolvePayment(rid,'refund'));
 assert.equal(await scalar(`select payment_status::text from rentals where rental_id='${rid}'`),'refunded');
 assert.equal(await scalar(`select payment_status::text from payments where rental_id='${rid}'`),'refunded');
 assert.equal(await scalar(`select paid_at from payments where rental_id='${rid}'`),null);
 assert.equal(Number(await scalar(`select amount from payments where rental_id='${rid}'`)),1400);
 assert.equal(await scalar(`select payment_closed_by from rentals where rental_id='${rid}'`),id(3));
 const audit=await scalar(`select payment_closed_at::text from rentals where rental_id='${rid}'`);
 await db.exec(resolvePayment(rid,'refund'));
 assert.equal(await scalar(`select payment_closed_at::text from rentals where rental_id='${rid}'`),audit);
 await login(1);assert.equal(await scalar(`select payment_status::text from rentals where rental_id='${rid}'`),'refunded');
}));
await test('unpaid cannot be labelled refunded; active paid cannot be voided or refunded',()=>transaction(async()=>{
 const unpaid=await book();await login(3);await denied(resolvePayment(unpaid,'refund'),'22023');
 await db.exec(`reset role;update rentals set rental_status='cancelled' where rental_id='${unpaid}'`);
 await login(3);await denied(resolvePayment(unpaid,'refund'),'22023');
 const paid=await book('gcash');await login(3);
 for(const action of ['void','refund','paid'])await denied(resolvePayment(paid,action),'22023');
 await denied(`select owner_resolve_payment('${paid}',null)`,'22023');
 assert.equal(await scalar(`select payment_status::text from rentals where rental_id='${paid}'`),'paid');
}));
await test('customer, unrelated owner, anonymous and suspended owner cannot resolve payments',()=>transaction(async()=>{
 const rid=await book();
 for(const user of [1,2,4]){await login(user);await denied(resolvePayment(rid,'void'));}
 await db.exec("set local role anon;select set_config('request.jwt.claim.sub','',true)");await denied(resolvePayment(rid,'void'));
 await db.exec(`reset role;update profiles set account_status='suspended' where id='${id(3)}'`);
 await login(3);await denied(resolvePayment(rid,'void'));
}));
await test('pickup wins: payment closure denied after handover, return and completion',()=>transaction(async()=>{
 const {rid,token}=await ready();await login(3);await db.exec(pickup(rid,token));
 await denied(resolvePayment(rid,'void'),'22023');await denied(resolvePayment(rid,'refund'),'22023');
 await db.exec(record(rid));await denied(resolvePayment(rid,'void'),'22023');
 await transition(rid,'completed');await denied(resolvePayment(rid,'void'),'22023');
 await db.exec(`reset role;update rentals set rental_status='cancelled' where rental_id='${rid}'`);
 await login(3);await denied(resolvePayment(rid,'void'),'22023');
}));
await test('payment mismatch and direct owner table mutations are denied',()=>transaction(async()=>{
 const rid=await book();await login(3);
 await denied(`update payments set payment_status='refunded' where rental_id='${rid}'`);
 await denied(`update rentals set payment_status='voided',payment_closed_by='${id(3)}' where rental_id='${rid}'`);
 await db.exec(`reset role;update payments set payment_status='paid',paid_at=clock_timestamp() where rental_id='${rid}'`);
 await login(3);await denied(resolvePayment(rid,'void'),'22023');
}));
await test('legacy unpaid booking without a payment is closed without creating a fake transaction',()=>transaction(async()=>{
 const rid=await book();await db.exec(`reset role;delete from receipts where rental_id='${rid}';delete from payments where rental_id='${rid}'`);
 await login(3);await db.exec(resolvePayment(rid,'void'));
 assert.equal(await scalar(`select count(*)::int from payments where rental_id='${rid}'`),0);
 assert.equal(await scalar(`select payment_status::text from rentals where rental_id='${rid}'`),'voided');
}));
console.log(`${passed} lifecycle and owner-payment tests passed`);await db.close();
