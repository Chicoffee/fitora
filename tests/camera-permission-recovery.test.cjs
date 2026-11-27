const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const tick = () => new Promise(resolve => setImmediate(resolve));
function setup() {
  const cells = []; let cursor = 0, focus, cleanup, pendingFocus, listener, tree;
  let actual = {granted:false,canAskAgain:false}, cached = actual, prompts = 0;
  const appState = {currentState:'active',addEventListener(_,fn){listener=fn;return {remove(){listener=null;}};}};
  const get = async () => (cached = {...actual});
  const request = async () => {prompts++;return get();};
  const jsx = (type,props) => ({type,props});
  const exports = {};
  const js=ts.transpileModule(fs.readFileSync('src/app/owner/scan/[id].tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  vm.runInNewContext(js,{exports,require(name){
    if(name==='react')return {
      useState(initial){const i=cursor++;if(!(i in cells))cells[i]=typeof initial==='function'?initial():initial;return [cells[i],v=>{cells[i]=typeof v==='function'?v(cells[i]):v;}];},
      useRef(value){const i=cursor++;return cells[i]??(cells[i]={current:value});},
      useCallback(fn,deps){const i=cursor++;if(!cells[i]||deps.some((d,j)=>d!==cells[i].deps[j]))cells[i]={fn,deps};return cells[i].fn;},
    };
    if(name==='react/jsx-runtime')return {jsx,jsxs:jsx,Fragment:'Fragment'};
    if(name==='react-native')return {AppState:appState,Linking:{openSettings:async()=>{}},Text:'Text',View:'View'};
    if(name==='expo-camera')return {CameraView:'CameraView',useCameraPermissions:()=>[cached,request,get]};
    if(name==='expo-router')return {router:{replace(){}},useLocalSearchParams:()=>({id:'rental'}),useFocusEffect(fn){if(fn!==focus){focus=fn;pendingFocus=fn;}}};
    if(name.endsWith('/typography'))return {Text:'Text'};
    if(name.endsWith('owner-ui'))return {OwnerPage:'OwnerPage'};
    if(name.endsWith('/ui'))return Object.fromEntries(['Button','Field','Heading','Note','Row'].map(n=>[n,n]));
    if(name.endsWith('data-state'))return {DataState:'DataState'};
    if(name.endsWith('use-resource'))return {useResource:()=>({data:{rental_status:'ready_for_pickup',reservation_reference:'TEST'},retry(){}})};
    if(name.endsWith('state/owner'))return {useOwner:()=>({shop:{shop_id:'shop'}})};
    if(name.endsWith('repositories'))return {};
    throw Error(name);
  }});
  function render(){cursor=0;tree=exports.default();if(pendingFocus){cleanup?.();cleanup=pendingFocus();pendingFocus=null;}return tree;}
  function nodes(type,node=tree){if(!node||typeof node!=='object')return [];if(Array.isArray(node))return node.flatMap(n=>nodes(type,n));return [...(node.type===type?[node]:[]),...nodes(type,node.props?.children ?? null)];}
  return {render,nodes,grant(){actual={granted:true,canAskAgain:true};},deny(){actual={granted:false,canAskAgain:false};},
    async settle(){await tick();render();},
    async press(title){const button=nodes('Button').find(n=>n.props.title===title);assert(button,`Missing ${title}`);button.props.onPress();await tick();render();},
    state(state){appState.currentState=state;listener?.(state);render();},blur(){cleanup();render();},prompts:()=>prompts};
}
test('denied camera recovers after enabling permission in Settings; remounts on resume',async()=>{
  const f=setup();f.render();await f.settle();
  await f.press('Open camera');assert.equal(f.nodes('CameraView').length,0);assert.equal(f.prompts(),0);
  await f.press('Open permission settings');f.state('background');f.grant();f.state('active');await f.settle();
  assert.equal(f.nodes('CameraView').length,1);
  f.state('background');assert.equal(f.nodes('CameraView').length,0);
  f.state('active');await f.settle();assert.equal(f.nodes('CameraView').length,1);
  await f.press('Stop camera');f.state('background');f.state('active');await f.settle();assert.equal(f.nodes('CameraView').length,0);
});
test('revoking permission removes preview; leaving scanner prevents automatic reopening',async()=>{
  const f=setup();f.grant();f.render();await f.settle();await f.press('Open camera');assert.equal(f.nodes('CameraView').length,1);
  f.state('background');f.deny();f.state('active');await f.settle();assert.equal(f.nodes('CameraView').length,0);
  f.blur();f.grant();f.state('active');await f.settle();assert.equal(f.nodes('CameraView').length,0);
});
