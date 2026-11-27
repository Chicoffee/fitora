require('./register-typescript.cjs');
const fs=require('node:fs');const assert=require('node:assert/strict');const {randomUUID}=require('node:crypto');
const {createClient}=require('@supabase/supabase-js');
const {createOwnerRepository}=require('../src/repositories/owner.ts');
const {createBookingRepository}=require('../src/repositories/booking.ts');
process.loadEnvFile('.env.local');process.loadEnvFile('.env.auth-test.local');
const make=()=>createClient(process.env.EXPO_PUBLIC_SUPABASE_URL,process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const owner=make(),customer=make();
const date=n=>new Date(Date.now()+8*3600000+n*86400000).toISOString().slice(0,10);
(async()=>{
 const fixture={itemId:randomUUID(),variantId:randomUUID(),imageId:randomUUID(),rentalIds:[]};
 try{
  assert.ok(process.env.FITORA_OWNER_TEST_EMAIL&&process.env.FITORA_OWNER_TEST_PASSWORD,'Missing owner credentials in ignored local test env');
  const auth=await owner.auth.signInWithPassword({email:process.env.FITORA_OWNER_TEST_EMAIL,password:process.env.FITORA_OWNER_TEST_PASSWORD});assert.ok(!auth.error,auth.error?.message);
  const role=await owner.from('profiles').select('role').eq('id',auth.data.user.id).single();assert.equal(role.data?.role,'shop_owner');
  const repo=createOwnerRepository(owner),shops=await repo.shops(auth.data.user.id);assert.ok(shops.length);
  fixture.shopId=shops[0].shop_id;fixture.photoPath=fixture.shopId+'/'+randomUUID()+'.png';
  fs.writeFileSync('.tools/phase6-fixtures.json',JSON.stringify(fixture,null,2));
  console.log('PASS real owner login, protected role and own shops');
  const file=fs.readFileSync('tests/fixtures/photo.png');await repo.uploadPhoto(fixture.photoPath,file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'image/png');
  const item={item_name:'Phase 6 QA Outfit',category_id:'10000000-0000-4000-8000-000000000001',description:'Temporary owner test outfit',rental_price:125,security_deposit:50,condition:'good',status:'available'};
  const variants=[{variant_id:fixture.variantId,size:'M',color:'Green',quantity:2,status:'available'}];
  await repo.saveItem(fixture.shopId,fixture.itemId,item,variants,[{image_id:fixture.imageId,storage_path:fixture.photoPath}]);
  const detail=await repo.item(fixture.shopId,fixture.itemId);assert.equal(detail.rental_price,125);assert.equal(detail.images[0].storage_path,fixture.photoPath);
  const photo=await fetch(detail.imageUrl);assert.equal(photo.status,200);
  assert.ok((await repo.inventory(fixture.shopId,'Phase 6 QA')).rows.some(i=>i.item_id===fixture.itemId));
  console.log('PASS owner photo upload/public read, atomic item/variant/image save, inventory search');
  const ca=await customer.auth.signInWithPassword({email:process.env.FITORA_TEST_EMAIL,password:process.env.FITORA_TEST_PASSWORD});assert.ok(!ca.error,ca.error?.message);
  const booking=createBookingRepository(customer);
  for(let i=0;i<5;i++){
   const input={p_variant_id:fixture.variantId,p_start_date:date(80+i*3),p_return_date:date(82+i*3),p_quantity:1,p_fulfillment:'pickup'};
   const q=await booking.quote(input);const rid=await booking.reserve({...input,p_request_id:q.request_id,p_expected_total:q.total_amount,p_delivery_address:'',p_payment_method:'cash'});fixture.rentalIds.push(rid);
   fs.writeFileSync('.tools/phase6-fixtures.json',JSON.stringify(fixture,null,2));
  }
  const b=await repo.booking(fixture.shopId,fixture.rentalIds[0]);assert.ok(b.customer.first_name);assert.equal(b.lines[0].size,'M');assert.equal(b.total_amount,300);
  assert.equal((await owner.from('profiles').select('id').eq('id',ca.data.user.id)).data.length,0);
  assert.ok((await repo.dashboard(fixture.shopId)).total_bookings>=5);assert.ok((await repo.transactions(fixture.shopId)).rows.length>=5);
  await repo.saveItem(fixture.shopId,fixture.itemId,{...item,rental_price:130},variants,[{image_id:fixture.imageId,storage_path:fixture.photoPath}]);
  assert.equal((await repo.booking(fixture.shopId,fixture.rentalIds[0])).lines[0].agreed_rental_price,125);
  console.log('PASS owner booking contacts without private profile access, dashboard, transactions and price history');
  const denied=await customer.rpc('owner_save_item',{p_shop_id:fixture.shopId,p_item_id:fixture.itemId,p_item:item,p_variants:variants,p_images:[]});assert.ok(denied.error);
  const upload=await customer.storage.from('item-images').upload(fixture.shopId+'/'+randomUUID()+'.png',file,{contentType:'image/png'});assert.ok(upload.error);
  console.log('PASS customer denied owner inventory RPC and shop photo upload');
 }finally{await owner.auth.signOut({scope:'local'});await customer.auth.signOut({scope:'local'});}
})().catch(e=>{console.error('FAIL '+e.message);process.exitCode=1;});
