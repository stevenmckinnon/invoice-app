import { expect, type Page } from "@playwright/test";

/**
 * The list at `/invoices`, narrowed by a search. It shows ten to a page, so
 * an invoice is searched for and never assumed to be on the first.
 */
export const searchInvoices = async (page: Page, text: string) => {
  await page.goto("/invoices");
  // The list has loaded, so the page is listening when the search is typed,
  // and "none match" afterwards means the search
  await expect(page.getByRole("link", { name: /^INV-/ }).first()).toBeVisible();
  await page.getByRole("searchbox", { name: /^Search by/ }).fill(text);
};

/** Opens an invoice from the list and returns its id, read from the address */
export const openInvoice = async (page: Page, number: string, job: string) => {
  await searchInvoices(page, number);
  await page.getByRole("link", { name: number }).first().click();
  await expect(page).toHaveURL(/\/invoices\/[^/]+$/);
  await expect(
    page.getByRole("heading", { level: 1, name: job, exact: true }),
  ).toBeVisible();
  const id = /\/invoices\/([^/?#]+)$/.exec(new URL(page.url()).pathname)?.[1];
  expect(id, "the invoice's id, from its address").toBeTruthy();
  return id!;
};
