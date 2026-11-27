const {chromium}=require('../.tools/node_modules/@playwright/test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 try {
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const uid='00000000-0000-4000-8000-000000000001', sid='00000000-0000-4000-8000-000000000002', iid='00000000-0000-4000-8000-000000000003', cid='00000000-0000-4000-8000-000000000004';
 const user={id:uid,email:'guide@example.com',aud:'authenticated',role:'authenticated',app_metadata:{provider:'email'},user_metadata:{},created_at:new Date().toISOString()};
 const profile={id:uid,first_name:'Guide',last_name:'Owner',username:'guide_owner',role:'shop_owner',account_status:'active',profile_image_path:null};
 const shop={shop_id:sid,owner_id:uid,shop_name:'Guide shop',description:'',address:'Manila',opening_time:'09:00:00',closing_time:'18:00:00',shop_status:'active',logo_path:null,cover_image_path:null};
 const variants=[{variant_id:'00000000-0000-4000-8000-000000000005',item_id:iid,size:'S',color:'Pink',quantity:2,status:'available'}];
 let item={item_id:iid,shop_id:sid,category_id:cid,item_name:'Guide dress',description:'A dress',rental_price:450,security_deposit:500,condition:'good',status:'available',size_guide:null,variants,images:[],category:{category_name:'Dresses'},shop};
 const exp=Math.floor(Date.now()/1000)+3600;
 const jwt=[{alg:'HS256',typ:'JWT'},{sub:uid,aud:'authenticated',role:'authenticated',exp},'test'].map(v=>Buffer.from(typeof v==='string'?v:JSON.stringify(v)).toString('base64url')).join('.');
 const session={access_token:jwt,token_type:'bearer',expires_in:3600,expires_at:exp,refresh_token:'test',user};
 let saves=0, uploads=0, decisions=0, returns=0, removals=0, removed=false, rejectRemoval=false;
 const rental={rental_id:iid,reservation_reference:'FT-TEST',rental_status:'ready_for_pickup',payment_status:'unpaid',rental_start_date:'2026-10-20',return_date:'2026-10-22',created_at:'2026-10-20T00:00:00Z',fulfillment_method:'pickup',subtotal:900,service_fee:0,delivery_fee:0,deposit_amount:500,penalty_amount:0,total_amount:1400,shop,payment:{payment_method:'cash',payment_status:'unpaid',reference_number:'SIM-TEST',amount:1400},receipt:{receipt_reference:'RC-TEST',issued_at:'2026-10-20T00:00:00Z'},return_record:null,lines:[{rental_item_id:iid,quantity:1,agreed_rental_price:450,rental_days:2,subtotal:900,item:{item_name:'Guide dress',images:[]},variant:{size:'S',color:'Pink'}}]};

 await page.route('https://*.supabase.co/**',async route=>{
 const req=route.request(),url=new URL(req.url());let data=[];
 if(url.pathname==='/auth/v1/token')data=session;
 else if(url.pathname==='/auth/v1/user')data=user;
 else if(url.pathname==='/rest/v1/profiles')data=req.headers().accept?.includes('vnd.pgrst.object')?profile:[profile];
 else if(url.pathname==='/rest/v1/shops')data=req.headers().accept?.includes('vnd.pgrst.object')?shop:[shop];
 else if(url.pathname.startsWith('/storage/v1/object/') && req.method()==='POST'){uploads++;data={Key:'guide.png'};}
 else if(url.pathname.startsWith('/storage/v1/object/') && req.method()==='GET'){await route.fulfill({status:200,contentType:'image/png',body:fs.readFileSync('tests/fixtures/photo.png')});return;}
 else if(url.pathname==='/rest/v1/rentals')data=req.headers().accept?.includes('vnd.pgrst.object')?rental:[rental];
 else if(url.pathname==='/rest/v1/rpc/owner_booking_customers')data=[{rental_id:iid,first_name:'Customer',last_name:'Test',phone_number:'09123456789'}];
 else if(url.pathname==='/rest/v1/rpc/owner_rental_transition'){decisions++;rental.rental_status=req.postDataJSON().p_next;data=null;}
 else if(url.pathname==='/rest/v1/rpc/owner_record_return'){returns++;rental.rental_status='returned';data=iid;}
 else if(url.pathname==='/rest/v1/categories')data=[{category_id:cid,category_name:'Dresses'}];
 else if(url.pathname==='/rest/v1/rpc/owner_remove_item'){removals++;if(rejectRemoval){await route.fulfill({status:400,contentType:'application/json',body:JSON.stringify({message:'This item has unfinished bookings.',code:'22023'})});return;}removed=true;data='deleted';} else if(url.pathname==='/rest/v1/items')data=req.headers().accept?.includes('vnd.pgrst.object')?item:removed?[]:[item];
 else if(url.pathname==='/rest/v1/item_variants')data=variants;
 else if(url.pathname==='/rest/v1/rpc/owner_save_item'){saves++;item={...item,...req.postDataJSON().p_item};data=iid;}
 await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.goto('http://127.0.0.1:8184');
 await page.getByLabel('Email',{exact:true}).fill('guide@example.com');
 await page.getByLabel('Password',{exact:true}).fill('test-password');
 await page.getByRole('button',{name:'LOG IN',exact:true}).click();
 await page.getByText('Find your next favorite',{exact:true}).waitFor();
 await page.goto('http://127.0.0.1:8184/owner/inventory');
 await page.getByRole('button',{name:'Remove Guide dress',exact:true}).click();
 await page.getByRole('button',{name:'Keep item',exact:true}).click();
 assert.equal(removals,0);
 await page.getByRole('button',{name:'Remove Guide dress',exact:true}).click();
 rejectRemoval=true;
 await page.getByRole('button',{name:'Remove item',exact:true}).click();
 await page.getByText('This item has unfinished bookings.',{exact:true}).waitFor();
 assert.equal(removed,false);
 rejectRemoval=false;
 await page.getByRole('button',{name:'Remove item',exact:true}).click();
 await page.getByText('Item permanently deleted.',{exact:true}).waitFor();
 await page.getByText('No inventory items found.',{exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Remove Guide dress',exact:true}).count(),0);
 assert.equal(removals,2);
 assert.deepEqual(errors,[]);
 console.log('PASS: keep item, protected-booking error, successful removal and refreshed inventory');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

