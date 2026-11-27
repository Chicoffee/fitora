const { chromium, expect } = require("../.tools/node_modules/@playwright/test");
const assert = require("node:assert/strict");
process.loadEnvFile(".env.auth-test.local");
(async () => {
  const browser = await chromium.launch({
    executablePath:
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    headless: true,
  });
  try {
    const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      }),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (message) => {
      if (message.type() === "error" && /same key|unique.*key/i.test(message.text()))
        errors.push(message.text());
    });
    // Supply three gallery photos in browser responses only; never change inventory.
    await page.route("**/rest/v1/items?*", async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      const rows = Array.isArray(body) ? body : [body];
      for (const row of rows) {
        if (row.item_name === "Pink Flower Dress" && row.images?.length) {
          row.images = [0, 1, 2].map((i) => ({
            ...row.images[0],
            image_id: `gallery-${i}`,
            is_primary: i === 0,
            display_order: i,
          }));
        }
      }
      await route.fulfill({ response, json: body });
    });
    await page.goto("http://127.0.0.1:8184");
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
    const sheet = page.getByTestId("product-details-sheet");
    await sheet.waitFor();
    const counter = page.getByTestId("product-photo-count");
    await expect(counter).toHaveText("1 / 3");
    await expect(
      page.getByRole("button", { name: "Previous photo", exact: true }),
    ).toBeDisabled();
    await page.getByRole("button", { name: "Next photo", exact: true }).click();
    await expect(counter).toHaveText("2 / 3");
    const galleryTouch = await page.context().newCDPSession(page);
    await galleryTouch.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: 340, y: 300 }],
    });
    for (let n = 1; n <= 25; n++) {
      await galleryTouch.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: 340 - n * 12, y: 300 }],
      });
      await page.waitForTimeout(12);
    }
    await galleryTouch.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(counter).toHaveText("3 / 3");
    await expect(
      page.getByRole("button", { name: "Next photo", exact: true }),
    ).toBeDisabled();
    await page
      .getByRole("button", { name: "Previous photo", exact: true })
      .click();
    await expect(counter).toHaveText("2 / 3");
    const small = await sheet.boundingBox();
    assert.ok(small.y > 550 && small.height < 290);
    await expect(
      page.getByRole("button", { name: "Rent now", exact: true }),
    ).toBeInViewport();
    await page.screenshot({ path: ".tools/product-sheet-collapsed.png" });
    const handle = await page
      .getByRole("button", { name: "Expand product details", exact: true })
      .boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const x = handle.x + handle.width / 2,
      y = handle.y + 14;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    for (let n = 1; n <= 30; n++)
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: y - n * 10 }],
      });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(
      page.getByRole("button", {
        name: "Collapse product details",
        exact: true,
      }),
    ).toBeVisible();
    await expect
      .poll(async () => (await sheet.boundingBox()).y)
      .toBeLessThan(210);
    await expect(
      page.getByText("About this item", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Show photo 1", exact: true })
      .click();
    await expect(counter).toHaveText("1 / 3");
    await expect(
      page.getByRole("button", { name: "Show photo 1", exact: true }),
    ).toHaveCSS("border-top-color", "rgb(32, 172, 137)");
    await page.screenshot({ path: ".tools/product-sheet-expanded.png" });
    await page.getByRole("tab", { name: "Size & Fit", exact: true }).click();
    await expect(
      page.getByText("Ask the shop for measurements before reserving.", {
        exact: true,
      }),
    ).toBeVisible();
    await page.getByRole("tab", { name: "Reviews", exact: true }).click();
    await expect(
      page.getByText("Customer reviews", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Collapse product details", exact: true })
      .click();
    await expect
      .poll(async () => (await sheet.boundingBox()).y)
      .toBeGreaterThan(550);
    await page.getByRole("tab", { name: "Details", exact: true }).click();
    await page
      .getByRole("button", { name: "Select S Pink", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Rent now", exact: true }),
    ).toBeInViewport();
    await page.getByRole("button", { name: "Rent now", exact: true }).click();
    await page.waitForURL("**/checkout?*");
    assert.ok(new URL(page.url()).searchParams.get("variantId"));
    await page.getByRole("button", { name: "Choose pick-up date", exact: true }).click();
    const calendar = page.getByTestId("date-calendar");
    await expect(calendar).toBeVisible();
    await expect(calendar.getByRole("button", { name: "Previous month", exact: true })).toBeDisabled();
    await calendar.getByRole("button", { name: "Next month", exact: true }).click();
    const today = new Date(Date.now() + 8 * 3600000);
    const nextPickup = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 15));
    const dateLabel = date => date.toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
    await calendar.getByRole("button", { name: dateLabel(nextPickup), exact: true }).click();
    await calendar.getByRole("button", { name: "Select date", exact: true }).click();
    await expect(calendar).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Choose pick-up date", exact: true })).toContainText(dateLabel(nextPickup));
    await page.getByRole("button", { name: "Choose return date", exact: true }).click();
    await expect(calendar.getByRole("button", { name: dateLabel(nextPickup), exact: true })).toBeDisabled();
    const nextReturn = new Date(nextPickup); nextReturn.setUTCDate(17);
    await calendar.getByRole("button", { name: dateLabel(nextReturn), exact: true }).click();
    await page.screenshot({ path: ".tools/checkout-calendar.png" });
    await calendar.getByRole("button", { name: "Cancel", exact: true }).click();
    nextReturn.setUTCDate(16);
    await expect(page.getByRole("button", { name: "Choose return date", exact: true })).toContainText(dateLabel(nextReturn));
    await page.goBack();
    await page.setViewportSize({ width: 320, height: 640 });
    await sheet.waitFor();
    await expect(
      page.getByRole("button", { name: "Rent now", exact: true }),
    ).toBeInViewport();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS gallery, details sheet, checkout popup calendar, month navigation, date selection, invalid date blocking, return adjustment, cancellation and narrow viewport; no runtime errors",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error("FAIL " + e.message);
  process.exitCode = 1;
});
