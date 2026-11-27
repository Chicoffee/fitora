require('../scripts/register-typescript.cjs');
const test=require('node:test'),assert=require('node:assert/strict');
const {shopLocationUrl}=require('../src/lib/shop-location.ts');
test('map and directions use the same complete address and fixed trusted Maps origin',()=>{
 const address='  123 Quirino Highway,\nSan Jose del Monte, Bulacan  ';
 for(const action of ['map','directions']){
 const u=new URL(shopLocationUrl(address,action));
 assert.equal(u.origin,'https://www.google.com');assert.equal(u.searchParams.get('api'),'1');
 assert.equal(u.searchParams.get(action==='map'?'query':'destination'),'123 Quirino Highway, San Jose del Monte, Bulacan');
 assert.equal(u.searchParams.has('origin'),false);
 }
});
test('empty addresses do not open an unrelated map',()=>{for(const a of ['',null,undefined,'   '])assert.equal(shopLocationUrl(a,'map'),null)});
test('special characters stay inside the address parameter',()=>{
 const a='Unit #4, A & B Street, Peñafrancia?origin=elsewhere';const u=new URL(shopLocationUrl(a,'directions'));assert.equal(u.searchParams.get('destination'),a);assert.equal(u.searchParams.has('origin'),false);
});
