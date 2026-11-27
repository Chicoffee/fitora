const {chromium}=require('../.tools/node_modules/@playwright/test');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 try {
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 let signup, login, reset, signupCount=0;
 await page.route('https://*.supabase.co/**',async route=>{
  const req=route.request(),url=new URL(req.url());let body={},status=200;
  if(url.pathname==='/auth/v1/signup'){signup=req.postDataJSON();signupCount++;body={user:{id:'00000000-0000-4000-8000-000000000001',email:'qa@example.com'},session:null};}
  else if(url.pathname==='/auth/v1/token'){login=req.postDataJSON();status=400;body={msg:'Invalid login credentials',code:'invalid_credentials'};}
  else if(url.pathname==='/auth/v1/recover')reset=req.postDataJSON();
  else {status=400;body={message:'Unexpected test request'};}
  await route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
 });
 await page.goto('http://127.0.0.1:8184');
 await page.getByRole('button',{name:'LOG IN',exact:true}).waitFor();
 await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))));
 await page.screenshot({path:'.tools/auth-login.png'});
 await page.getByLabel('Password',{exact:true}).fill('test-password');
 await page.getByRole('button',{name:'Show password',exact:true}).click();
 assert.equal(await page.getByLabel('Password',{exact:true}).evaluate(el=>el.type),'text');
 await page.getByRole('button',{name:'Hide password',exact:true}).click();
 assert.equal(await page.getByLabel('Password',{exact:true}).evaluate(el=>el.type),'password');
 await page.getByRole('button',{name:'New to Fitora? Create an account',exact:true}).click();
 await page.getByLabel('First name',{exact:true}).waitFor();
 await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))));
 await page.screenshot({path:'.tools/auth-register.png'});
 assert.equal(await page.locator('input').count(),5);
 await page.getByLabel('First name',{exact:true}).fill('Test');
 await page.getByLabel('Last name',{exact:true}).fill('Customer');
 await page.getByLabel('Email',{exact:true}).fill('qa@example.com');
 await page.getByLabel('Password',{exact:true}).fill('test-password');
 await page.getByLabel('Confirm password',{exact:true}).fill('different-password');
 await page.getByRole('button',{name:'CREATE ACCOUNT',exact:true}).click();
 await page.getByText('Passwords do not match.',{exact:true}).waitFor();
 assert.equal(signupCount,0);
 await page.getByLabel('Confirm password',{exact:true}).fill('test-password');
 await page.getByRole('button',{name:'CREATE ACCOUNT',exact:true}).click();
 await page.getByText('Check your email to confirm your account, then return here to log in.',{exact:true}).waitFor();
 assert.deepEqual(signup.data,{first_name:'Test',last_name:'Customer'});
 await page.getByLabel('Password',{exact:true}).fill('test-password');
 await page.getByRole('button',{name:'LOG IN',exact:true}).click();
 await page.getByText('Invalid login credentials',{exact:true}).waitFor();
 assert.equal(login.email,'qa@example.com');
 await page.getByRole('button',{name:'Forgot password?',exact:true}).click();
 await page.getByText('If this email has an account, a password reset link will arrive shortly.',{exact:true}).waitFor();
 assert.equal(reset.email,'qa@example.com');
 await page.getByRole('button',{name:'Continue with Google',exact:true}).click();
 await page.getByText('Google sign-in is not available yet. Please use email and password.',{exact:true}).waitFor();
 await page.setViewportSize({width:320,height:640});
 await page.getByRole('button',{name:'New to Fitora? Create an account',exact:true}).click();
 await page.getByRole('button',{name:'CREATE ACCOUNT',exact:true}).scrollIntoViewIfNeeded();
 assert(await page.getByRole('button',{name:'CREATE ACCOUNT',exact:true}).isVisible());
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=320));
 await page.getByRole('button',{name:'Back to login',exact:true}).click();
 await page.getByRole('button',{name:'LOG IN',exact:true}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS mobile layouts, five-field signup, password toggles, mismatch blocked, signup metadata and confirmation, login errors, reset, Google notice, back navigation, narrow-screen scrolling; no runtime errors. Auth responses mocked; no users created.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});

