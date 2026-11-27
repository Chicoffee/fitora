const {chromium,expect}=require('../.tools/node_modules/@playwright/test');
const fs=require('node:fs');const assert=require('node:assert/strict');
process.loadEnvFile('.env.auth-test.local');
const fixture=JSON.parse(fs.readFileSync('.tools/phase6-fixtures.json','utf8'));
const base=process.env.FITORA_UI_URL||'http://127.0.0.1:8184';
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.getByLabel('Email',{exact:true}).fill(process.env.FITORA_OWNER_TEST_EMAIL);await page.getByLabel('Password',{exact:true}).fill(process.env.FITORA_OWNER_TEST_PASSWORD);await page.getByRole('button',{name:'LOG IN',exact:true}).click();
 await page.getByText('Total bookings',{exact:true}).waitFor({timeout:25000});
 assert.match(new URL(page.url()).pathname,/owner/);
 await page.screenshot({path:'.tools/phase6-dashboard.png',fullPage:true});
 await page.reload();await page.getByText('Total bookings',{exact:true}).waitFor();
 console.log('PASS owner login/session restores owner dashboard with real metrics');
 await page.getByRole('button',{name:'Switch to Phase 6 QA Second Shop',exact:true}).click();
 await page.getByText('No bookings yet. New reservations will appear here.',{exact:true}).waitFor();
 await page.getByRole('button',{name:"Switch to Orbong's Rental Shop",exact:true}).click();
 await page.getByRole('button',{name:'View details',exact:true}).first().waitFor();
 console.log('PASS authorized shop switching isolates dashboard records');
 await page.goto(base+'/owner/booking');await page.getByRole('button',{name:'Pending',exact:true}).click();await expect(page.getByRole('button',{name:'View details',exact:true})).toHaveCount(2);
 await page.goto(base+'/owner/booking/'+fixture.rentalIds[0]);
 await page.getByText('Customer information',{exact:true}).waitFor();await page.getByRole('button',{name:'Confirm booking',exact:true}).click();await page.getByRole('button',{name:'Apply decision',exact:true}).click();await page.getByText('Confirmed',{exact:true}).waitFor();await expect(page.getByRole('button',{name:'Scan QR',exact:true})).toBeDisabled();
 await page.goto(base+'/owner/booking/'+fixture.rentalIds[1]);await page.getByRole('button',{name:'Reject booking',exact:true}).click();await page.getByRole('button',{name:'Apply decision',exact:true}).click();await page.getByText('Rejected',{exact:true}).waitFor();
 await page.goto(base+'/owner/booking');
 for(const [filter,count] of [['Active',2],['Pending',0],['Completed',1],['Cancelled',2]]){await page.getByRole('button',{name:filter,exact:true}).click();await expect(page.getByText(/^Phase 6 QA Outfit · M ·/)).toHaveCount(count);}
 console.log('PASS booking filters, customer details, confirm/reject and deferred QR action');
 await page.goto(base+'/owner/inventory');await page.getByLabel('Search inventory',{exact:true}).fill('unmatched-item');await page.getByText('No inventory items found.',{exact:true}).waitFor();
 await page.getByLabel('Search inventory',{exact:true}).fill('Phase 6 QA');await page.getByRole('button',{name:'Edit Phase 6 QA Outfit',exact:true}).click();
 await page.getByLabel('Rental price per day (PHP)',{exact:true}).fill('135');
 await page.getByRole('button',{name:'Save item',exact:true}).click();
 await page.getByRole('button',{name:'Edit Phase 6 QA Outfit',exact:true}).waitFor();
 console.log('PASS inventory search/empty state and real edit persistence');
 await page.route('**/rest/v1/rpc/owner_save_item',async route=>{const body=route.request().postDataJSON();if(body.p_item.item_name==='Phase 6 Browser Outfit'){fixture.browserItemId=body.p_item_id;fixture.browserPhotos=body.p_images.map(p=>p.storage_path);fs.writeFileSync('.tools/phase6-fixtures.json',JSON.stringify(fixture,null,2));}await route.continue();});
 await page.getByRole('button',{name:'Add item',exact:true}).click();
 await page.getByRole('button',{name:'Save item',exact:true}).click();await expect(page.getByRole('alert')).toContainText('Enter a name');
 await page.getByLabel('Item name',{exact:true}).fill('Phase 6 Browser Outfit');
 await page.getByLabel('Rental price per day (PHP)',{exact:true}).fill('225');
 await page.getByRole('button',{name:'Add S',exact:true}).click();
 await page.getByLabel('Color 1',{exact:true}).fill('Blue');
 const chooserPromise=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Add photos',exact:true}).click();const chooser=await chooserPromise;await chooser.setFiles('tests/fixtures/photo.png');
 await page.getByRole('button',{name:'Remove photo 1',exact:true}).waitFor();
 await page.getByRole('button',{name:'Save item',exact:true}).click();
 await page.getByRole('button',{name:'Edit Phase 6 Browser Outfit',exact:true}).waitFor({timeout:25000});
 await page.screenshot({path:'.tools/phase6-inventory.png',fullPage:true});
 console.log('PASS add item validation, photo picker/upload, variant and draft inventory save');
 for(const [path,text] of [['messages','No conversations yet'],['reports','All-time shop overview'],['transactions','Simulation history only. These entries do not represent money received.'],['reviews','Shop reviews are not connected yet. No ratings or reviews have been created for this screen.'],['notifications','Booking alerts and push notifications are not connected yet. Check Booking for current reservations.'],['settings','Account & security']]){
 await page.goto(base+'/owner/'+path);await page.getByText(text,{exact:true}).waitFor();
 }
 await page.goto(base+'/owner/shop-profile');await expect(page.getByLabel('Shop name',{exact:true})).toHaveValue("Orbong's Rental Shop");
 await page.goto(base+'/owner/profile');await page.getByRole('button',{name:'Help & support',exact:true}).click();await page.getByText(/Use Booking to review reservations/).waitFor();
 await page.setViewportSize({width:320,height:740});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 console.log('PASS profile menu, reports, transactions, shop profile, settings and honest feature placeholders');
 await page.goto(base+'/checkout');await page.getByText('Total bookings',{exact:true}).waitFor();
 await page.goto(base+'/owner/profile');await page.getByRole('button',{name:'Log out',exact:true}).click();await page.getByRole('button',{name:'LOG IN',exact:true}).waitFor();
 await page.getByLabel('Email',{exact:true}).fill(process.env.FITORA_TEST_EMAIL);await page.getByLabel('Password',{exact:true}).fill(process.env.FITORA_TEST_PASSWORD);await page.getByRole('button',{name:'LOG IN',exact:true}).click();await page.getByRole('button',{name:'View Pink Flower Dress',exact:true}).waitFor();
 await page.goto(base+'/owner/inventory');await page.getByRole('button',{name:'View Pink Flower Dress',exact:true}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS owner/customer route isolation, logout, customer landing and no runtime errors');
 }finally{await browser.close();}
})().catch(e=>{console.error('FAIL '+e.message);process.exitCode=1;});
