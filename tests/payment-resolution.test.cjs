require('../scripts/register-typescript.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { paymentResolutionAction } = require('../src/lib/payment-resolution.ts');
const { createLifecycleRepository } = require('../src/repositories/lifecycle.ts');
const { statusLabel } = require('../src/repositories/shared.ts');
const booking = (status, paymentStatus) => ({
  rental_status: status, payment_status: paymentStatus, picked_up_at: null, return_record: null,
  payment: { payment_status: paymentStatus, is_simulated: true, paid_at: paymentStatus === 'paid' ? '2026-11-03T01:00:00Z' : null },
});
test('unpaid pre-pickup and closed bookings offer no payment due, never a refund', () => {
  for (const state of ['pending', 'confirmed', 'ready_for_pickup', 'cancelled', 'rejected', 'expired']) {
    assert.equal(paymentResolutionAction(booking(state, 'unpaid')), 'void');
    assert.equal(paymentResolutionAction(booking(state, 'failed')), 'void');
  }
  assert.equal(statusLabel('voided'), 'No payment due');
});
test('paid closed bookings offer refund, active paid bookings do not', () => {
  for (const state of ['cancelled', 'rejected', 'expired'])
    assert.equal(paymentResolutionAction(booking(state, 'paid')), 'refund');
  for (const state of ['pending', 'confirmed', 'ready_for_pickup'])
    assert.equal(paymentResolutionAction(booking(state, 'paid')), null);
});
test('picked-up, returned, completed and resolved bookings hide the action', () => {
  for (const state of ['rented', 'picked_up', 'returned', 'completed'])
    assert.equal(paymentResolutionAction(booking(state, 'unpaid')), null);
  for (const status of ['voided', 'refunded', 'partially_refunded', 'pending'])
    assert.equal(paymentResolutionAction(booking('cancelled', status)), null);
  assert.equal(paymentResolutionAction({ ...booking('cancelled', 'paid'), picked_up_at: '2026-11-03' }), null);
  assert.equal(paymentResolutionAction({ ...booking('cancelled', 'unpaid'), return_record: {} }), null);
});
test('missing and inconsistent payments cannot be labelled as refunds', () => {
  assert.equal(paymentResolutionAction({ ...booking('cancelled', 'paid'), payment: null }), null);
  assert.equal(paymentResolutionAction({ ...booking('cancelled', 'unpaid'), payment: null }), 'void');
  const bad = booking('cancelled', 'unpaid'); bad.payment = booking('cancelled', 'paid').payment;
  assert.equal(paymentResolutionAction(bad), null);
});
test('repository sends only booking and action; server errors reach the popup', async () => {
  const calls = [];
  const repo = createLifecycleRepository({ rpc: async (name, args) => {
    calls.push({ name, args }); return { error: calls.length === 1 ? null : { message: 'Item already picked up' } };
  } });
  await repo.resolvePayment('rental-id', 'void');
  assert.deepEqual(calls[0], { name: 'owner_resolve_payment', args: { p_rental_id: 'rental-id', p_action: 'void' } });
  await assert.rejects(repo.resolvePayment('rental-id', 'refund'), /already picked up/);
});
