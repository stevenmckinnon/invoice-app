import { expect, test } from "@playwright/test";

/**
 * The harness's own proof: a signed-in page loads real data from the seeded
 * database and navigates. INV-2607 ("Triplemania 34") is the seed's one
 * invoice built from days.
 */
test("the invoices list opens a seeded invoice", async ({ page }) => {
  await page.goto("/invoices");
  await page.getByText("INV-2607").first().click();

  await expect(page).toHaveURL(/\/invoices\/[^/]+$/);
  await expect(page.getByText("Triplemania 34").first()).toBeVisible();
});
