require('./register-typescript.cjs');
const fs=require('node:fs');const assert=require('node:assert/strict');const {randomUUID}=require('node:crypto');
const {createClient}=require('@supabase/supabase-js');
const {createOwnerRepository}=require('../src/repositories/owner.ts');
const {createRentalRepository}=require('../src/repositories/rentals.ts');
const {createBookingRepository}=require('../src/repositories/booking.ts');
const {createLifecycleRepository}=require('../src/repositories/lifecycle.ts');
process.loadEnvFile('.env.local');process.loadEnvFile('.env.auth-test.local');
const make=()=>createClient(process.env.EXPO_PUBLIC_SUPABASE_URL,process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const owner=make(),customer=make(),anon=make();
const date=n=>new Date(Date.now()+8*3600000+n*86400000).toISOString().slice(0,10);
const fixture={itemId:randomUUID(),variantId:randomUUID(),rentalIds:[]};
const save=()=>fs.writeFileSync('.tools/phase7-fixtures.json',JSON.stringify(fixture,null,2));
const delay=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let channel;
 try {
  for(const [client,prefix] of [[owner,'FITORA_OWNER_TEST'],[customer,'FITORA_TEST']]){
   const {error}=await client.auth.signInWithPassword({email:process.env[prefix+'_EMAIL'],password:process.env[prefix+'_PASSWORD']});assert.ok(!error,error?.message);
  }
  const o=createOwnerRepository(owner),c=createRentalRepository(customer),b=createBookingRepository(customer),ol=createLifecycleRepository(owner),cl=createLifecycleRepository(customer);
  const customerId=(await customer.auth.getUser()).data.user.id;
  fixture.shopId=(await o.shops((await owner.auth.getUser()).data.user.id))[0].shop_id;save();
  await o.saveItem(fixture.shopId,fixture.itemId,{item_name:'Phase 7 QA Outfit',category_id:'10000000-0000-4000-8000-000000000001',description:'Temporary lifecycle test',rental_price:125,security_deposit:50,condition:'good',status:'available'},
   [{variant_id:fixture.variantId,size:'M',color:'Green',quantity:1,status:'available'}],[]);
  const input={p_variant_id:fixture.variantId,p_start_date:date(0),p_return_date:date(2),p_quantity:1,p_fulfillment:'pickup',p_delivery_address:'',p_payment_method:'cash',p_expected_total:300};
  async function book(method='cash'){
   const rid=await b.reserve({...input,p_payment_method:method,p_request_id:randomUUID()});fixture.rentalIds.push(rid);save();return rid;
  }
  const race=await Promise.allSettled([book(),book()]);
  assert.equal(race.filter(x=>x.status==='fulfilled').length,1);
  const rid=fixture.rentalIds[0];assert.equal((await c.detail(customerId,rid)).rental_status,'pending');
  console.log('PASS live concurrent checkout: exactly one reservation, pending status');
  const events=[];
  channel=customer.channel('phase7-test-'+randomUUID()).on('postgres_changes',{event:'UPDATE',schema:'public',table:'rentals',filter:'rental_id=eq.'+rid},p=>events.push(p.new.rental_status));
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(new Error('Realtime subscription timed out')),15000);
   channel.on('system',{},event=>{if(event.status==='ok'){clearTimeout(timer);resolve();}}).subscribe();
  });
  await assert.rejects(cl.transition(rid,'confirmed'),/denied/);
  await assert.rejects(ol.transition(rid,'completed'),/Invalid/);
  await ol.transition(rid,'confirmed');await ol.transition(rid,'ready_for_pickup');
  const codes=await Promise.all([cl.qr(rid),cl.qr(rid)]);
  assert.equal(codes[0].token,codes[1].token);const token=codes[0].token;
  await ol.verify(fixture.shopId,rid,token);assert.equal((await o.booking(fixture.shopId,rid)).rental_status,'ready_for_pickup');
  const pickups=await Promise.allSettled([ol.pickup(fixture.shopId,rid,token),ol.pickup(fixture.shopId,rid,token)]);
  assert.equal(pickups.filter(x=>x.status==='fulfilled').length,1);
  assert.equal((await c.detail(customerId,rid)).rental_status,'rented');
  await assert.rejects(ol.verify(fixture.shopId,rid,token),/used|revoked/);
  console.log('PASS live QR issue/preview, concurrent consumption exactly once, replay denied');
  const args={p_rental_id:rid,p_condition_after:'Good, received and inspected',p_late_daily_rate:100,p_damage_fee:25,p_notes:'Temporary QA'};
  const returns=await Promise.allSettled([ol.recordReturn(args),ol.recordReturn(args)]);
  assert.equal(returns.filter(x=>x.status==='fulfilled').length,1);
  const returned=await c.detail(customerId,rid);assert.equal(returned.rental_status,'returned');assert.equal(returned.return_record.late_days,0);assert.equal(returned.total_amount,325);
  await ol.transition(rid,'completed');
  const complete=await c.detail(customerId,rid);assert.equal(complete.rental_status,'completed');assert.ok(complete.completed_at);
  for(let i=0;i<100 && !events.includes('completed');i++)await delay(200);
  assert.ok(events.includes('rented'),'Missing rented event: '+events.join(','));assert.ok(events.includes('completed'),'Missing completion event: '+events.join(','));
  console.log('PASS concurrent return once, authoritative charges, completion and customer Realtime updates');
  assert.ok((await anon.from('returns').select('*')).error);
  assert.ok((await customer.from('rental_qr_codes').select('token')).error);
  assert.ok((await owner.from('rentals').update({rental_status:'completed'}).eq('rental_id',rid)).error);
  const rejected=await book('gcash');await ol.transition(rejected,'rejected');
  assert.equal((await c.detail(customerId,rejected)).payment.payment_status,'refunded');
  console.log('PASS protected writes, private QR storage, simulated refund rejection and released stock');
  // Leave one isolated pending booking for the browser lifecycle test. Cleanup by exact IDs afterwards.
  fixture.uiRentalId=await book();fixture.customerId=customerId;save();
 }finally{
  if(channel)await customer.removeChannel(channel);
  await owner.auth.signOut({scope:'local'});await customer.auth.signOut({scope:'local'});
 }
})().catch(e=>{console.error('FAIL '+e.message);process.exitCode=1;});
