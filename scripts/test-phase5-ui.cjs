const { chromium, expect } = require("../.tools/node_modules/@playwright/test");
const assert = require("node:assert/strict");
process.loadEnvFile(".env.auth-test.local");
const base = process.env.FITORA_UI_URL || "http://127.0.0.1:8184";
const date = (n) =>
  new Date(Date.now() + 8 * 3600000 + n * 86400000).toISOString().slice(0, 10);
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
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base);
    await page
      .getByLabel("Email", { exact: true })
      .fill(process.env.FITORA_TEST_EMAIL);
    await page
      .getByLabel("Password", { exact: true })
      .fill(process.env.FITORA_TEST_PASSWORD);
    await page.getByRole("button", { name: "LOG IN", exact: true }).click();
    await page
      .getByRole("button", { name: "View Pink Flower Dress", exact: true })
      .click({ timeout: 25000 });
    await page
      .getByRole("button", { name: "Select QA-P5 Temporary test", exact: true })
      .click();
    await page.getByRole("button", { name: "Rent now", exact: true }).click();
    await page
      .getByLabel("Pick-up date (YYYY-MM-DD)", { exact: true })
      .fill(date(50));
    await page
      .getByLabel("Return date (YYYY-MM-DD)", { exact: true })
      .fill(date(50));
    await page
      .getByRole("button", { name: "Check availability", exact: true })
      .click();
    await expect(page.getByRole("alert")).toContainText("valid dates");
    await expect(
      page.getByRole("button", { name: "Confirm reservation", exact: true }),
    ).toBeDisabled();
    await page
      .getByLabel("Return date (YYYY-MM-DD)", { exact: true })
      .fill(date(52));
    await page
      .getByRole("button", { name: "Check availability", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Confirm reservation", exact: true }),
    ).toBeEnabled();
    await page.getByLabel("Quantity", { exact: true }).fill("2");
    await expect(
      page.getByRole("button", { name: "Confirm reservation", exact: true }),
    ).toBeDisabled();
    await page
      .getByRole("button", { name: "Check availability", exact: true })
      .click();
    await expect(page.getByRole("alert")).toContainText("enough units");
    await page.getByLabel("Quantity", { exact: true }).fill("1");
    await page
      .getByRole("button", { name: "Check availability", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Confirm reservation", exact: true }),
    ).toBeEnabled();
    console.log(
      "PASS existing item -> checkout, invalid dates/quantity, authoritative quote and stale-quote guard",
    );
    let firstId,
      attempts = [];
    let drop = true;
    await page.route("**/rest/v1/rpc/reserve_rental", async (route) => {
      attempts.push(route.request().postDataJSON().p_request_id);
      const response = await route.fetch();
      if (drop) {
        drop = false;
        assert.equal(response.status(), 200);
        firstId = await response.json();
        await route.abort("failed");
      } else await route.fulfill({ response });
    });
    await page
      .getByRole("button", { name: "Confirm reservation", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Retry reservation", exact: true })
      .waitFor();
    await page.reload();
    await page
      .getByRole("button", { name: "Retry reservation", exact: true })
      .click();
    await page.getByText("Reservation confirmed!", { exact: true }).waitFor();
    assert.equal(new URL(page.url()).searchParams.get("id"), firstId);
    assert.equal(attempts.length, 2);
    assert.equal(attempts[0], attempts[1]);
    await page.getByText("Unpaid", { exact: true }).waitFor();
    const ref = await page.getByText(/^FT-\d{10}$/).innerText();
    console.log(
      "PASS lost booking response + page restart + retry returns original cash reservation",
    );
    await page.screenshot({
      path: ".tools/phase5-confirmation.png",
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "View my rentals", exact: true })
      .click();
    await page.getByText(ref, { exact: true }).waitFor();
    await page.goto(base + "/rental/" + firstId);
    await page.getByText("SIM-" + ref, { exact: true }).waitFor();
    console.log(
      "PASS confirmation -> My Rentals -> rental details with payment reference",
    );
    await page.goto(
      base +
        "/checkout?productId=30000000-0000-4000-8000-000000000001&variantId=f5050000-0000-4000-8000-000000000001",
    );
    await page
      .getByLabel("Pick-up date (YYYY-MM-DD)", { exact: true })
      .fill(date(51));
    await page
      .getByLabel("Return date (YYYY-MM-DD)", { exact: true })
      .fill(date(53));
    await page
      .getByRole("button", { name: "Check availability", exact: true })
      .click();
    await expect(page.getByRole("alert")).toContainText("different dates");
    console.log("PASS overlapping-date conflict shown in checkout");
    await page
      .getByLabel("Pick-up date (YYYY-MM-DD)", { exact: true })
      .fill(date(60));
    await page
      .getByLabel("Return date (YYYY-MM-DD)", { exact: true })
      .fill(date(62));
    await page.getByRole("button", { name: "Delivery", exact: true }).click();
    await page.getByRole("radio", { name: "GCash", exact: true }).click();
    await page
      .getByRole("button", { name: "Check availability", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Confirm reservation", exact: true })
      .click();
    await expect(page.getByRole("alert")).toContainText("delivery address");
    await page
      .getByLabel("Delivery address", { exact: true })
      .fill("123 Phase 5 Browser QA Street");
    await page
      .getByRole("button", { name: "Confirm reservation", exact: true })
      .click();
    await page.getByText("Reservation confirmed!", { exact: true }).waitFor();
    await page.getByText("Paid", { exact: true }).waitFor();
    await page.getByText("GCash", { exact: true }).waitFor();
    await page
      .getByText("123 Phase 5 Browser QA Street", { exact: true })
      .waitFor();
    console.log(
      "PASS delivery address validation, GCash simulation, paid confirmation",
    );
    await page.setViewportSize({ width: 320, height: 740 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    assert.deepEqual(errors, []);
    console.log("PASS narrow-screen layout and no runtime page errors");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error("FAIL " + e.message);
  process.exitCode = 1;
});
