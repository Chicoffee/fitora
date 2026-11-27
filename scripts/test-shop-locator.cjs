const {chromium}=require('../.tools/node_modules/@playwright/test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 try {for(const role of ['customer','shop_owner']){
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const id='00000000-0000-4000-8000-000000000001',shopId='00000000-0000-4000-8000-000000000002';
 const user={id,email:'photo-test@example.com',aud:'authenticated',role:'authenticated',app_metadata:{provider:'email'},user_metadata:{},created_at:new Date().toISOString()};
 let profile={id,first_name:'Photo',last_name:'Test',username:'photo_test',phone_number:null,profile_image_path:null,role,account_status:'active'};
 let shop={shop_id:shopId,owner_id:id,shop_name:'Photo shop',description:'Test shop',address:'Test address',opening_time:'09:00:00',closing_time:'18:00:00',shop_status:'active',logo_path:null,cover_image_path:null};
 const itemId='30000000-0000-4000-8000-000000000001';
 const item={item_id:itemId,item_name:'Pink Flower Dress',description:'A floral dress',rental_price:450,security_deposit:500,condition:'good',status:'available',category_id:id,shop_id:shopId,category:{category_id:id,category_name:'Dress'},shop,images:[{image_id:id,storage_path:'development/pink-flower-dress.png',is_primary:true,display_order:0}]};
 const exp=Math.floor(Date.now()/1000)+3600;
 const jwt=[{alg:'HS256',typ:'JWT'},{sub:id,aud:'authenticated',role:'authenticated',exp},'test'].map(v=>Buffer.from(typeof v==='string'?v:JSON.stringify(v)).toString('base64url')).join('.');
 const session={access_token:jwt,token_type:'bearer',expires_in:3600,expires_at:exp,refresh_token:'test-refresh',user};
 let uploads=0;
 await page.route('https://*.supabase.co/**',async route=>{
 const req=route.request(),url=new URL(req.url());let data=[];
 if(url.pathname==='/auth/v1/token')data=session;
 else if(url.pathname==='/auth/v1/user')data=user;
 else if(url.pathname==='/rest/v1/profiles'){
 if(req.method()==='PATCH')profile={...profile,...req.postDataJSON()};
 data=req.headers().accept?.includes('vnd.pgrst.object')?profile:[profile];
 }else if(url.pathname==='/rest/v1/shops'){
 if(req.method()==='PATCH')shop={...shop,...req.postDataJSON()};
 else await new Promise(r=>setTimeout(r,250));
 data=req.headers().accept?.includes('vnd.pgrst.object')?shop:[shop];
 }else if(url.pathname==='/rest/v1/items')data=req.headers().accept?.includes('vnd.pgrst.object')?item:[item];
 else if(url.pathname==='/rest/v1/item_variants')data=[{variant_id:id,item_id:itemId,size:'S',color:'Pink',quantity:2,status:'available'}];
 else if(url.pathname.startsWith('/storage/v1/object/sign/')&&req.method()==='POST')data={signedURL:'/object/sign/avatars/test.png?token=mock'};
 else if(url.pathname.startsWith('/storage/v1/object/')&&req.method()==='POST'){uploads++;data={Key:'test.png'};}
 else if(url.pathname.startsWith('/storage/v1/object/')&&req.method()==='GET'){await route.fulfill({status:200,contentType:'image/png',body:fs.readFileSync('tests/fixtures/photo.png')});return;}
 else if(url.pathname.includes('/rpc/'))data=[];
 await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 });

 await page.addInitScript(()=>{window.mapUrls=[];window.failMap=false;window.open=(url)=>{if(window.failMap)throw new Error('Blocked');window.mapUrls.push(url);return null;};});
 await page.goto('http://127.0.0.1:8184');
 await page.getByLabel('Email',{exact:true}).fill(user.email);
 await page.getByLabel('Password',{exact:true}).fill('test-password');
 await page.getByRole('button',{name:'LOG IN',exact:true}).click();
 await page.getByRole('button',{name:'LOG IN',exact:true}).waitFor({state:'hidden'});
 if(role==='customer'){
 await page.goto('http://127.0.0.1:8184/product/'+itemId);
 await page.getByRole('button',{name:'View rental shop',exact:true}).click();
 await page.getByText('Shop profile',{exact:true}).waitFor();
 await page.getByRole('button',{name:'View Pink Flower Dress',exact:true}).waitFor();
 assert(new URL(page.url()).searchParams.get('id')===shopId);
 await page.screenshot({path:'.tools/shop-profile-redesign.png'});
 await page.setViewportSize({width:320,height:740});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 await page.getByRole('button',{name:'View Pink Flower Dress',exact:true}).click();
 await page.getByRole('button',{name:'View rental shop',exact:true}).waitFor();
 await page.screenshot({path:'.tools/product-shop-link.png'});
 await page.setViewportSize({width:390,height:844});
 }
 const paths=role==='customer'?['/nearby','/shop?id='+shopId]:['/owner/shop-profile'];
 for(const path of paths){
 await page.goto('http://127.0.0.1:8184'+path);
 if(path.startsWith('/shop?')) await page.getByRole('button',{name:'Shop location and information',exact:true}).click();
 const map=page.getByRole('button',{name:'View on map',exact:true});await map.waitFor();
 let expected='Test address';
 if(role==='shop_owner'){
 expected='123 Quirino Highway, San Jose del Monte, Bulacan';
 await page.getByLabel('Address',{exact:true}).fill(expected);
 }
 await map.click();
 await page.getByRole('button',{name:'Get directions',exact:true}).click();
 const urls=await page.evaluate(()=>window.mapUrls);
 assert.equal(new URL(urls[0]).searchParams.get('query'),expected);
 assert.equal(new URL(urls[1]).searchParams.get('destination'),expected);
 assert.equal(new URL(urls[1]).searchParams.has('origin'),false);
 await page.evaluate(()=>window.failMap=true);await map.click();
 await page.getByText(/Unable to open Maps/).waitFor();
 await page.evaluate(()=>window.failMap=false);await map.click();
 assert.equal(await page.getByText(/Unable to open Maps/).count(),0);
 if(role==='shop_owner'){
 await page.getByLabel('Address',{exact:true}).fill('');assert(await map.isDisabled());
 }else await page.screenshot({path:'.tools/locator-'+(path.startsWith('/nearby')?'nearby':'shop')+'.png'});
 }
 assert.deepEqual(errors,[]);console.log('PASS '+role+' locator uses current address, map/directions open correctly, failures recover'+(role==='shop_owner'?', missing address disabled':''));await page.close();
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
