require('../scripts/register-typescript.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {buildGuide,guideDraft,emptyGuide,convertGuide,parseSizeGuide}=require('../src/lib/size-guide.ts');
test('guide uses unique current sizes and omits blank fields',()=>{
 const draft={...emptyGuide(),rows:[{size:'S',measurements:{waist:'70.5',hips:''}},{size:'XL',measurements:{waist:'90'}}]};
 assert.deepEqual(buildGuide(draft,['S','S']).rows,[{size:'S',measurements:{waist:70.5}}]);
});
test('invalid measurements cannot be saved',()=>{
 for(const value of ['0','-1','1001','abc','1.234','1e2','.']) assert.throws(()=>buildGuide({...emptyGuide(),rows:[{size:'S',measurements:{waist:value}}]},['S']));
});
test('units convert values rather than relabel them; drafts round-trip',()=>{
 const guide={...emptyGuide(),rows:[{size:'S',measurements:{waist:76.2}}]};
 const inches=convertGuide(guide,'in');
 assert.equal(inches.rows[0].measurements.waist,30);
 assert.equal(convertGuide(inches,'cm').rows[0].measurements.waist,76.2);
 assert.deepEqual(buildGuide(guideDraft(guide),['S']),guide);
 assert.deepEqual(parseSizeGuide(null),emptyGuide());
});
