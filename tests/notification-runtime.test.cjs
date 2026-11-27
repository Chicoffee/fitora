const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

function fixture({ missing, os = "android", failImport = false } = {}) {
  let imports = 0,
    handlers = 0;
  const checked = [];
  const sdk = { setNotificationHandler: () => handlers++ };
  const compile = (file, requireMock) => {
    const source = fs.readFileSync("src/lib/" + file, "utf8");
    const js = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText;
    const exports = {};
    vm.runInNewContext(js, { exports, require: requireMock });
    return exports;
  };
  const runtime = compile("notification-runtime.native.ts", (name) => {
    if (name === "expo")
      return {
        requireOptionalNativeModule: (n) => {
          checked.push(n);
          return n === missing ? null : {};
        },
      };
    if (name === "react-native") return { Platform: { OS: os } };
    if (name === "expo-notifications") {
      imports++;
      if (failImport) throw new Error("Native mismatch");
      return sdk;
    }
    throw new Error("Unexpected dependency " + name);
  });
  const adapter = () =>
    compile("local-notifications.native.ts", (name) => {
      if (name === "./notification-runtime.native") return runtime;
      if (name === "@react-native-async-storage/async-storage")
        return { getItem: async () => "enabled", removeItem: async () => {} };
      if (name === "react-native") return { Platform: { OS: os } };
      if (name === "./reminder-plan") return { reminderPlan: () => [] };
      throw new Error("Unexpected eager import " + name);
    });
  return {
    runtime,
    adapter,
    checked,
    sdk,
    imports: () => imports,
    handlers: () => handlers,
  };
}

test("missing Android topic module never evaluates notification barrel and cannot block startup", async () => {
  const f = fixture({ missing: "ExpoTopicSubscriptionModule" });
  const a = f.adapter();
  a.setNotificationUser("customer");
  assert.equal(await a.localAlertsEnabled("customer"), false);
  await a.syncLocalReminders("customer", false, []);
  await a.showLocalUpdate("customer", "event", "rental", "Update");
  a.observeNotificationTaps("customer", () =>
    assert.fail("No native listener"),
  )();
  await assert.rejects(
    a.enableLocalAlerts("customer"),
    /in-app inbox still works/,
  );
  await a.disableLocalAlerts("customer");
  a.setNotificationUser(null);
  assert.equal(f.imports(), 0);
});
test("compatible runtime loads lazily once and registers its foreground handler", () => {
  const f = fixture();
  assert.equal(f.imports(), 0);
  assert.equal(f.runtime.notificationRuntime(), f.sdk);
  assert.equal(f.runtime.notificationRuntime(), f.sdk);
  assert.equal(f.imports(), 1);
  assert.equal(f.handlers(), 1);
});
test("iOS does not require the Android-only topic module", () => {
  const f = fixture({ os: "ios", missing: "ExpoTopicSubscriptionModule" });
  assert.equal(f.runtime.notificationRuntime(), f.sdk);
  assert.ok(!f.checked.includes("ExpoTopicSubscriptionModule"));
});
test("other native import failures remain isolated and are not repeatedly retried", () => {
  const f = fixture({ failImport: true });
  assert.equal(f.runtime.notificationRuntime(), null);
  assert.equal(f.runtime.notificationRuntime(), null);
  assert.equal(f.imports(), 1);
});
