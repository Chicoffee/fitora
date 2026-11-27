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
 let saves=0, uploads=0;
 await page.route('https://*.supabase.co/**',async route=>{
 const req=route.request(),url=new URL(req.url());let data=[];
 if(url.pathname==='/auth/v1/token')data=session;
 else if(url.pathname==='/auth/v1/user')data=user;
 else if(url.pathname==='/rest/v1/profiles')data=req.headers().accept?.includes('vnd.pgrst.object')?profile:[profile];
 else if(url.pathname==='/rest/v1/shops')data=req.headers().accept?.includes('vnd.pgrst.object')?shop:[shop];
 else if(url.pathname.startsWith('/storage/v1/object/') && req.method()==='POST'){uploads++;data={Key:'guide.png'};}
 else if(url.pathname.startsWith('/storage/v1/object/') && req.method()==='GET'){await route.fulfill({status:200,contentType:'image/png',body:fs.readFileSync('tests/fixtures/photo.png')});return;}
 else if(url.pathname==='/rest/v1/categories')data=[{category_id:cid,category_name:'Dresses'}];
 else if(url.pathname==='/rest/v1/items')data=req.headers().accept?.includes('vnd.pgrst.object')?item:[item];
 else if(url.pathname==='/rest/v1/item_variants')data=variants;
 else if(url.pathname==='/rest/v1/rpc/owner_save_item'){saves++;item={...item,...req.postDataJSON().p_item};data=iid;}
 await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.goto('http://127.0.0.1:8184');
 await page.getByLabel('Email',{exact:true}).fill('guide@example.com');
 await page.getByLabel('Password',{exact:true}).fill('test-password');
 await page.getByRole('button',{name:'LOG IN',exact:true}).click();
 await page.getByText('Find your next favorite',{exact:true}).waitFor();
 await page.goto('http://127.0.0.1:8184/owner/item/'+iid);
 await page.getByLabel('S Waist (cm)',{exact:true}).fill('76.2');
 await page.getByRole('button',{name:'Inches',exact:true}).click();
 assert.equal(await page.getByLabel('S Waist (in)',{exact:true}).inputValue(),'30');
 const chooserPromise=page.waitForEvent('filechooser');
 await page.getByRole('button',{name:'Add guide image',exact:true}).click();
 await (await chooserPromise).setFiles('tests/fixtures/photo.png');
 await page.getByRole('button',{name:'Replace guide image',exact:true}).waitFor();
 await page.getByRole('button',{name:'Save item',exact:true}).click();
 await page.getByRole('button',{name:'Add item',exact:true}).waitFor();
 assert.equal(saves,1);assert.equal(uploads,1);assert.ok(item.size_guide.image_path.startsWith(sid+'/'));assert.equal(item.size_guide.rows[0].measurements.waist,30);
 await page.goto('http://127.0.0.1:8184/owner/item/'+iid);
 assert.equal(await page.getByLabel('S Waist (in)',{exact:true}).inputValue(),'30');
 await page.getByLabel('S Waist (in)',{exact:true}).fill('0');
 await page.getByRole('button',{name:'Save item',exact:true}).click();
 await page.getByText(/must be greater than 0/).waitFor();assert.equal(saves,1);
 await page.goto('http://127.0.0.1:8184/product/'+iid);
 await page.getByText('Size & Fit',{exact:true}).click();
 await page.getByRole('button',{name:'View size guide',exact:true}).click();
 await page.getByText('30',{exact:true}).waitFor();
 await page.waitForTimeout(500);
 await page.screenshot({path:'.tools/size-guide-customer.png'});
 await page.getByRole('button',{name:'Close Size guide',exact:true}).click();
 assert.deepEqual(errors,[]);
 console.log('PASS: owner edit, conversion, save/reload, invalid measurement, customer sheet and dismissal');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
