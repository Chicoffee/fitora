const { chromium, expect } = require("../.tools/node_modules/@playwright/test");
const fs = require("node:fs");
const assert = require("node:assert/strict");
process.loadEnvFile(".env.auth-test.local");
const f = JSON.parse(fs.readFileSync(".tools/phase8-fixtures.json", "utf8"));
const base = process.env.FITORA_UI_URL || "http://127.0.0.1:8184";
(async () => {
  const browser = await chromium.launch({
    executablePath:
      "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    headless: true,
  });
  try {
    const ownerContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const customerContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const o = await ownerContext.newPage(),
      c = await customerContext.newPage(),
      errors = [];
    for (const page of [o, c])
      page.on("pageerror", (e) => errors.push(e.message));
    for (const [page, prefix] of [
      [o, "FITORA_OWNER_TEST"],
      [c, "FITORA_TEST"],
    ]) {
      await page.goto(base);
      await page
        .getByLabel("Email", { exact: true })
        .fill(process.env[prefix + "_EMAIL"]);
      await page
        .getByLabel("Password", { exact: true })
        .fill(process.env[prefix + "_PASSWORD"]);
      await page.getByRole("button", { name: "LOG IN", exact: true }).click();
      if (prefix === "FITORA_OWNER_TEST")
        await page
          .getByText("Total bookings", { exact: true })
          .waitFor({ timeout: 25000 });
      else
        await page
          .getByRole("button", { name: "View Pink Flower Dress", exact: true })
          .waitFor({ timeout: 25000 });
    }
    if (!process.env.FITORA_UI_SUPPORT_ONLY) {
      if (!process.env.FITORA_UI_RESUME) {
        await c
          .getByRole("button", { name: "View Phase 8 QA Outfit", exact: true })
          .click();
        await c
          .getByRole("button", { name: "Select M Green", exact: true })
          .click();
        await c.getByRole("button", { name: "Rent now", exact: true }).click();
        const date = (n) =>
          new Date(Date.now() + 8 * 3600000 + n * 86400000)
            .toISOString()
            .slice(0, 10);
        await c
          .getByLabel("Pick-up date (YYYY-MM-DD)", { exact: true })
          .fill(date(0));
        await c
          .getByLabel("Return date (YYYY-MM-DD)", { exact: true })
          .fill(date(2));
        await c.getByRole("radio", { name: "GCash", exact: true }).click();
        await c
          .getByRole("button", { name: "Check availability", exact: true })
          .click();
        await c
          .getByRole("button", { name: "Confirm reservation", exact: true })
          .click();
        await c.waitForURL("**/confirmation?id=*");
        f.uiRentalId = new URL(c.url()).searchParams.get("id");
        f.rentalIds.push(f.uiRentalId);
        fs.writeFileSync(
          ".tools/phase8-fixtures.json",
          JSON.stringify(f, null, 2),
        );
        console.log(
          "PASS browse, size/date selection, checkout and authoritative reservation through UI",
        );
      }
      await o.goto(base + "/owner/notifications");
      await o
        .getByText(/^New booking/)
        .first()
        .waitFor();
      await c.goto(base + "/rental/" + f.uiRentalId);
      await c.getByText("Pending", { exact: true }).waitFor();
      await o.goto(base + "/owner/booking/" + f.uiRentalId);
      await o
        .getByRole("button", { name: "Confirm booking", exact: true })
        .click();
      await o
        .getByRole("button", { name: "Apply decision", exact: true })
        .click();
      await c
        .getByText("Confirmed", { exact: true })
        .waitFor({ timeout: 20000 });
      await o
        .getByRole("button", { name: "Mark ready for pickup", exact: true })
        .click();
      await o
        .getByRole("button", { name: "Apply decision", exact: true })
        .click();
      await c
        .getByRole("button", { name: "Show pickup QR", exact: true })
        .click();
      await c.getByLabel("Pickup QR code", { exact: true }).waitFor();
      const token = await c
        .getByLabel("Pickup code", { exact: true })
        .textContent();
      assert.match(token, /^[0-9a-f]{64}$/);
      await c.screenshot({
        path: ".tools/phase8-customer-qr.png",
        fullPage: true,
      });
      assert.equal(
        await c.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
      );
      console.log(
        "PASS owner confirm/ready actions, customer Realtime status and rendered pickup QR",
      );
      await o
        .getByRole("button", { name: "Scan pickup QR", exact: true })
        .click();
      await o.getByLabel("Pickup code", { exact: true }).fill("invalid");
      await o
        .getByRole("button", { name: "Verify pickup code", exact: true })
        .click();
      await expect(o.getByRole("alert")).toContainText("not a FITORA");
      await o.getByLabel("Pickup code", { exact: true }).fill(token);
      await o
        .getByRole("button", { name: "Verify pickup code", exact: true })
        .click();
      await o.getByText("Verified pickup", { exact: true }).waitFor();
      await expect(
        c.getByText("Ready for pickup", { exact: true }),
      ).toBeVisible();
      await o
        .getByRole("button", { name: "Cancel verification", exact: true })
        .click();
      await o.getByLabel("Pickup code", { exact: true }).fill(token);
      await o
        .getByRole("button", { name: "Verify pickup code", exact: true })
        .click();
      await o
        .getByRole("button", { name: "Confirm pickup", exact: true })
        .click();
      await o
        .getByRole("button", { name: "Verify return", exact: true })
        .waitFor();
      await c.getByText("Rented", { exact: true }).waitFor({ timeout: 20000 });
      await expect(
        c.getByRole("button", { name: "Show pickup QR", exact: true }),
      ).toHaveCount(0);
      console.log(
        "PASS invalid QR error, verified preview/cancel, explicit pickup confirmation and customer rented status",
      );
      await o
        .getByRole("button", { name: "Verify return", exact: true })
        .click();
      await o
        .getByRole("button", { name: "Review return", exact: true })
        .click();
      await expect(o.getByRole("alert")).toContainText("Enter the condition");
      await o
        .getByLabel("Condition on return", { exact: true })
        .fill("Good, received and inspected");
      await o.getByLabel("Late fee per day (PHP)", { exact: true }).fill("100");
      await o.getByLabel("Damage fee (PHP)", { exact: true }).fill("25");
      await o
        .getByLabel("Return notes", { exact: true })
        .fill("Phase 8 browser QA");
      await o
        .getByRole("button", { name: "Review return", exact: true })
        .click();
      await o
        .getByRole("button", { name: "Confirm return", exact: true })
        .click();
      await o
        .getByRole("button", { name: "Complete rental", exact: true })
        .waitFor();
      await c
        .getByText("Return inspection", { exact: true })
        .waitFor({ timeout: 20000 });
      await expect(c.getByText("Returned", { exact: true })).toBeVisible();
      await o
        .getByRole("button", { name: "Complete rental", exact: true })
        .click();
      await o
        .getByRole("button", { name: "Apply decision", exact: true })
        .click();
      await c
        .getByText("Completed", { exact: true })
        .waitFor({ timeout: 20000 });
      await c
        .getByLabel("Review Phase 8 QA Outfit", { exact: true })
        .fill("Phase 8 browser verified review");
      await c
        .getByRole("button", { name: "Submit review", exact: true })
        .click();
      await c
        .getByText("Phase 8 QA Outfit: review submitted.", { exact: true })
        .waitFor();
      await c
        .getByRole("button", { name: "View receipt", exact: true })
        .click();
      await c.getByText("Rental statement", { exact: true }).waitFor();
      await c.screenshot({
        path: ".tools/phase8-completed-review-receipt.png",
        fullPage: true,
      });
      console.log(
        "PASS completed-rental review submission and authoritative receipt screen",
      );
      await o.screenshot({
        path: ".tools/phase8-owner-completed.png",
        fullPage: true,
      });
      console.log(
        "PASS return form validation/review, recorded inspection/fees and completion visible to both roles",
      );
    }
    await c.goto(base + "/rentals");
    await c.getByRole("button", { name: "Completed", exact: true }).click();
    await expect(
      c.getByText("Phase 8 QA Outfit", { exact: true }).first(),
    ).toBeVisible();
    await o.goto(base + "/owner/booking");
    await o.getByRole("button", { name: "Completed", exact: true }).click();
    await expect(o.getByText(/Phase 8 QA Outfit/).first()).toBeVisible();
    await c.goto(base + "/account?section=Favorites");
    await c.getByLabel("Unsave Phase 8 QA Outfit", { exact: true }).waitFor();
    await c.reload();
    await c.getByLabel("Unsave Phase 8 QA Outfit", { exact: true }).waitFor();
    await c.goto(base + "/product/" + f.itemId);
    await c.getByText("Reviews", { exact: true }).click();
    await c
      .getByText("Phase 8 browser verified review", { exact: true })
      .waitFor();
    await c.goto(base + "/account?section=Notifications");
    await c
      .getByText(/^Rental completed/)
      .first()
      .waitFor();
    await c
      .getByRole("button", { name: "Mark as read", exact: true })
      .first()
      .click();
    await c
      .getByRole("button", { name: "Enable device alerts", exact: true })
      .click();
    await expect(c.getByRole("alert")).toContainText("Android/iOS");
    await o.goto(base + "/owner/reports");
    await o.getByText("Popular items", { exact: true }).waitFor();
    await o.getByText("Phase 8 QA Outfit", { exact: true }).waitFor();
    await o.goto(base + "/owner/reviews");
    await o
      .getByText("Phase 8 browser verified review", { exact: true })
      .waitFor();
    console.log(
      "PASS persistent favorites, public reviews, inbox/read control, device-only alert guidance and owner analytics/reviews",
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS customer My Rentals and owner Booking completed filters; no browser runtime errors",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error("FAIL " + e.message);
  process.exitCode = 1;
});
