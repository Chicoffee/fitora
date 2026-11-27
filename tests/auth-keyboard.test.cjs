const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');
test('focused fields are revealed after keyboard and viewport changes; visible fields stay put',()=>{
 const listeners={}, scrolls=[]; let cleanup, frame;
 const exports={};
 const js=ts.transpileModule(fs.readFileSync('src/hooks/use-auth-keyboard.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(js,{exports,requestAnimationFrame(fn){frame=fn;return 1;},cancelAnimationFrame(){frame=null;},require(name){
  if(name==='react')return {useRef:current=>({current}),useCallback:fn=>fn,useEffect:fn=>{cleanup=fn();}};
  if(name==='react-native')return {Keyboard:{addListener(name,fn){listeners[name]=fn;return {remove(){delete listeners[name];}};}}};
  throw Error(name);
 }});
 const hook=exports.useAuthKeyboard();
 let viewportHeight=760,y=500;
 hook.viewport.current={measureInWindow:fn=>fn(0,30,390,viewportHeight)};
 hook.scroll.current={scrollTo:options=>scrolls.push(options.y)};
 const field={measureInWindow:fn=>fn(0,y,340,80)};
 const flush=()=>{const fn=frame;frame=null;fn?.();};
 hook.focus(field);flush();assert.equal(scrolls.length,0);
 listeners.keyboardDidShow({endCoordinates:{screenY:500}});flush();assert.equal(scrolls.at(-1),100);
 hook.onScroll({nativeEvent:{contentOffset:{y:100}}});y=400;viewportHeight=450;hook.reveal();flush();assert.equal(scrolls.at(-1),120);
 y=100;hook.focus(field);flush();assert.equal(scrolls.length,2);
 y=20;hook.focus(field);flush();assert.equal(scrolls.at(-1),78);
 listeners.keyboardDidHide();hook.reveal();flush();assert.equal(scrolls.length,3);
 cleanup();assert.equal(Object.keys(listeners).length,0);
});
