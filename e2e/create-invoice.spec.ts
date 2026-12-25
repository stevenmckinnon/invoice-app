import { expect, type Page, test } from "@playwright/test";

/**
 * Making an invoice from days in the calendar editor, as the seeded user.
 * The amounts are never worked out here: the unit tests own the billing
 * rules, and this only holds the saved invoice to what the editor showed.
 */

/** A job name no other test or run will have used */
const jobName = (what: string) => `E2E ${what} ${Date.now()}`;

const clientPicker = (page: Page) =>
  page.getByRole("region", { name: "Client and job" }).getByRole("combobox");

/** Paints the brush (work, to start with) onto `count` days not yet in the job */
const paintWorkDays = async (page: Page, count: number) => {
  const calendar = page.getByRole("group", { name: "Calendar days" });
  const free = calendar.getByRole("button", { name: /not in the job/ });
  for (let i = 0; i < count; i++) {
    // A painted day drops out of `free`, so the same position is the next one
    await free.nth(10).click();
  }
  await expect(calendar.getByRole("button", { name: /work day/ })).toHaveCount(
    count,
  );
};

/**
 * The list at `/invoices`, narrowed to one job. It shows ten to a page, so a
 * job is searched for and never assumed to be on the first.
 */
const searchListFor = async (page: Page, job: string) => {
  await page.goto("/invoices");
  // Invoices are there before the search, so "none match" means the search
  await expect(page.getByRole("link", { name: /^INV-/ }).first()).toBeVisible();
  await page.getByRole("searchbox", { name: /^Search by/ }).fill(job);
};

/** A currency mark, then figures to the penny: "£370.00", "US$3,475.00" */
const TOTAL_DUE = /Total due\s*(\D{0,4}[\d,]+\.\d{2})/;

/** The amount after "Total due" on the invoice itself */
const totalDue = async (page: Page) => {
  const paper = page.getByRole("article", { name: /^Invoice / });
  await expect(paper).toContainText(TOTAL_DUE);
  return TOTAL_DUE.exec((await paper.textContent()) ?? "")![1]!;
};

test("an invoice made from days is saved with the total the editor showed", async ({
  page,
}) => {
  const job = jobName("create");
  await page.goto("/invoices/new");

  await clientPicker(page).click();
  await page.getByRole("option", { name: "Mallard Productions" }).click();
  await page.getByRole("textbox", { name: /^Job/ }).fill(job);
  await paintWorkDays(page, 2);

  // The preview has caught up with both days before its total is read
  const preview = page.getByRole("article", { name: /^Invoice / });
  await expect(preview.getByRole("row", { name: /^Work days 2 / })).toHaveCount(
    2,
  );
  // …and has its number, which the editor fetches and won't create without
  await expect(preview).toHaveAccessibleName(/^Invoice INV-\d+/);
  const shown = await totalDue(page);

  await page.getByRole("button", { name: "Create invoice" }).click();

  await expect(page).toHaveURL(/\/invoices\/(?!new$)[^/]+$/);
  await expect(
    page.getByRole("heading", { level: 1, name: job }),
  ).toBeVisible();
  expect(await totalDue(page)).toBe(shown);

  await searchListFor(page, job);
  const row = page.getByRole("row", { name: new RegExp(job) });
  await expect(row).toContainText("Mallard Productions");
  await expect(row.getByRole("cell", { name: "Draft" })).toBeVisible();
  await expect(row).toContainText(shown);
});

test("an invoice with no client is not created, and the client field says so", async ({
  page,
}) => {
  const job = jobName("no client");
  await page.goto("/invoices/new");

  await page.getByRole("textbox", { name: /^Job/ }).fill(job);
  await paintWorkDays(page, 2);
  await expect(clientPicker(page)).not.toHaveAttribute("aria-invalid");

  await page.getByRole("button", { name: "Create invoice" }).click();

  await expect(clientPicker(page)).toHaveAttribute("aria-invalid", "true");
  await expect(clientPicker(page)).toHaveAccessibleDescription(
    "Pick a client.",
  );
  await expect(page).toHaveURL(/\/invoices\/new$/);

  await searchListFor(page, job);
  await expect(page.getByText("No invoices match your filters")).toBeVisible();
  await expect(page.getByRole("row", { name: new RegExp(job) })).toHaveCount(0);
});

test("overtime typed for one day stays on that day when another is clicked", async ({
  page,
}) => {
  await page.goto("/invoices/new");
  await clientPicker(page).click();
  await page.getByRole("option", { name: "Mallard Productions" }).click();
  await paintWorkDays(page, 2);

  const calendar = page.getByRole("group", { name: "Calendar days" });
  const days = calendar.getByRole("button", { name: /work day/ });
  const hours = page.getByRole("spinbutton", { name: "Overtime hours" });

  await days.nth(0).click();
  await hours.fill("5");
  await days.nth(1).click();
  await expect(hours).toHaveValue("0");
  // Leaving the box is what used to write the first day's hours to the second
  await hours.focus();
  await hours.blur();
  await expect(calendar.getByRole("button", { name: /overtime/ })).toHaveCount(
    1,
  );

  // Emptying the box counts as none, on the day it was emptied for
  await days.nth(0).click();
  await expect(hours).toHaveValue("5");
  await hours.fill("");
  await days.nth(1).click();
  await expect(calendar.getByRole("button", { name: /overtime/ })).toHaveCount(
    0,
  );
});
