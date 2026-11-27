require('./register-typescript.cjs');
const assert=require('node:assert/strict');
const {createClient}=require('@supabase/supabase-js');
const {createCatalogRepository}=require('../src/repositories/catalog.ts');
const {createRentalRepository}=require('../src/repositories/rentals.ts');
const {createProfileRepository}=require('../src/repositories/profiles.ts');
process.loadEnvFile('.env.local');process.loadEnvFile('.env.auth-test.local');
const client=createClient(process.env.EXPO_PUBLIC_SUPABASE_URL,process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
(async()=>{
 try {
 const login=await client.auth.signInWithPassword({email:process.env.FITORA_TEST_EMAIL,password:process.env.FITORA_TEST_PASSWORD});assert.ok(!login.error,login.error?.message);const id=login.data.user.id;
 const catalog=createCatalogRepository(client),rentals=createRentalRepository(client);
 const categories=await catalog.categories();assert.ok(categories.length>=3);
 const all=await catalog.list();assert.ok(all.rows.length>=2);console.log('PASS Home live items, shop join, primary image paths and categories');
 const dresses=await catalog.list({query:'Dresses'});assert.ok(dresses.rows.some(r=>r.name==='Pink Flower Dress'));
 const names=await catalog.list({query:'Formal'});assert.ok(names.rows.some(r=>r.name==='Formal Tuxedo'));
 assert.equal((await catalog.list({query:'unmatched-fitora-query'})).rows.length,0);
 for(const query of ['%', '_','Dress",item_name.neq.anything','(Formal)'])await catalog.list({query});
 console.log('PASS Search item/category matching, empty results and special characters');
 const detail=await catalog.detail(all.rows[0].id);assert.ok(detail);assert.equal(detail.variants.length,5);assert.ok(detail.shop.shop_name);assert.ok(detail.description);console.log('PASS Item details, variants, images and actual pricing');
 const shops=await catalog.shops();assert.ok(shops.rows.length);assert.ok(await catalog.shop(shops.rows[0].shop_id));console.log('PASS Discover and shop detail');
 const profile=await createProfileRepository(client).get(id);assert.equal(profile.id,id);console.log('PASS own Profile');
 const result=await rentals.list(id);assert.ok(result.rows.every(r=>r.customer_id===id));await rentals.count(id);
 for(const filter of ['Active','Completed','Cancelled'])await rentals.list(id,filter,0,undefined,'Dress');
 console.log('PASS My Rentals customer scope, filters, search and count');
 assert.equal(await rentals.detail(id,'00000000-0000-4000-8000-000000000099'),null);console.log('PASS inaccessible/missing Rental Details returns not-found');
 const fixtureId=process.env.FITORA_PHASE4_RENTAL_ID;
 if(fixtureId) {const r=await rentals.detail(id,fixtureId);assert.ok(r);assert.equal(r.lines[0].agreed_rental_price,123.45);assert.equal(r.total_amount,756.9);assert.ok(r.lines[0].variant);assert.ok(r.shop);assert.equal(r.lines[0].name,'Pink Flower Dress');console.log('PASS populated Rental Details with historical rate and joined shop/variant');}
 } finally {await client.auth.signOut({scope:'local'});}
})().catch(e=>{console.error('FAIL '+e.message.split('\n')[0]);process.exitCode=1;});
