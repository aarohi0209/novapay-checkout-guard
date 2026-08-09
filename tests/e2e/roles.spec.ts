import { test, expect } from "@playwright/test";

const BASE = "http://localhost:5173";

async function loginAs(page: any, role: string) {
  await page.goto(BASE);
  await page.getByRole("button", { name: role.toUpperCase().replace(" ", "_") }).click();
  await page.getByRole("button", { name: /access system/i }).click();
  await page.waitForLoadState("networkidle");
}

// ── TC-A1: Admin view ─────────────────────────────────────────────────────────

test("TC-A1: admin sees two tabs — no Biometric Lab", async ({ page }) => {
  await loginAs(page, "admin");
  await expect(page.getByText(/GATEWAY CHECKOUT/i)).toBeVisible();
  await expect(page.getByText(/FRAUD COMPLIANCE ANALYTICS/i)).toBeVisible();
  await expect(page.getByText(/BIOMETRIC LAB/i)).not.toBeVisible();
});

test("TC-A1: admin role badge visible", async ({ page }) => {
  await loginAs(page, "admin");
  await expect(page.getByText(/admin/i).first()).toBeVisible();
});

test("TC-A2: admin can access analytics tab", async ({ page }) => {
  await loginAs(page, "admin");
  await page.getByText(/FRAUD COMPLIANCE ANALYTICS/i).click();
  await expect(page.getByText(/fraud|analytics|transactions/i).first()).toBeVisible();
});

// ── TC-E1: Engineer full access ───────────────────────────────────────────────

test("TC-E1: engineer sees all three tabs including Biometric Lab", async ({ page }) => {
  await loginAs(page, "engineer");
  await expect(page.getByText(/GATEWAY CHECKOUT/i)).toBeVisible();
  await expect(page.getByText(/FRAUD COMPLIANCE ANALYTICS/i)).toBeVisible();
  await expect(page.getByText(/BIOMETRIC LAB/i)).toBeVisible();
});

test("TC-E1: engineer sees Orchestrator Inspector after submission", async ({ page }) => {
  await loginAs(page, "engineer");
  // Submit a transaction
  await page.locator('input[placeholder*="John"], input[placeholder*="Name"]').first().fill("Engineer Test");
  await page.locator('input[type="email"]').first().fill("eng@test.com");
  await page.locator('input[placeholder*="address"]').first().fill("1 Eng St");
  await page.locator('input[placeholder*="city"]').first().fill("San Francisco");
  await page.locator('input[placeholder*="zip"]').first().fill("94111");
  await page.locator('input[placeholder*="1234"]').first().fill("4242881290123004");
  await page.locator('input[placeholder*="MM"]').first().fill("12/28");
  await page.locator('input[placeholder*="CVV"]').first().fill("382");
  await page.locator('input[placeholder*="0.00"]').first().fill("189.50");
  await page.getByRole("button", { name: /submit|process/i }).click();
  await page.waitForTimeout(3000);
  await expect(page.getByText(/ORCHESTRATOR INSPECTOR|tier/i).first()).toBeVisible();
});

// ── TC-FA1: Fraud Analyst view ────────────────────────────────────────────────

test("TC-FA1: fraud analyst lands on review queue interface", async ({ page }) => {
  await loginAs(page, "fraud_analyst");
  // Should see case review layout, not checkout form
  await expect(page.getByText(/review queue|review/i).first()).toBeVisible();
  // Should NOT see the checkout payment form
  const submitBtn = page.getByRole("button", { name: /submit payment|process payment/i });
  await expect(submitBtn).not.toBeVisible();
});

test("TC-FA1: fraud analyst role badge visible", async ({ page }) => {
  await loginAs(page, "fraud_analyst");
  await expect(page.getByText(/fraud analyst/i).first()).toBeVisible();
});

// ── TC-AU1: Auditor view ──────────────────────────────────────────────────────

test("TC-AU1: auditor sees read-only notice", async ({ page }) => {
  await loginAs(page, "auditor");
  await expect(page.getByText(/read.only|read only/i).first()).toBeVisible();
});

test("TC-AU1: auditor has no checkout form", async ({ page }) => {
  await loginAs(page, "auditor");
  const submitBtn = page.getByRole("button", { name: /submit payment|process payment/i });
  await expect(submitBtn).not.toBeVisible();
});

test("TC-AU1: auditor has no Approve/Decline override buttons", async ({ page }) => {
  await loginAs(page, "auditor");
  await expect(page.getByRole("button", { name: /approve/i })).not.toBeVisible();
  await expect(page.getByRole("button", { name: /decline/i })).not.toBeVisible();
});

test("TC-AU4: auditor can access analytics tab", async ({ page }) => {
  await loginAs(page, "auditor");
  const analyticsTab = page.getByText(/analytics/i).first();
  await analyticsTab.click();
  await expect(page.getByText(/fraud|transactions|metrics/i).first()).toBeVisible();
});
