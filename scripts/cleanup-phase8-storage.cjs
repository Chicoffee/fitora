// Removes only the unreferenced QA objects recorded by test-phase8-live.cjs.
// Database cleanup must then be performed by exact fixture IDs in a trusted SQL session.
const fs = require("node:fs");
const assert = require("node:assert/strict");
const { createClient } = require("@supabase/supabase-js");
process.loadEnvFile(".env.local");
process.loadEnvFile(".env.auth-test.local");
assert.equal(
  process.env.EXPO_PUBLIC_SUPABASE_URL,
  "https://pkxuxdkgrdnddfcmmiyw.supabase.co",
);
const f = JSON.parse(fs.readFileSync(".tools/phase8-fixtures.json", "utf8"));
(async () => {
  for (const [prefix, bucket, folder] of [
    ["FITORA_TEST", "avatars", f.customerId],
    ["FITORA_OWNER_TEST", "shop-images", f.shopId],
  ]) {
    const client = createClient(
      process.env.EXPO_PUBLIC_SUPABASE_URL,
      process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    try {
      const login = await client.auth.signInWithPassword({
        email: process.env[prefix + "_EMAIL"],
        password: process.env[prefix + "_PASSWORD"],
      });
      assert.ok(!login.error, login.error?.message);
      for (const object of f.storage.filter((x) => x.bucket === bucket)) {
        assert.ok(
          object.path.startsWith(folder + "/") &&
            object.path.split("/").length === 2 &&
            !object.path.includes(".."),
        );
        const { error } = await client.storage
          .from(bucket)
          .remove([object.path]);
        assert.ok(!error, error?.message);
      }
    } finally {
      await client.auth.signOut({ scope: "local" });
    }
  }
  console.log(
    "PASS removed manifest-scoped QA storage objects through Storage API",
  );
})().catch((e) => {
  console.error("FAIL " + e.message);
  process.exitCode = 1;
});
