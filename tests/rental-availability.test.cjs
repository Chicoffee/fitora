require('../scripts/register-typescript.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { rentalRangeAvailable } = require('../src/lib/rental-availability.ts');
const { addCalendarDays } = require('../src/lib/calendar.ts');
const days = Array.from({ length: 15 }, (_, i) => ({
  calendar_date: addCalendarDays('2026-11-01', i),
  available_quantity: i >= 9 && i < 13 ? 0 : 2,
}));

test('calendar disallows rental, return and cleaning dates until stock is released', () => {
  assert.equal(rentalRangeAvailable('2026-11-12', '2026-11-13', 1, days), false);
  assert.equal(rentalRangeAvailable('2026-11-13', '2026-11-14', 1, days), false);
  const extended = [...days, { calendar_date: '2026-11-16', available_quantity: 2 }];
  assert.equal(rentalRangeAvailable('2026-11-14', '2026-11-15', 2, extended), true);
});
test('a candidate cleaning tail cannot reach a later booking', () => {
  assert.equal(rentalRangeAvailable('2026-11-06', '2026-11-08', 2, days), true);
  assert.equal(rentalRangeAvailable('2026-11-07', '2026-11-09', 1, days), false);
});
test('missing dates, insufficient quantity and reversed ranges fail closed', () => {
  assert.equal(rentalRangeAvailable('2026-11-14', '2026-11-15', 1, days), false);
  assert.equal(rentalRangeAvailable('2026-11-02', '2026-11-03', 3, days), false);
  assert.equal(rentalRangeAvailable('2026-11-03', '2026-11-02', 1, days), false);
  assert.equal(rentalRangeAvailable('2026-11-02', '2026-11-03', 1, []), false);
});
