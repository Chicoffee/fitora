const {chromium}=require('../.tools/node_modules/@playwright/test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 try {for(const role of ['customer']){
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const id='00000000-0000-4000-8000-000000000001',shopId='00000000-0000-4000-8000-000000000002';
 const user={id,email:'photo-test@example.com',aud:'authenticated',role:'authenticated',app_metadata:{provider:'email'},user_metadata:{},created_at:new Date().toISOString()};
 let profile={id,first_name:'Photo',last_name:'Test',username:'photo_test',phone_number:null,profile_image_path:null,role,account_status:'active'};
 let shop={shop_id:shopId,owner_id:id,shop_name:'Photo shop',description:'Test shop',address:'Test address',opening_time:'09:00:00',closing_time:'18:00:00',shop_status:'active',logo_path:null,cover_image_path:null};
 const exp=Math.floor(Date.now()/1000)+3600;
 const jwt=[{alg:'HS256',typ:'JWT'},{sub:id,aud:'authenticated',role:'authenticated',exp},'test'].map(v=>Buffer.from(typeof v==='string'?v:JSON.stringify(v)).toString('base64url')).join('.');
 const session={access_token:jwt,token_type:'bearer',expires_in:3600,expires_at:exp,refresh_token:'test-refresh',user};
 let uploads=0; let reviewRequests=0; let application=null; let submissions=0;
 await page.route('https://*.supabase.co/**',async route=>{
 const req=route.request(),url=new URL(req.url());let data=[]; if(url.pathname.includes('reviews'))reviewRequests++;
 if(url.pathname==='/auth/v1/token')data=session;
 else if(url.pathname==='/auth/v1/user')data=user;
 else if(url.pathname==='/rest/v1/shop_applications'){ if(req.method()==='POST'){submissions++; application={...req.postDataJSON(),application_id:shopId,applicant_id:id,status:'pending',created_at:new Date().toISOString(),decision_note:null,shop_id:null};} data=application;}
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
 await page.getByRole('button',{name:'LOG IN',exact:true}).waitFor({state:'hidden'});

 await page.goto('http://127.0.0.1:8184/profile');
 assert.equal(await page.getByRole('button',{name:'Switch profile',exact:true}).count(),0);
 await page.getByRole('button',{name:'Start a business',exact:true}).click();
 await page.getByRole('button',{name:'Submit application',exact:true}).waitFor();
 await page.getByRole('button',{name:'Submit application',exact:true}).click();
 await page.getByText('Enter your shop name and full address.',{exact:true}).waitFor();
 assert.equal(submissions,0);
 await page.getByLabel('Shop name',{exact:true}).fill('QA Rental Shop');
 await page.getByLabel('Full shop address',{exact:true}).fill('123 Main Street, Manila');
 await page.getByLabel('Business phone number',{exact:true}).fill('09123456789');
 await page.getByLabel('Business email',{exact:true}).fill('shop@example.com');
 await page.getByRole('button',{name:'Submit application',exact:true}).click();
 await page.getByText('Application under review',{exact:true}).waitFor();
 assert.equal(submissions,1);
 assert.equal(await page.getByRole('button',{name:'Submit application',exact:true}).count(),0);
 await page.reload();
 await page.getByText('Application under review',{exact:true}).waitFor();
 await page.screenshot({path:'.tools/business-pending.png'});
 application.status='rejected'; application.decision_note='Please provide the full street address';
 await page.getByRole('button',{name:'Refresh application status',exact:true}).click();
 await page.getByText('Please provide the full street address',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Submit application',exact:true}).waitFor();
 
 application.status='approved'; application.shop_id=shopId; profile={...profile,role:'shop_owner'};
 await page.getByRole('button',{name:'Refresh application status',exact:true}).click();
 await page.goto('http://127.0.0.1:8184/profile');
 await page.getByRole('button',{name:'Switch profile',exact:true}).click();
 await page.getByRole('button',{name:'Switch to shop profile',exact:true}).click();
 await page.getByRole('button',{name:'Switch profile',exact:true}).waitFor();
 assert(new URL(page.url()).pathname.startsWith('/owner'));
 await page.getByRole('button',{name:'Shop profile',exact:true}).waitFor();
 await page.screenshot({path:'.tools/dual-owner-profile.png'});
 await page.getByRole('button',{name:'Switch profile',exact:true}).click();
 await page.getByRole('button',{name:'Switch to customer profile',exact:true}).click();
 await page.getByRole('button',{name:'My Rentals',exact:true}).waitFor();
 await page.getByRole('button',{name:'Switch profile',exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Start a business',exact:true}).count(),0);
 assert(!new URL(page.url()).pathname.startsWith('/owner'));
 await page.getByRole('button',{name:'Switch profile',exact:true}).click();
 await page.getByText('Your Fitora shop',{exact:true}).waitFor();
 await page.waitForTimeout(400);
 await page.screenshot({path:'.tools/profile-picker.png'});
 await page.getByRole('button',{name:'Close Switch profile',exact:true}).click();
 await page.screenshot({path:'.tools/dual-customer-profile.png'});
 await page.reload();
 await page.getByRole('button',{name:'Switch profile',exact:true}).waitFor();
 await page.getByRole('button',{name:'My Rentals',exact:true}).click();
 await page.getByText('My Rentals',{exact:true}).first().waitFor();
 await page.goto('http://127.0.0.1:8184/profile');
 await page.getByRole('button',{name:'Switch profile',exact:true}).click();
 await page.getByRole('button',{name:'Switch to shop profile',exact:true}).click();
 await page.getByRole('button',{name:'Switch profile',exact:true}).waitFor();
 console.log('PASS application approval refresh, both profile modes, retained customer navigation, owner navigation and reload');
 
 assert.deepEqual(errors,[]);await page.close();
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
