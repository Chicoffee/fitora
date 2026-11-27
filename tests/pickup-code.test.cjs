require("../scripts/register-typescript.cjs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  pickupDisplayCode,
  normalizePickupInput,
} = require("../src/lib/pickup-code.ts");
test("manual digits match database fixture and preserve leading zeroes", () => {
  assert.equal(pickupDisplayCode("a".repeat(64)), "7330 0775 1850");
  assert.equal(pickupDisplayCode("0".repeat(63) + "1"), "0000 0000 0000");
  assert.equal(normalizePickupInput("7330 0775 1850"), "733007751850");
  assert.equal(normalizePickupInput("7330-0775-1850"), "733007751850");
});
test("QR scanning stays compatible; malformed manual codes are rejected", () => {
  const token = "a".repeat(64);
  assert.equal(normalizePickupInput("fitora:pickup:" + token), token);
  for (const input of [
    "123",
    "FT-00000001",
    "733x 0775 1850",
    "1234567890123",
  ]) {
    assert.throws(() => normalizePickupInput(input));
  }
});
