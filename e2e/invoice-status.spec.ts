import { expect, type Page, test } from "@playwright/test";

import { openInvoice } from "./invoice-list";

/**
 * Changing an invoice's status from the menu on its own page. INV-2603
 * ("Riverside Sessions") is seeded as sent, and this spec is the only one
 * that touches it. Which changes are allowed is the unit tests' business
 * (`invoice-lifecycle`); this holds the menu to offering them.
 */
const INVOICE = "INV-2603";
const JOB = "Riverside Sessions";

const statusMenu = (page: Page) =>
  page.getByRole("combobox", { name: "Status" });

/** Opens the menu, reads what it offers, and closes it again */
const offered = async (page: Page) => {
  await statusMenu(page).click();
  const options = page.getByRole("listbox").getByRole("option");
  await expect(options.first()).toBeVisible();
  const labels = (await options.allInnerTexts()).map((text) => text.trim());
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toBeHidden();
  return labels;
};

const choose = async (page: Page, status: string) => {
  await statusMenu(page).click();
  await page.getByRole("option", { name: status, exact: true }).click();
  // The menu is disabled while the change saves, so enabled means it landed
  await expect(statusMenu(page)).toHaveText(status);
  await expect(statusMenu(page)).toBeEnabled();
};

/** What the server holds, not what this page was last told */
const expectAfterReload = async (page: Page, status: string) => {
  await page.reload();
  await expect(statusMenu(page)).toHaveText(status);
};

// A run that fails halfway would leave the invoice paid for the retry and
// for every later spec, so it goes back to sent whatever happened
test.afterEach(async ({ page }) => {
  await openInvoice(page, INVOICE, JOB);
  if ((await statusMenu(page).innerText()).trim() !== "Sent") {
    await choose(page, "Sent");
  }
  await expectAfterReload(page, "Sent");
});

test("a sent invoice is marked paid and put back to sent", async ({ page }) => {
  await openInvoice(page, INVOICE, JOB);
  await expect(statusMenu(page)).toHaveText("Sent");
  expect(await offered(page)).toEqual(["Draft", "Sent", "Paid", "Overdue"]);

  await choose(page, "Paid");
  await expectAfterReload(page, "Paid");

  // Money has come in against it: back to sent, but never straight to draft
  expect(await offered(page)).toEqual(["Sent", "Paid", "Overdue"]);

  await choose(page, "Sent");
  await expectAfterReload(page, "Sent");
  expect(await offered(page)).toEqual(["Draft", "Sent", "Paid", "Overdue"]);
});

test("Undo puts a paid invoice back with the date it had", async ({ page }) => {
  const id = await openInvoice(page, INVOICE, JOB);
  await choose(page, "Paid");
  const paidAt = async () =>
    (await (await page.request.get(`/api/invoices/${id}`)).json()).paidAt;
  const before = await paidAt();
  expect(before).toBeTruthy();

  await page.reload();
  await choose(page, "Sent");
  expect(await paidAt()).toBeNull();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(statusMenu(page)).toHaveText("Paid");
  await expect(statusMenu(page)).toBeEnabled();
  expect(await paidAt()).toBe(before);
});
