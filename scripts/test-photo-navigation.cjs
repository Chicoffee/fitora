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
 }else if(url.pathname.startsWith('/storage/v1/object/sign/')&&req.method()==='POST')data={signedURL:'/object/sign/avatars/test.png?token=mock'};
 else if(url.pathname.startsWith('/storage/v1/object/')&&req.method()==='POST'){uploads++;data={Key:'test.png'};}
 else if(url.pathname.startsWith('/storage/v1/object/')&&req.method()==='GET'){await route.fulfill({status:200,contentType:'image/png',body:fs.readFileSync('tests/fixtures/photo.png')});return;}
 else if(url.pathname.includes('/rpc/'))data=[];
 await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.goto('http://127.0.0.1:8184');
 await page.getByLabel('Email',{exact:true}).fill(user.email);
 await page.getByLabel('Password',{exact:true}).fill('test-password');
 await page.getByRole('button',{name:'LOG IN',exact:true}).click();
 await page.waitForURL(role==='customer'?'**/':'**/owner');
 // Wait for authenticated navigation before opening the editor.
 await page.getByRole('button',{name:'LOG IN',exact:true}).waitFor({state:'hidden'});
 await page.goto('http://127.0.0.1:8184/edit-profile');
 await page.getByLabel('First name',{exact:true}).fill('Unsaved draft');
 async function upload(button){const selected=page.waitForEvent('filechooser');await page.getByRole('button',{name:button,exact:true}).click();await (await selected).setFiles('tests/fixtures/photo.png');}
 await upload('Change profile photo');
 await page.getByText('Photo saved.',{exact:true}).waitFor();
 assert.equal(new URL(page.url()).pathname,'/edit-profile');
 assert.equal(await page.getByLabel('First name',{exact:true}).inputValue(),'Unsaved draft');
 assert.ok(profile.profile_image_path);
 assert.equal(uploads,1);
 console.log('PASS '+role+' avatar upload stays in edit profile and preserves draft');
 if(role==='shop_owner'){
 await page.goto('http://127.0.0.1:8184/owner/shop-profile');
 await page.getByLabel('Shop name',{exact:true}).fill('Unsaved shop draft');
 await upload('Change shop logo');
 await page.getByText('Photo saved.',{exact:true}).waitFor();
 await page.waitForTimeout(600);
 assert.equal(new URL(page.url()).pathname,'/owner/shop-profile');
 assert.equal(await page.getByLabel('Shop name',{exact:true}).inputValue(),'Unsaved shop draft');
 await upload('Change shop cover');
 await page.waitForTimeout(600);
 assert.equal(new URL(page.url()).pathname,'/owner/shop-profile');
 assert.equal(await page.getByLabel('Shop name',{exact:true}).inputValue(),'Unsaved shop draft');
 assert.ok(shop.logo_path);assert.ok(shop.cover_image_path);assert.equal(uploads,3);
 console.log('PASS owner shop logo and cover refresh preserves editor/navigation/draft');
 }
 assert.deepEqual(errors,[]);await page.close();
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
