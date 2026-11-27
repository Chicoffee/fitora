require('../scripts/register-typescript.cjs');
const {test}=require('node:test');const assert=require('node:assert/strict');
const {createClient}=require('@supabase/supabase-js');
const {createLifecycleRepository,pickupToken}=require('../src/repositories/lifecycle.ts');
const token='a'.repeat(64);
function setup(responses){
 const calls=[];let index=0;
 const client=createClient('https://test.supabase.co','sb_publishable_test',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async(url,init)=>{
  calls.push({url:new URL(url),body:JSON.parse(init.body)});const r=responses[index++];assert.ok(r);
  return new Response(JSON.stringify(r.body),{status:r.status??200,headers:{'Content-Type':'application/json'}});
 }}});
 return {repo:createLifecycleRepository(client),calls};
}
test('only opaque FITORA QR or manual token accepted',()=>{
 assert.equal(pickupToken('fitora:pickup:'+token),token);assert.equal(pickupToken(' '+token+' '),token);
 for(const value of ['https://evil.example/'+token,'customer@example.com','',token+'x'])assert.throws(()=>pickupToken(value));
});
test('preview is scoped to the selected shop and booking and never consumes QR',async()=>{
 const {repo,calls}=setup([{body:'rental'}]);await repo.verify('shop','rental','fitora:pickup:'+token);
 assert.match(calls[0].url.pathname,/verify_pickup_qr$/);assert.deepEqual(calls[0].body,{p_shop_id:'shop',p_rental_id:'rental',p_token:token});assert.equal(calls.length,1);
});
test('mismatch and expiry surfaced without returning a valid preview',async()=>{
 const {repo}=setup([{body:'other'},{status:400,body:{message:'QR expired'}}]);
 await assert.rejects(repo.verify('shop','rental',token),/does not match/);await assert.rejects(repo.verify('shop','rental',token),/expired/);
});
test('pickup is a separate authenticated RPC and forwards server errors',async()=>{
 const {repo,calls}=setup([{status:400,body:{message:'QR already used'}}]);
 await assert.rejects(repo.pickup('shop','rental',token),/already used/);assert.match(calls[0].url.pathname,/confirm_pickup_qr$/);
});
test('return does not accept client timestamps, late days, totals or status',async()=>{
 const {repo,calls}=setup([{body:'return-id'}]);
 const input={p_rental_id:'rental',p_condition_after:'Good',p_late_daily_rate:100,p_damage_fee:25,p_notes:'Inspected'};
 assert.equal(await repo.recordReturn(input),'return-id');assert.deepEqual(calls[0].body,input);
});
