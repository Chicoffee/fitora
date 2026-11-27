// Browser contract test only: no email is sent and no Auth user is created.
const { chromium, expect } = require("../.tools/node_modules/@playwright/test");
const assert = require("node:assert/strict");
const base = process.env.FITORA_UI_URL || "http://127.0.0.1:8184";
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
    await page.goto(base);
    await page.getByText("Create an account", { exact: true }).click();
    await page
      .getByRole("button", { name: "CREATE ACCOUNT", exact: true })
      .click();
    await expect(page.getByRole("alert")).toContainText("New accounts require");
    let payload, redirect;
    await page.route("**/auth/v1/signup**", async (route) => {
      payload = route.request().postDataJSON();
      redirect = new URL(route.request().url()).searchParams.get("redirect_to");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: "00000000-0000-4000-8000-000000000099",
          email: "contract@fitora.example",
          aud: "authenticated",
          role: "authenticated",
          user_metadata: payload.data,
          identities: [],
          created_at: new Date().toISOString(),
        }),
      });
    });
    for (const [label, value] of [
      ["First name", "Contract"],
      ["Last name", "Test"],
      ["Username", "contract_test"],
      ["Email", "contract@fitora.example"],
      ["Password", "OnlyAMockedPassword123!"],
    ])
      await page.getByLabel(label, { exact: true }).fill(value);
    await page
      .getByRole("button", { name: "CREATE ACCOUNT", exact: true })
      .click();
    await page
      .getByText(
        "Check your email to confirm your account, then return here to log in.",
        { exact: true },
      )
      .waitFor();
    assert.deepEqual(Object.keys(payload.data).sort(), [
      "first_name",
      "last_name",
      "username",
    ]);
    assert.equal(redirect, "fitora://auth-callback");
    await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
    console.log(
      "PASS registration validation, customer-only metadata, confirmation redirect/notice and password clearing (mocked Auth response; no email test)",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error("FAIL " + e.message);
  process.exitCode = 1;
});
