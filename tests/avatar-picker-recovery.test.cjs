const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
function setup({
  userId = "a",
  startedAt = Date.now(),
  result = { canceled: false, assets: [{ uri: "file:///picked.jpg" }] },
  failure,
} = {}) {
  let stored = JSON.stringify({ userId, startedAt }),
    reads = 0,
    saves = 0;
  const source = fs.readFileSync("src/lib/avatar-picker-recovery.ts", "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const exports = {};
  vm.runInNewContext(js, {
    exports,
    Error,
    require: (name) => {
      if (name === "@react-native-async-storage/async-storage")
        return {
          getItem: async () => stored,
          setItem: async (_, value) => {
            stored = value;
          },
          removeItem: async () => {
            stored = null;
          },
        };
      if (name === "expo-image-picker")
        return {
          getPendingResultAsync: async () => {
            reads++;
            return result;
          },
        };
      if (name === "./save-account-photo")
        return {
          saveAccountPhoto: async (asset, bucket, id, previous, save) => {
            assert.equal(bucket, "avatars");
            assert.equal(id, "a");
            assert.equal(asset.uri, "file:///picked.jpg");
            saves++;
            if (failure) throw new Error(failure);
            await save("a/new.jpg");
          },
        };
      throw new Error(name);
    },
  });
  return {
    api: exports,
    reads: () => reads,
    saves: () => saves,
    stored: () => stored,
  };
}
test("Android activity restart recovers selection and performs one upload across effect remounts", async () => {
  const f = setup();
  let path;
  const save = async (p) => {
    path = p;
  };
  const [a, b] = await Promise.all([
    f.api.recoverAvatarPicker("a", null, save),
    f.api.recoverAvatarPicker("a", null, save),
  ]);
  assert.equal(a, "Profile photo saved.");
  assert.equal(b, a);
  assert.equal(path, "a/new.jpg");
  assert.equal(f.saves(), 1);
  assert.equal(f.reads(), 1);
  assert.equal(f.stored(), null);
  f.api.acknowledgeAvatarRecovery("a");
  assert.equal(await f.api.recoverAvatarPicker("a", null, save), null);
});
test("another account cannot inherit a pending photo", async () => {
  const f = setup({ userId: "other" });
  assert.equal(
    await f.api.recoverAvatarPicker("a", null, async () => assert.fail()),
    null,
  );
  assert.equal(f.reads(), 0);
  assert.equal(f.saves(), 0);
  assert.equal(f.stored(), null);
});
test("expired intent is cleared without uploading an old selection", async () => {
  const f = setup({ startedAt: Date.now() - 31 * 60 * 1000 });
  assert.equal(
    await f.api.recoverAvatarPicker("a", null, async () => assert.fail()),
    null,
  );
  assert.equal(f.reads(), 0);
  assert.equal(f.stored(), null);
});
test("missing pending result gives a retry notice instead of silently losing the upload", async () => {
  const f = setup({ result: null });
  assert.match(
    await f.api.recoverAvatarPicker("a", null, async () => {}),
    /interrupted/,
  );
  assert.equal(f.saves(), 0);
});
test("cancelled selection preserves the existing photo", async () => {
  const f = setup({ result: { canceled: true, assets: null } });
  assert.match(
    await f.api.recoverAvatarPicker("a", "a/old.jpg", async () =>
      assert.fail(),
    ),
    /cancelled/,
  );
  assert.equal(f.saves(), 0);
});
test("upload errors are returned for display and pending intent is cleared", async () => {
  const f = setup({ failure: "Upload failed" });
  assert.equal(
    await f.api.recoverAvatarPicker("a", null, async () => {}),
    "Upload failed",
  );
  assert.equal(f.stored(), null);
});

test("foreground recovery does not steal the result from a live picker", async () => {
  const f = setup();
  await f.api.beginAvatarPicker("a");
  assert.equal(await f.api.recoverAvatarPicker("a", null, async () => assert.fail()), null);
  assert.equal(f.reads(), 0);
  assert.equal(f.saves(), 0);
  assert.ok(f.stored());
  await f.api.finishAvatarPicker();
  assert.equal(f.stored(), null);
});
