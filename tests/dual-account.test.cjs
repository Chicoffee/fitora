require('../scripts/register-typescript.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {canUseCustomerFeatures}=require('../src/lib/account-access.ts');
const {reminderPlan}=require('../src/lib/reminder-plan.ts');
test('approved owners retain customer access without granting access to unrelated roles',()=>{
 assert.equal(canUseCustomerFeatures('customer'),true);
 assert.equal(canUseCustomerFeatures('shop_owner'),true);
 for(const role of ['admin',undefined,'anonymous'])assert.equal(canUseCustomerFeatures(role),false);
});
test('one reminder plan includes personal and shop rentals with the right labels',()=>{
 const reminders=reminderPlan([{rental_id:'personal',return_date:'2030-10-20',owner:false},{rental_id:'shop',return_date:'2030-10-20',owner:true}],false,Date.parse('2030-10-18T00:00:00+08:00'));
 assert.equal(reminders.length,6);
 assert.equal(reminders.find(r=>r.id==='personal:upcoming').title,'Return reminder');
 assert.equal(reminders.find(r=>r.id==='shop:upcoming').title,'Upcoming rental return');
 assert.equal(new Set(reminders.map(r=>r.id)).size,6);
});
