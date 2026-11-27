const { chromium } = require("../.tools/node_modules/@playwright/test");
const assert = require("node:assert/strict");

(async () => {
  const browser = await chromium.launch({
    executablePath:
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    headless: true,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    page.setDefaultTimeout(15000);
    await page.routeWebSocket(/realtime/, (socket) => socket.close());
    const errors = [];
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.stack);
    });
    page.on("console", (m) => {
      if (m.type() === "error") {
        errors.push(m.text());
        console.log(m.text());
      }
    });
    const uid = "00000000-0000-4000-8000-000000000001",
      sid = "00000000-0000-4000-8000-000000000002",
      iid = "00000000-0000-4000-8000-000000000003",
      cid = "00000000-0000-4000-8000-000000000004";
    const user = {
      id: uid,
      email: "guide@example.com",
      aud: "authenticated",
      role: "authenticated",
      app_metadata: { provider: "email" },
      user_metadata: {},
      created_at: new Date().toISOString(),
    };
    const profile = {
      id: uid,
      first_name: "Guide",
      last_name: "Owner",
      username: "guide_owner",
      role: "shop_owner",
      account_status: "active",
      profile_image_path: null,
    };
    const shop = {
      shop_id: sid,
      owner_id: uid,
      shop_name: "Guide shop",
      description: "",
      address: "Manila",
      opening_time: "09:00:00",
      closing_time: "18:00:00",
      shop_status: "active",
      logo_path: null,
      cover_image_path: null,
    };
    const variants = [
      {
        variant_id: "00000000-0000-4000-8000-000000000005",
        item_id: iid,
        size: "S",
        color: "Pink",
        quantity: 2,
        status: "available",
      },
    ];
    const item = {
      item_id: iid,
      shop_id: sid,
      category_id: cid,
      item_name: "Guide dress",
      description: "A dress",
      rental_price: 450,
      security_deposit: 500,
      condition: "good",
      status: "available",
      size_guide: null,
      variants,
      images: [],
      category: { category_name: "Dresses" },
      shop,
    };
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const jwt = [
      { alg: "HS256", typ: "JWT" },
      { sub: uid, aud: "authenticated", role: "authenticated", exp },
      "test",
    ]
      .map((v) =>
        Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString(
          "base64url",
        ),
      )
      .join(".");
    const session = {
      access_token: jwt,
      token_type: "bearer",
      expires_in: 3600,
      expires_at: exp,
      refresh_token: "test",
      user,
    };
    let logouts = 0;
    await page.route("https://*.supabase.co/**", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      let data = [];
      if (url.pathname === "/auth/v1/logout") {
        logouts++;
        await route.fulfill({ status: 204 });
        return;
      }
      if (url.pathname === "/auth/v1/token") data = session;
      else if (url.pathname === "/auth/v1/user") data = user;
      else if (url.pathname === "/rest/v1/profiles")
        data = req.headers().accept?.includes("vnd.pgrst.object")
          ? profile
          : [profile];
      else if (url.pathname === "/rest/v1/shops")
        data = req.headers().accept?.includes("vnd.pgrst.object")
          ? shop
          : [shop];
      else if (url.pathname === "/rest/v1/items") data = [item];
      else if (url.pathname === "/rest/v1/categories")
        data = [{ category_id: cid, category_name: "Dresses" }];
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(data),
      });
    });
    const base = "http://127.0.0.1:8184";
    for (const mode of ["customer", "dual-customer", "shop"]) {
      profile.role = mode === "customer" ? "customer" : "shop_owner";
      // The root URL must still land on login for signed-out users.
      await page.goto(base);
      await page.getByLabel("Email", { exact: true }).fill(user.email);
      await page.getByLabel("Password", { exact: true }).fill("test-password");
      await page.getByRole("button", { name: "LOG IN", exact: true }).click();
      await page
        .getByText("Find your next favorite", { exact: true })
        .waitFor();
      // Reloading a protected route also exercises session restoration.
      await page.goto(base + "/profile");
      if (mode === "shop") {
        await page
          .getByRole("button", { name: "Switch profile", exact: true })
          .click();
        await page
          .getByRole("button", { name: "Switch to shop profile", exact: true })
          .click();
        await page.waitForURL("**/owner/profile");
      }
      await page.getByRole("button", { name: "Log out", exact: true }).click();
      await page.getByRole("button", { name: "LOG IN", exact: true }).waitFor();
      assert.equal(new URL(page.url()).pathname, "/login");
      const storedSession = await page.evaluate(() =>
        Object.keys(localStorage).some(
          (key) => /^sb-.*-auth-token$/.test(key) && localStorage.getItem(key),
        ),
      );
      assert.equal(storedSession, false, "Logout clears the persisted session");
      await page.goBack();
      await page.getByRole("button", { name: "LOG IN", exact: true }).waitFor();
      await page.goto(base + (mode === "shop" ? "/owner/profile" : "/profile"));
      await page.getByRole("button", { name: "LOG IN", exact: true }).waitFor();
      assert.deepEqual(errors, []);
      console.log(
        "PASS: " +
          mode +
          " logout, session cleanup, and signed-out route protection",
      );
    }
    assert.equal(logouts, 3);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
