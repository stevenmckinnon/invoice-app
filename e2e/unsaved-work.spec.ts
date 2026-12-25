import { expect, type Page, test } from "@playwright/test";

/**
 * Work typed into a page survives what happens around it: a background
 * refresh that fails, a save still on its way, a Back with nowhere to go.
 */
const sentInvoice = async (page: Page) => {
  const list = await (await page.request.get("/api/invoices")).json();
  return list.find((i: { status: string }) => i.status === "sent").id as string;
};

/** A link drawn as a button, on the list and the dashboard alike */
const newInvoice = (page: Page) =>
  page.locator('a[href="/invoices/new"]').filter({ visible: true }).first();

test("typed notes survive a refresh that fails", async ({ page, context }) => {
  const id = await sentInvoice(page);
  await page.clock.install();
  await page.goto(`/invoices/${id}/edit`);
  const notes = page.getByRole("textbox", { name: "Note on the invoice" });
  await notes.fill("PO 4471, typed slowly");

  let failed = 0;
  await page.route(`**/api/invoices/${id}`, async (route) => {
    failed += 1;
    await route.fulfill({ status: 500, json: { error: "Try again" } });
  });
  // Long enough for the invoice to be read again when the connection returns
  await page.clock.fastForward("06:00");
  await context.setOffline(true);
  await context.setOffline(false);
  // The read and its one retry
  await expect.poll(() => failed).toBe(2);
  await page.waitForTimeout(500);
  await expect(notes).toHaveValue("PO 4471, typed slowly");
});

test("details typed while a save is on its way are kept", async ({ page }) => {
  // The seeded profile is every other spec's too, so it's only saved here
  const profile = await (await page.request.get("/api/profile")).json();
  let saved = profile;
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  let readsAfterSave = 0;
  await page.route("**/api/profile", async (route) => {
    if (route.request().method() === "PUT") {
      saved = { ...profile, ...route.request().postDataJSON() };
      await held;
    } else if (saved !== profile) {
      readsAfterSave += 1;
    }
    await route.fulfill({ json: saved });
  });
  await page.goto("/profile");
  const city = page.getByLabel("City");
  const bank = page.getByLabel("Bank address");
  await city.fill("Aberdeen");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByRole("button", { name: "Saving…" })).toBeVisible();
  await bank.fill("1 Typed Street");
  answer();

  await expect(page.getByText("Your details are saved")).toBeVisible();
  await expect.poll(() => readsAfterSave).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  await expect(bank).toHaveValue("1 Typed Street");
  await expect(city).toHaveValue("Aberdeen");
});

test("Leave goes somewhere when the editor is the tab's first page", async ({
  page,
  context,
}) => {
  await page.goto("/invoices");
  const opened = context.waitForEvent("page");
  await newInvoice(page).click({ modifiers: ["ControlOrMeta"] });
  const tab = await opened;
  await tab.getByRole("textbox", { name: /^Job/ }).fill("Unwanted job");
  await expect.poll(() => tab.evaluate(() => history.length)).toBe(2);
  await tab.evaluate(() => history.back());
  await tab
    .getByRole("alertdialog", { name: "Leave without saving?" })
    .getByRole("button", { name: "Leave" })
    .click();
  await expect(tab).toHaveURL(/\/invoices$/);
});

test("Leave still goes back to the page before", async ({ page }) => {
  await page.goto("/dashboard");
  await newInvoice(page).click();
  await page.getByRole("textbox", { name: /^Job/ }).fill("Unwanted job");
  await page.waitForTimeout(300);
  await page.evaluate(() => history.back());
  await page
    .getByRole("alertdialog", { name: "Leave without saving?" })
    .getByRole("button", { name: "Leave" })
    .click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("Leave still goes back after the editor is reloaded", async ({ page }) => {
  page.on("dialog", (dialog) => void dialog.accept());
  await page.goto("/dashboard");
  await newInvoice(page).click();
  const job = page.getByRole("textbox", { name: /^Job/ });
  await job.fill("Unwanted job");
  await expect
    .poll(() => page.evaluate(() => Object.keys(sessionStorage).join()))
    .toContain("caley-invoice-draft:");
  await page.reload();
  // Kept by the tab, so it's still unsaved work
  await expect(job).toHaveValue("Unwanted job");
  await page.waitForTimeout(300);
  await page.evaluate(() => history.back());
  await page
    .getByRole("alertdialog", { name: "Leave without saving?" })
    .getByRole("button", { name: "Leave" })
    .click();
  await expect(page).toHaveURL(/\/dashboard$/);
});
