import { test, expect } from "@playwright/test";

const BASE = "http://localhost:5173";

async function loginAs(page: any, role: string) {
  await page.goto(BASE);
  await page.getByRole("button", { name: role.toUpperCase() }).click();
  await page.getByRole("button", { name: /access system/i }).click();
  await page.waitForLoadState("networkidle");
}

// ── TC-C1: Customer view isolation ────────────────────────────────────────────

test("TC-C1: customer sees checkout form only — no tabs or inspector", async ({ page }) => {
  await loginAs(page, "customer");
  await expect(page.getByText(/GATEWAY CHECKOUT/i)).not.toBeVisible();
  await expect(page.getByText(/BIOMETRIC LAB/i)).not.toBeVisible();
  await expect(page.getByText(/ORCHESTRATOR INSPECTOR/i)).not.toBeVisible();
  await expect(page.getByText(/FRAUD COMPLIANCE ANALYTICS/i)).not.toBeVisible();
});

test("TC-C1: customer view has checkout form fields", async ({ page }) => {
  await loginAs(page, "customer");
  await expect(page.getByPlaceholder(/john doe/i)).toBeVisible();
  await expect(page.getByPlaceholder(/email/i).first()).toBeVisible();
});

// ── TC-C2: Returning customer prefill ─────────────────────────────────────────

test("TC-C2: email blur triggers prefill for returning customer", async ({ page }) => {
  await loginAs(page, "customer");
  const emailField = page.locator('input[type="email"]').first();
  await emailField.clear();
  await emailField.fill("customer@novapay.com");
  await emailField.press("Tab");
  await page.waitForTimeout(1200);
  await expect(page.locator('input[placeholder*="Sterling"], input[value*="Sterling"]').first()).toBeVisible();
});

test("TC-C2: prefill leaves card fields empty", async ({ page }) => {
  await loginAs(page, "customer");
  const emailField = page.locator('input[type="email"]').first();
  await emailField.fill("customer@novapay.com");
  await emailField.press("Tab");
  await page.waitForTimeout(1200);
  // Card number field should remain empty
  const cardInput = page.locator('input[placeholder*="1234"], input[placeholder*="card"]').first();
  await expect(cardInput).toHaveValue("");
});

// ── TC-C3: New customer — no prefill ──────────────────────────────────────────

test("TC-C3: unknown email does not trigger prefill", async ({ page }) => {
  await loginAs(page, "customer");
  const emailField = page.locator('input[type="email"]').first();
  await emailField.fill("brandnew@nowhere.com");
  await emailField.press("Tab");
  await page.waitForTimeout(1200);
  // Name field should still be empty
  const nameField = page.locator('input[placeholder*="John"], input[placeholder*="Name"]').first();
  await expect(nameField).toHaveValue("");
});

// ── TC-C4: APPROVED result ────────────────────────────────────────────────────

test("TC-C4: approved payment shows success result", async ({ page }) => {
  await loginAs(page, "customer");
  // Fill form
  await page.locator('input[placeholder*="John"], input[placeholder*="Name"]').first().fill("Test User");
  await page.locator('input[type="email"]').first().fill("test@example.com");
  await page.locator('input[placeholder*="address"], input[placeholder*="Address"]').first().fill("123 Main St");
  await page.locator('input[placeholder*="city"], input[placeholder*="City"]').first().fill("Boston");
  await page.locator('input[placeholder*="zip"], input[placeholder*="ZIP"]').first().fill("02101");
  await page.locator('input[placeholder*="1234"], input[placeholder*="card"]').first().fill("4242881290123004");
  await page.locator('input[placeholder*="MM/YY"], input[placeholder*="expiry"]').first().fill("12/28");
  await page.locator('input[placeholder*="CVV"], input[placeholder*="cvv"]').first().fill("382");
  await page.locator('input[placeholder*="0.00"], input[placeholder*="amount"]').first().fill("189.50");
  await page.getByRole("button", { name: /submit|process payment/i }).click();
  await page.waitForTimeout(3000);
  // Customer should see a result — APPROVED or result screen
  const body = await page.content();
  expect(body.toLowerCase()).toMatch(/approved|payment processed|success/);
});
