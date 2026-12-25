import { expect, type Page, test } from "@playwright/test";

/**
 * Fixing an issued invoice: a corrected one is issued and the original is
 * voided. The spec makes its own invoice and marks it sent, so no seeded
 * invoice is voided under another spec. What a void invoice is left out of
 * (totals, the export) is the unit tests' business.
 */
const CLIENT = "Mallard Productions";

/** A job name no other test or run will have used */
const jobName = () => `E2E correct ${Date.now()}`;

const clientPicker = (page: Page) =>
  page.getByRole("region", { name: "Client and job" }).getByRole("combobox");

const workDays = (page: Page) =>
  page
    .getByRole("group", { name: "Calendar days" })
    .getByRole("button", { name: /: work day/ });

/** The painted dates, as the calendar names them ("Monday 14 December: work day") */
const workDayLabels = async (page: Page) =>
  Promise.all(
    (await workDays(page).all()).map((d) => d.getAttribute("aria-label")),
  );

const paper = (page: Page) => page.getByRole("article", { name: /^Invoice / });

/** The number on the invoice in view: "INV-2613" */
const invoiceNumber = async (page: Page) => {
  await expect(paper(page)).toHaveAccessibleName(/^Invoice INV-\d+/);
  const name = await paper(page).getAttribute("aria-label");
  return /INV-\d+/.exec(name ?? "")![0];
};

const idFromAddress = (page: Page) =>
  /\/invoices\/([^/?#]+)$/.exec(new URL(page.url()).pathname)![1]!;

const statusMenu = (page: Page) =>
  page.getByRole("combobox", { name: "Status" });

/** The ⋯ menu's items, opened to be read */
const moreActions = async (page: Page) => {
  await page.getByRole("button", { name: "More actions" }).click();
  return page.getByRole("menuitem");
};

test("a corrected invoice replaces a sent one, which becomes void", async ({
  page,
}) => {
  const job = jobName();

  // An invoice of the spec's own: two work days, created, then marked sent
  await page.goto("/invoices/new");
  await clientPicker(page).click();
  await page.getByRole("option", { name: CLIENT }).click();
  await page.getByRole("textbox", { name: /^Job/ }).fill(job);
  const free = page
    .getByRole("group", { name: "Calendar days" })
    .getByRole("button", { name: /not in the job/ });
  await free.nth(10).click();
  await free.nth(10).click();
  await expect(workDays(page)).toHaveCount(2);
  const days = await workDayLabels(page);
  const originalNumber = await invoiceNumber(page);
  await page.getByRole("button", { name: "Create invoice" }).click();

  await expect(page).toHaveURL(/\/invoices\/(?!new)[^/?]+$/);
  await expect(
    page.getByRole("heading", { level: 1, name: job, exact: true }),
  ).toBeVisible();
  const originalId = idFromAddress(page);
  expect(await invoiceNumber(page)).toBe(originalNumber);
  await statusMenu(page).click();
  await page.getByRole("option", { name: "Sent", exact: true }).click();
  // Sending locks the billing, so it asks first
  await page
    .getByRole("alertdialog", { name: "Mark as sent?" })
    .getByRole("button", { name: "Mark as sent" })
    .click();
  await expect(statusMenu(page)).toHaveText("Sent");
  await expect(statusMenu(page)).toBeEnabled();

  // The correction starts from the original: its client, job and days
  await (
    await moreActions(page)
  )
    .filter({ hasText: "Issue corrected invoice" })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/invoices/new\\?corrects=${originalId}$`),
  );
  await expect(clientPicker(page)).toHaveText(CLIENT);
  await expect(page.getByRole("textbox", { name: /^Job/ })).toHaveValue(job);
  await expect(workDays(page)).toHaveCount(2);
  expect(await workDayLabels(page)).toEqual(days);
  const correctionNumber = await invoiceNumber(page);
  expect(correctionNumber).not.toBe(originalNumber);
  await page.getByRole("button", { name: "Create and void original" }).click();

  // A new draft, and its note says what it replaces
  await expect(page).toHaveURL(/\/invoices\/(?!new)[^/?]+$/);
  expect(idFromAddress(page)).not.toBe(originalId);
  await expect(statusMenu(page)).toHaveText("Draft");
  expect(await invoiceNumber(page)).toBe(correctionNumber);
  await expect(
    paper(page).getByText(new RegExp(`^Replaces invoice ${originalNumber}`)),
  ).toBeVisible();

  // Following the link to the original shows it void at once: this browser
  // opened it as sent a moment ago, and must not show that copy
  await page.getByRole("link", { name: originalNumber, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/invoices/${originalId}$`));
  await expect(page.getByText("This invoice is void")).toBeVisible();

  // The original is void, and says what replaced it
  await page.goto(`/invoices/${originalId}`);
  await expect(page.getByText("This invoice is void")).toBeVisible();
  await expect(
    page.getByRole("link", { name: correctionNumber, exact: true }),
  ).toBeVisible();
  await expect(statusMenu(page)).toHaveText("Void");
  await expect(statusMenu(page)).toBeDisabled();

  // Nothing left that changes its billing or removes it. Its notes can
  // still be edited, as on any issued invoice.
  await expect(
    page.getByRole("button", { name: "Edit", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Edit notes", exact: true }),
  ).toBeVisible();
  // There is no ⋯ menu at all: no delete, no void, no second correction
  await expect(page.getByRole("button", { name: "More actions" })).toHaveCount(
    0,
  );

  // Asking the server directly gets the same answer
  const deleted = await page.request.delete(`/api/invoices/${originalId}`);
  expect(deleted.status()).toBe(409);

  // …and no PDF, so it can't be sent by mistake
  const pdf = await page.request.get(`/api/invoices/${originalId}/pdf`);
  expect(pdf.status()).toBe(409);
});
