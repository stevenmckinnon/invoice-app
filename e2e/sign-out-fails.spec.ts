import { expect, test } from "@playwright/test";

/**
 * A sign-out the server never took: the person is told, stays where they
 * are, and loses nothing. The request is stopped here, so the session every
 * other spec shares is untouched.
 */
for (const [how, fail] of [
  ["is refused", { status: 500 }],
  ["never arrives", null],
] as const) {
  test(`says so when signing out ${how}`, async ({ page }) => {
    await page.route("**/api/auth/sign-out", (route) =>
      fail ? route.fulfill(fail) : route.abort(),
    );
    await page.goto("/invoices/new");
    await page.getByRole("textbox", { name: /^Job/ }).fill("Private job");
    const drafts = () =>
      page.evaluate(
        () =>
          Object.keys(sessionStorage).filter((key) =>
            key.startsWith("caley-invoice-draft:"),
          ).length,
      );
    await expect.poll(drafts).toBe(1);

    await page.getByRole("button", { name: "Account menu" }).first().click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page.getByText("You're still signed in")).toBeVisible();
    await expect(page).toHaveURL(/\/invoices\/new$/);
    expect(await drafts()).toBe(1);
  });
}
