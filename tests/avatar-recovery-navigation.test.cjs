const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const tick=()=>new Promise(r=>setImmediate(r));
function setup(role){
 const refs=[],effects=[];let cursor=0, pending=[], listener, calls=0;
 const routes=[]; let response=null, ready=false;
 let profile={id:'user-a',role,profile_image_path:null};
 const save=async()=>{};
 const exports={};
 const js=ts.transpileModule(fs.readFileSync('src/components/avatar-picker-recovery.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(js,{exports,require(name){
 if(name==='react')return {
 useRef(value){const n=cursor++;return refs[n]??(refs[n]={current:value})},
 useEffect(fn,deps){const n=cursor++;if(!effects[n]||deps.some((d,i)=>d!==effects[n].deps[i]))pending.push(()=>{effects[n]?.cleanup?.();effects[n]={deps,cleanup:fn()}})}
 };
 if(name==='react-native')return {Platform:{OS:'android'},AppState:{addEventListener(_,fn){listener=fn;return {remove(){listener=undefined}}}}};
 if(name==='expo-router')return {useRootNavigationState:()=>ready?{key:'root'}:undefined,router:{replace:r=>routes.push(r)}};
 if(name==='../state/auth')return {useAuth:()=>({profile,updateAvatar:save})};
 if(name==='../lib/avatar-picker-recovery')return {acknowledgeAvatarRecovery(){},async recoverAvatarPicker(){calls++;return typeof response==='function'?response():response}};
 throw Error(name);
 }});
 const render=()=>{cursor=0;exports.AvatarPickerRecovery();const queue=pending;pending=[];queue.forEach(f=>f())};
 return {render,routes,ready(){ready=true},answer(v){response=v},photo(){profile={...profile,profile_image_path:'user-a/new.png'};render()},resume(){listener?.('active')},calls:()=>calls};
}
for(const role of ['customer','shop_owner'])test(role+' Android recovery waits for navigation, survives profile refresh and retries on resume',async()=>{
 const f=setup(role);f.render();await tick();assert.equal(f.calls(),0);
 f.ready();f.render();await tick();assert.equal(f.calls(),1);assert.equal(f.routes.length,0);
 let finish;f.answer(()=>new Promise(r=>{finish=r}));f.resume();await tick();
 f.photo();finish('Profile photo saved.');await tick();
 assert.equal(f.routes.length,1);assert.equal(f.routes[0].pathname,'/edit-profile');
 assert.equal(f.routes[0].params.photoMessage,'Profile photo saved.');
});
