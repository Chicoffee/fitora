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
      isMobile: true,
      hasTouch: true,
    });
    let qrCalls = 0,
      status = "ready_for_pickup";
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/rest/v1/rentals?*", async (route) => {
      const query = new URL(route.request().url());
      if (!query.searchParams.has("rental_id")) return route.continue();
      await route.fulfill({
        json: {
          rental_id: "10000000-0000-4000-8000-000000000099",
          reservation_reference: "FT-UI-PREVIEW",
          rental_status: status,
          fulfillment_method: "pickup",
          rental_start_date: "2026-10-12",
          return_date: "2026-10-14",
          subtotal: 900,
          service_fee: 0,
          delivery_fee: 0,
          deposit_amount: 500,
          penalty_amount: 0,
          total_amount: 1400,
          payment_status: "unpaid",
          shop: {
            shop_name: "Orbong's Rental Shop",
            address: "San Jose Del Monte, Bulacan",
            opening_time: "10:00:00",
            closing_time: "18:00:00",
          },
          lines: [
            {
              rental_item_id: "line-1",
              quantity: 1,
              agreed_rental_price: 450,
              rental_days: 2,
              subtotal: 900,
              item: {
                item_name: "Pink Flower Dress",
                images: [
                  {
                    storage_path: "development/pink-flower-dress.png",
                    is_primary: true,
                  },
                ],
              },
              variant: { size: "S", color: "Pink" },
            },
          ],
          payment: {
            payment_method: "cash",
            reference_number: "SIM-UI-PREVIEW",
          },
          receipt: null,
          return_record: null,
        },
      });
    });
    await page.route("**/rest/v1/rpc/customer_pickup_qr", async (route) => {
      qrCalls++;
      await route.fulfill({
        json: {
          token: "a".repeat(64),
          expires_at: new Date(Date.now() + 300000).toISOString(),
        },
      });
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
      .waitFor({ timeout: 25000 });
    await page.goto(
      "http://127.0.0.1:8184/rental/10000000-0000-4000-8000-000000000099",
    );
    await expect(
      page.getByText("Total payment", { exact: true }),
    ).toBeVisible();
    assert.equal(qrCalls, 0);
    await expect(
      page.getByRole("button", { name: "QR-Code", exact: true }),
    ).toBeInViewport();
    await expect(
      page.getByText("Payment reference", { exact: true }),
    ).toHaveCount(0);
    const dimensions = await page
      .getByTestId("rental-details-content")
      .evaluate((el) => ({ height: el.clientHeight, scroll: el.scrollHeight }));
    assert.ok(
      dimensions.scroll <= dimensions.height + 2,
      "Default content should fit the mobile viewport",
    );
    await page.screenshot({ path: ".tools/rental-details-compact.png" });
    await page.getByRole("button", { name: "QR-Code", exact: true }).click();
    await expect(
      page.getByLabel("Pickup QR code", { exact: true }),
    ).toBeVisible();
    assert.equal(qrCalls, 1);
    await expect(page.getByText("a".repeat(64), { exact: true })).toHaveCount(
      0,
    );
    await page.screenshot({ path: ".tools/rental-details-qr.png" });
    await page
      .getByRole("button", { name: "Close QR-Code", exact: true })
      .click();
    await expect(
      page.getByLabel("Pickup QR code", { exact: true }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "View more rental details", exact: true })
      .click();
    await expect(
      page.getByText("SIM-UI-PREVIEW", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Close More rental details", exact: true })
      .click();
    status = "pending";
    await page.reload();
    await page.getByRole("button", { name: "QR-Code", exact: true }).click();
    await expect(
      page.getByText(/Your pickup QR will be available/),
    ).toBeVisible();
    assert.equal(qrCalls, 1);
    await page
      .getByRole("button", { name: "Close QR-Code", exact: true })
      .click();
    await page.setViewportSize({ width: 320, height: 640 });
    await expect(
      page.getByRole("button", { name: "QR-Code", exact: true }),
    ).toBeInViewport();
    assert.deepEqual(errors, []);
    console.log(
      "PASS compact rental layout, pinned actions, QR sheet with on-demand loading, hidden token, close, extended details, pending-status gating and small viewport. Fixture responses only; no live rental writes.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
