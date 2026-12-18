import { expect, test as setup } from "@playwright/test";

import { SEED_USER, STORAGE_STATE } from "./env";

/**
 * Signs in once through the real form and saves the session, so every other
 * test starts signed in. This is also the sign-in smoke test: if the form or
 * the session cookie breaks, everything fails here first.
 */
setup("sign in as the seeded user", async ({ page }) => {
  await page.goto("/auth/signin");
  await page.getByLabel("Email").fill(SEED_USER.email);
  await page.getByLabel("Password", { exact: true }).fill(SEED_USER.password);
  await page.getByRole("button", { name: "Sign In" }).click();

  await expect(page).toHaveURL(/\/dashboard/);
  await page.context().storageState({ path: STORAGE_STATE });
});
