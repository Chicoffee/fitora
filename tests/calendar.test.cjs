require('../scripts/register-typescript.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { addCalendarDays, calendarMonth, shiftMonth } = require('../src/lib/calendar.ts');
test('date arithmetic crosses leap days, year boundaries and daylight-saving dates', () => {
  assert.equal(addCalendarDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addCalendarDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addCalendarDays('2026-03-08', 1), '2026-03-09');
  assert.equal(addCalendarDays('2026-10-16', 90), '2027-01-14');
});
test('calendar grid aligns weekdays and includes every valid day exactly once', () => {
  const feb = calendarMonth('2028-02');
  assert.equal(feb.length % 7, 0);
  assert.equal(feb[2], '2028-02-01');
  assert.equal(feb.filter(Boolean).length, 29);
  assert.equal(new Set(feb.filter(Boolean)).size, 29);
  assert.equal(calendarMonth('2026-02').filter(Boolean).length, 28);
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2027-01', -1), '2026-12');
});
