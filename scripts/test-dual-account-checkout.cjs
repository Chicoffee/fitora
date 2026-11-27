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
 let saves=0, uploads=0, quotes=0;
 const day=(offset)=>new Date(Date.now()+8*3600000+offset*86400000).toISOString().slice(0,10);
 const dateLabel=(date)=>new Date(date+'T12:00:00Z').toLocaleDateString('en-PH',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
 await page.route('https://*.supabase.co/**',async route=>{
 const req=route.request(),url=new URL(req.url());let data=[];
 if(url.pathname==='/auth/v1/token')data=session;
 else if(url.pathname==='/auth/v1/user')data=user;
 else if(url.pathname==='/rest/v1/profiles')data=req.headers().accept?.includes('vnd.pgrst.object')?profile:[profile];
 else if(url.pathname==='/rest/v1/shops')data=req.headers().accept?.includes('vnd.pgrst.object')?shop:[shop];
 else if(url.pathname.startsWith('/storage/v1/object/') && req.method()==='POST'){uploads++;data={Key:'guide.png'};}
 else if(url.pathname.startsWith('/storage/v1/object/') && req.method()==='GET'){await route.fulfill({status:200,contentType:'image/png',body:fs.readFileSync('tests/fixtures/photo.png')});return;}
 else if(url.pathname==='/rest/v1/rpc/rental_calendar')data=Array.from({length:456},(_,i)=>({calendar_date:day(i),available_quantity:i===5?0:2}));
 else if(url.pathname==='/rest/v1/rpc/rental_quote'){quotes++;data=[{request_id:cid,available_quantity:2,rental_days:2,daily_price:450,subtotal:900,service_fee:0,delivery_fee:0,deposit_amount:500,total_amount:1400}];}
 else if(url.pathname==='/rest/v1/categories')data=[{category_id:cid,category_name:'Dresses'}];
 else if(url.pathname==='/rest/v1/items')data=req.headers().accept?.includes('vnd.pgrst.object')?item:[item];
 else if(url.pathname==='/rest/v1/item_variants')data=variants;
 else if(url.pathname==='/rest/v1/rpc/owner_save_item'){saves++;item={...item,...req.postDataJSON().p_item};data=iid;}
 await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
 });
 await page.goto('http://127.0.0.1:8184');
 const inputFont=await page.getByLabel('Email',{exact:true}).evaluate(e=>getComputedStyle(e).fontFamily);
 assert(inputFont.includes('system-ui'));
 await page.getByLabel('Email',{exact:true}).fill('guide@example.com');
 await page.getByLabel('Password',{exact:true}).fill('test-password');
 await page.getByRole('button',{name:'LOG IN',exact:true}).click();
 await page.getByText('Find your next favorite',{exact:true}).waitFor();
 const tagline=page.getByText('RENT WEAR RETURN',{exact:true});
 await tagline.waitFor();
 assert.equal(await tagline.evaluate(e=>getComputedStyle(e).fontFamily),inputFont);
 assert(Number(await page.getByText('FITORA',{exact:true}).evaluate(e=>getComputedStyle(e).fontWeight))>=700);
 await page.screenshot({path:'.tools/consistent-typography.png'});

 await page.goto('http://127.0.0.1:8184/checkout?productId='+iid+'&variantId='+variants[0].variant_id);
 await page.getByRole('button',{name:'Check availability',exact:true}).click();
 await page.getByText('Total payment',{exact:true}).waitFor();
 assert.equal(quotes,1);
 assert.equal(await page.getByText('Reservations require a customer account.',{exact:true}).count(),0);
 assert.equal(await page.getByRole('button',{name:'Confirm reservation',exact:true}).isEnabled(),true);
 await page.getByRole('button',{name:'Choose pick-up date',exact:true}).click();
 await page.getByTestId('date-calendar').waitFor();
 if(day(0).slice(0,7)!==day(5).slice(0,7))await page.getByRole('button',{name:'Next month',exact:true}).click();
 assert.equal(await page.getByRole('button',{name:dateLabel(day(5)),exact:true}).isDisabled(),true);
 await page.getByRole('button',{name:'Select date',exact:true}).click();
 await page.getByTestId('date-calendar').waitFor({state:'hidden'});
 await page.getByRole('button',{name:'Choose return date',exact:true}).click();
 await page.getByTestId('date-calendar').waitFor();
 if(day(2).slice(0,7)!==day(6).slice(0,7))await page.getByRole('button',{name:'Next month',exact:true}).click();
 assert.equal(await page.getByRole('button',{name:dateLabel(day(5)),exact:true}).isEnabled(),true);
 assert.equal(await page.getByRole('button',{name:dateLabel(day(6)),exact:true}).isDisabled(),true);
 await page.getByRole('button',{name:'Dismiss calendar',exact:true}).click({position:{x:5,y:5}});
 await page.getByTestId('date-calendar').waitFor({state:'hidden'});
 await page.getByLabel('Quantity',{exact:true}).fill('3');
 await page.getByRole('button',{name:'Choose pick-up date',exact:true}).click();
 await page.getByTestId('date-calendar').waitFor();
 assert.equal(await page.getByRole('button',{name:dateLabel(day(0)),exact:true}).isDisabled(),true);
 assert.equal(await page.getByRole('button',{name:'Select date',exact:true}).isDisabled(),true);
 assert.deepEqual(errors,[]);
 console.log('PASS: shop owner in customer mode can open checkout, request quote, and reach enabled reservation confirmation');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
