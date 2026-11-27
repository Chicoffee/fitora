import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
if (existsSync(".env.auth-test.local"))
  process.loadEnvFile(".env.auth-test.local");
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const email = process.env.FITORA_TEST_EMAIL;
const password = process.env.FITORA_TEST_PASSWORD;
if (!url || !key?.startsWith("sb_publishable_") || !email || !password)
  throw new Error(
    "Add public configuration and test credentials to the ignored local env files.",
  );
const memory = new Map();
const storage = {
  getItem: (k) => memory.get(k) ?? null,
  setItem: (k, v) => {
    memory.set(k, v);
  },
  removeItem: (k) => {
    memory.delete(k);
  },
};
const options = {
  auth: {
    storage,
    persistSession: true,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
};
const client = createClient(url, key, options);
const anon = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});
let passed = 0;
const test = async (name, fn) => {
  await fn();
  passed++;
  console.log("PASS " + name);
};
let userId, original;
try {
  await test("live customer login", async () => {
    const r = await client.auth.signInWithPassword({ email, password });
    assert.equal(r.error, null, r.error?.message);
    userId = r.data.user.id;
  });
  await test("read own profile only", async () => {
    const r = await client.from("profiles").select("*");
    assert.equal(r.error, null);
    assert.equal(r.data.length, 1);
    assert.equal(r.data[0].id, userId);
    assert.equal(r.data[0].role, "customer");
    original = r.data[0];
  });
  await test("restore persisted session with a new client", async () => {
    const restored = createClient(url, key, options);
    const r = await restored.auth.getSession();
    assert.equal(r.error, null);
    assert.equal(r.data.session?.user.id, userId);
    const verified = await restored.auth.getUser();
    assert.equal(verified.error, null);
    assert.equal(verified.data.user.id, userId);
  });
  await test("edit allowed profile field through Data API", async () => {
    const r = await client
      .from("profiles")
      .update({ first_name: original.first_name })
      .eq("id", userId)
      .select();
    assert.equal(r.error, null, r.error?.message);
    assert.equal(r.data.length, 1);
  });
  await test("role escalation rejected through Data API", async () => {
    const r = await client
      .from("profiles")
      .update({ role: "admin" })
      .eq("id", userId);
    assert.equal(r.error?.code, "42501");
  });
  await test("customer cannot change item prices", async () => {
    const r = await client
      .from("items")
      .update({ rental_price: 1 })
      .eq("item_id", "30000000-0000-4000-8000-000000000001")
      .select();
    assert.equal(r.error, null);
    assert.equal(r.data.length, 0);
  });
  await test("cannot read another profile through Data API", async () => {
    const r = await client.from("profiles").select("*").neq("id", userId);
    assert.equal(r.error, null);
    assert.equal(r.data.length, 0);
  });
  await test("cannot mark rentals paid", async () => {
    const r = await client
      .from("rentals")
      .update({ payment_status: "paid" })
      .eq("customer_id", userId);
    assert.equal(r.error?.code, "42501");
  });
  await test("public catalog is available without a session", async () => {
    const r = await anon.from("items").select("item_id");
    assert.equal(r.error, null);
    assert.ok(r.data.length >= 2);
  });
  for (const table of ["profiles", "rentals", "rental_items"])
    await test("anonymous cannot access " + table, async () => {
      const r = await anon.from(table).select("*");
      assert.equal(r.error?.code, "42501");
    });
  await test("logout removes the stored session", async () => {
    const r = await client.auth.signOut({ scope: "local" });
    assert.equal(r.error, null);
    assert.ok(
      (await client.auth.getSession()).data.session === null,
      "Session should be cleared",
    );
    const restored = createClient(url, key, options);
    assert.ok(
      (await restored.auth.getSession()).data.session === null,
      "No session should restore after logout",
    );
  });
  console.log(
    passed +
      " live Auth/Data API tests passed. No credentials or tokens logged.",
  );
} catch (error) {
  console.error(
    "FAIL live Auth test: " +
      (error instanceof Error ? error.message.split("\n")[0] : "Unknown error"),
  );
  process.exitCode = 1;
} finally {
  await client.auth.signOut({ scope: "local" });
}
