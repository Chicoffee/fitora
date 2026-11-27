require('../scripts/register-typescript.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createClient}=require('@supabase/supabase-js');
const {createCatalogRepository}=require('../src/repositories/catalog.ts');
const {createRentalRepository}=require('../src/repositories/rentals.ts');
const {createProfileRepository}=require('../src/repositories/profiles.ts');
const {literalPattern,imageUrl}=require('../src/repositories/shared.ts');
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const item={item_id:uuid(1),item_name:'Dress',description:'Live description',rental_price:450,security_deposit:500,condition:'good',status:'available',category_id:uuid(2),shop_id:uuid(3),category:{category_id:uuid(2),category_name:'Dresses'},shop:{shop_id:uuid(3),shop_name:'Shop',address:'Address',shop_status:'active',opening_time:'10:00:00',closing_time:'18:00:00'},images:[
 {image_id:uuid(10),storage_path:'other.png',is_primary:false,display_order:0},
 {image_id:uuid(11),storage_path:'primary.png',is_primary:true,display_order:5},
]};
function setup(responses){
 const calls=[];let index=0;
 const client=createClient('https://test.supabase.co','sb_publishable_test',{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:async(url,init)=>{
  calls.push({url:new URL(url),init});
  const response=responses[index++];assert.ok(response,'Unexpected API request');
  return new Response(init?.method==='HEAD'?null:JSON.stringify(response.body),{status:response.status??200,headers:{'Content-Type':'application/json',...response.headers}});
 }}});
 return {client,calls};
}
test('catalog filters active records, maps actual shop and selects primary image',async()=>{
 const {client,calls}=setup([{body:[item]},{body:[]}]);const result=await createCatalogRepository(client).list();
 assert.equal(result.rows[0].shop.shop_name,'Shop');assert.equal(result.rows[0].rating,null);
 assert.match(result.rows[0].imageUrl,/item-images\/primary.png$/);
 assert.equal(calls[0].url.searchParams.get('status'),'eq.available');assert.equal(calls[0].url.searchParams.get('shop.shop_status'),'eq.active');
});
test('catalog pagination uses stable ordering and one lookahead record',async()=>{
 const {client,calls}=setup([{body:Array.from({length:25},(_,i)=>({...item,item_id:uuid(i+100)}))},{body:[]}]);
 const result=await createCatalogRepository(client).list({page:1});
 assert.equal(result.rows.length,24);assert.equal(result.hasMore,true);
 assert.equal(calls[0].url.searchParams.get('offset'),'24');assert.equal(calls[0].url.searchParams.get('limit'),'25');
 assert.match(calls[0].url.searchParams.get('order'),/item_id/);
});
test('category search joins matches with item-name search',async()=>{
 const {client,calls}=setup([{body:[{category_id:uuid(2)}]},{body:[item]},{body:[]}]);
 await createCatalogRepository(client).list({query:'Dress'});
 assert.match(calls[1].url.searchParams.get('or'),/item_name.ilike/);
 assert.match(calls[1].url.searchParams.get('or'),/category_id.in/);
});
test('search wildcard characters are literal',()=>{
 assert.equal(literalPattern('50%_off'),'%'+'50\\%\\_off'+'%');
});
test('empty saved list and invalid routes do not query the API',async()=>{
 const {client,calls}=setup([]);const repo=createCatalogRepository(client);
 assert.deepEqual((await repo.list({ids:[]})).rows,[]);assert.equal(await repo.detail('pink-dress'),null);
 assert.equal(await repo.shop('bad-id'),null);assert.equal(calls.length,0);
});
test('variant sizes come from backend and remain sorted',async()=>{
 const {client}=setup([{body:item},{body:[
 {variant_id:uuid(6),size:'XL',color:'Pink',quantity:0},
 {variant_id:uuid(7),size:'XS',color:'Pink',quantity:2},
 {variant_id:uuid(8),size:'M',color:'Pink',quantity:1},
 ]},{body:[]}]);const result=await createCatalogRepository(client).detail(uuid(1));
 assert.deepEqual(result.variants.map(v=>v.size),['XS','M','XL']);assert.equal(result.variants[2].quantity,0);
});
test('missing images and untrusted image paths have safe fallbacks',()=>{
 const {client}=setup([]);for(const path of [null,'https://elsewhere.test/image','../secret','/private'])assert.equal(imageUrl(client,path),null);
});
test('API errors are not turned into empty results',async()=>{
 const {client}=setup([{status:400,body:{message:'Query unavailable'}}]);
 await assert.rejects(createCatalogRepository(client).list(),/Query unavailable/);
});
test('rental details keep historical money and tolerate missing relations',async()=>{
 const row={rental_id:uuid(20),customer_id:uuid(30),shop:null,subtotal:246.9,total_amount:756.9,lines:[{rental_item_id:uuid(40),item_id:uuid(1),variant_id:uuid(7),quantity:1,rental_days:2,agreed_rental_price:123.45,subtotal:246.9,item:null,variant:null}]};
 const {client,calls}=setup([{body:row}]);const result=await createRentalRepository(client).detail(uuid(30),uuid(20));
 assert.equal(result.lines[0].agreed_rental_price,123.45);assert.equal(result.total_amount,756.9);
 assert.equal(result.lines[0].name,'Item no longer available');assert.equal(result.lines[0].size,'Unavailable');
 assert.equal(calls[0].url.searchParams.get('customer_id'),'eq.'+uuid(30));
});
test('rental list scopes customer, real status and item search without filtering away other lines',async()=>{
 const {client,calls}=setup([{body:[]}]);await createRentalRepository(client).list(uuid(30),'Completed',0,undefined,'Dress');
 assert.equal(calls[0].url.searchParams.get('customer_id'),'eq.'+uuid(30));
 assert.equal(calls[0].url.searchParams.get('rental_status'),'in.(completed)');
 assert.equal(calls[0].url.searchParams.get('matching_lines'),'not.is.null');
 assert.equal(calls[0].url.searchParams.get('matching_lines.matching_item.item_name'),'ilike.%Dress%');
 assert.match(calls[0].url.searchParams.get('select'),/lines:rental_items/);
});
test('profile repository forwards an explicit update allowlist',async()=>{
 const {client,calls}=setup([{body:{id:uuid(30)}}]);await createProfileRepository(client).update(uuid(30),{first_name:' Test ',last_name:' User ',username:' TEST_USER ',phone_number:'',role:'admin'});
 assert.deepEqual(JSON.parse(calls[0].init.body),{first_name:'Test',last_name:'User',username:'test_user',phone_number:null});
});
test('request abort signals reach the SDK transport',async()=>{
 const controller=new AbortController();const {client,calls}=setup([{body:[]}]);
 await createCatalogRepository(client).list({},controller.signal);
 assert.ok(calls[0].init.signal);
});
