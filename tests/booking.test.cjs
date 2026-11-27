require('../scripts/register-typescript.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createClient}=require('@supabase/supabase-js');
const {createBookingRepository,BookingError,validCalendarDate}=require('../src/repositories/booking.ts');
const id='00000000-0000-4000-8000-000000000001';
const input={p_variant_id:id,p_start_date:'2027-01-10',p_return_date:'2027-01-12',p_quantity:1,p_fulfillment:'pickup'};
function setup(body,status=200){
 const calls=[];const client=createClient('https://test.supabase.co','sb_publishable_test',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async(url,init)=>{
  calls.push({url:String(url),body:JSON.parse(init.body)});
  return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
 }}});
 return {repo:createBookingRepository(client),calls};
}
test('quote uses server amounts without client arithmetic',async()=>{
 const q={request_id:id,daily_price:123.45,total_amount:987.65,subtotal:246.9,service_fee:7,delivery_fee:0,deposit_amount:733.75,rental_days:2,available_quantity:3};
 const {repo,calls}=setup([q]);assert.deepEqual(await repo.quote(input),q);
 assert.deepEqual(calls[0].body,input);assert.match(calls[0].url,/rpc\/rental_quote$/);
});
test('calendar validation rejects normalized invalid dates',()=>{
 assert.equal(validCalendarDate('2027-02-30'),false);assert.equal(validCalendarDate('2028-02-29'),true);assert.equal(validCalendarDate('garbage'),false);
});
test('invalid input fails before API call',async()=>{
 const {repo,calls}=setup([]);await assert.rejects(repo.quote({...input,p_variant_id:'fake'}),/variant/);
 await assert.rejects(repo.quote({...input,p_quantity:1.2}),/whole quantity/);assert.equal(calls.length,0);
});
test('reserve preserves request ID and reviewed total',async()=>{
 const args={...input,p_request_id:id,p_expected_total:1400,p_delivery_address:'',p_payment_method:'cash'};
 const {repo,calls}=setup(id);assert.equal(await repo.reserve(args),id);assert.deepEqual(calls[0].body,args);
});
test('definitive conflict and uncertain transport errors are distinguished',async()=>{
 const conflict=setup({code:'22023',message:'DATES_CONFLICT'},400);
 await assert.rejects(conflict.repo.reserve({}),e=>e instanceof BookingError&&e.definitive&&e.message.includes('different dates'));
 const unknown=setup({message:'upstream unavailable'},503);
 await assert.rejects(unknown.repo.reserve({}),e=>e instanceof BookingError&&!e.definitive);
});
