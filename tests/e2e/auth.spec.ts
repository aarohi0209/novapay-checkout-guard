import { test, expect } from "@playwright/test";

const BASE = "http://localhost:5173";

// ── Login page structure ───────────────────────────────────────────────────────

test("login page has Sign In and Create Account tabs", async ({ page }) => {
  await page.goto(BASE);
  await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /create account/i })).toBeVisible();
});

test("login page shows NOVAPAY branding", async ({ page }) => {
  await page.goto(BASE);
  await expect(page.getByText("NOVAPAY")).toBeVisible();
  await expect(page.getByText(/multi-agent fraud detection/i)).toBeVisible();
});

test("demo credential buttons are centered and all 5 visible", async ({ page }) => {
  await page.goto(BASE);
  for (const role of ["CUSTOMER", "ADMIN", "ENGINEER", "FRAUD_ANALYST", "AUDITOR"]) {
    await expect(page.getByRole("button", { name: role })).toBeVisible();
  }
});

// ── Login flows ────────────────────────────────────────────────────────────────

test("wrong password shows error message", async ({ page }) => {
  await page.goto(BASE);
  await page.fill('input[type="email"]', "customer@novapay.com");
  await page.fill('input[type="password"]', "wrongpassword");
  await page.getByRole("button", { name: /access system/i }).click();
  await expect(page.getByText(/invalid email or password/i)).toBeVisible();
});

test("unknown email shows error message", async ({ page }) => {
  await page.goto(BASE);
  await page.fill('input[type="email"]', "nobody@nowhere.com");
  await page.fill('input[type="password"]', "anything");
  await page.getByRole("button", { name: /access system/i }).click();
  await expect(page.getByText(/invalid email or password/i)).toBeVisible();
});

test("demo button auto-fills customer credentials", async ({ page }) => {
  await page.goto(BASE);
  await page.getByRole("button", { name: "CUSTOMER" }).click();
  await expect(page.locator('input[type="email"]')).toHaveValue("customer@novapay.com");
  await expect(page.locator('input[type="password"]')).toHaveValue("customer123");
});

// ── Self-registration ──────────────────────────────────────────────────────────

test("Create Account tab shows signup form", async ({ page }) => {
  await page.goto(BASE);
  await page.getByRole("button", { name: /create account/i }).click();
  await expect(page.getByLabel(/full name/i)).toBeVisible();
  await expect(page.getByLabel(/email address/i)).toBeVisible();
});

test("signup shows info banner about customer account", async ({ page }) => {
  await page.goto(BASE);
  await page.getByRole("button", { name: /create account/i }).click();
  await expect(page.getByText(/customer account/i)).toBeVisible();
  await expect(page.getByText(/internal platform roles/i)).toBeVisible();
});

test("signup password mismatch shows error", async ({ page }) => {
  await page.goto(BASE);
  await page.getByRole("button", { name: /create account/i }).click();
  await page.fill('input[placeholder="Jane Smith"]', "Test User");
  await page.fill('input[type="email"]', "newuser@test.com");
  await page.locator('input[placeholder="Min. 6 characters"]').fill("abc123");
  await page.locator('input[placeholder="••••••••"]').last().fill("xyz999");
  await page.getByRole("button", { name: /create account/i }).click();
  await expect(page.getByText(/passwords do not match/i)).toBeVisible();
});

test("signup too-short password shows error", async ({ page }) => {
  await page.goto(BASE);
  await page.getByRole("button", { name: /create account/i }).click();
  await page.fill('input[placeholder="Jane Smith"]', "Test User");
  await page.fill('input[type="email"]', "newuser2@test.com");
  await page.locator('input[placeholder="Min. 6 characters"]').fill("abc");
  await page.locator('input[placeholder="••••••••"]').last().fill("abc");
  await page.getByRole("button", { name: /create account/i }).click();
  await expect(page.getByText(/at least 6 characters/i)).toBeVisible();
});

test("logout returns to login page", async ({ page }) => {
  await page.goto(BASE);
  await page.getByRole("button", { name: "CUSTOMER" }).click();
  await page.getByRole("button", { name: /access system/i }).click();
  await page.getByRole("button", { name: /logout/i }).click();
  await expect(page.getByText(/secure access portal/i)).toBeVisible();
});
