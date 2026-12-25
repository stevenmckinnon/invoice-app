import { expect, type Page, test } from "@playwright/test";

import { SEED_USER } from "./env";

/**
 * Leaving this browser, by signing out or deleting the account, takes the
 * person's chat and half-made invoice with them. Each test signs in for
 * itself, because signing out ends the session every other spec shares.
 */
test.use({ storageState: { cookies: [], origins: [] } });

const signIn = async (page: Page) => {
  await page.goto("/auth/signin");
  await page.getByLabel("Email").fill(SEED_USER.email);
  await page.getByLabel("Password", { exact: true }).fill(SEED_USER.password);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
};

const keptDrafts = (page: Page) =>
  page.evaluate(() =>
    Object.keys(sessionStorage).filter((key) =>
      key.startsWith("caley-invoice-draft:"),
    ),
  );

const startInvoice = async (page: Page) => {
  await page.goto("/invoices/new");
  await page.getByRole("textbox", { name: /^Job/ }).fill("Private job");
  await expect.poll(() => keptDrafts(page)).toHaveLength(1);
};

test("signing out of the editor leaves no invoice behind", async ({ page }) => {
  // Unsaved work: the browser asks before leaving, and the person says yes
  page.on("dialog", (dialog) => void dialog.accept());
  await signIn(page);
  await startInvoice(page);
  await page.getByRole("button", { name: "Account menu" }).first().click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/auth\/signin/);
  expect(await keptDrafts(page)).toEqual([]);
});

test("deleting the account leaves no chat or invoice behind", async ({
  page,
}) => {
  page.on("dialog", (dialog) => void dialog.accept());
  // The seeded user is every other spec's too, so the server only says yes
  await page.route("**/api/account/delete", (route) =>
    route.fulfill({ json: { success: true } }),
  );
  await signIn(page);
  await startInvoice(page);
  await page.evaluate(() =>
    localStorage.setItem(
      "caley-chat-session",
      JSON.stringify({
        id: crypto.randomUUID(),
        messages: [
          {
            id: "1",
            role: "user",
            parts: [{ type: "text", text: "My private question" }],
          },
        ],
      }),
    ),
  );
  await page.goto("/settings");
  await page.getByRole("button", { name: "Delete account" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Your password").fill(SEED_USER.password);
  await dialog.getByLabel(/^Type/).fill("DELETE MY ACCOUNT");
  await dialog.getByRole("button", { name: "Continue" }).click();
  await page
    .getByRole("alertdialog", { name: "Delete your account now?" })
    .getByRole("button", { name: "Yes, delete my account" })
    .click();
  await expect(page).toHaveURL(/\/$/);

  expect(await keptDrafts(page)).toEqual([]);
  // The chat's copy is written half a second behind, so give it the chance
  await page.waitForTimeout(1000);
  expect(
    await page.evaluate(() => localStorage.getItem("caley-chat-session")),
  ).toBeNull();
});
