import { expect, type Locator, type Page, test } from "@playwright/test";

/**
 * Confirming a pencil into a draft invoice from the Diary. The seed pencils
 * three jobs a few weeks ahead of today: "Riverside Sessions (Series 2)" on
 * its own, and "Triplemania 35" with "Raw Glasgow" clashing behind it. This
 * spec confirms the first and only looks at the other two.
 *
 * Everything is read from the list under "Coming up". The month calendar is
 * a picture, hidden from assistive technology, and says nothing extra.
 */
const JOB = "Riverside Sessions (Series 2)";
const CLIENT = "Mallard Productions";

const comingUp = (page: Page) =>
  page.getByRole("region", { name: "Coming up" });

/**
 * One job's row in the list: the innermost block holding both its name and
 * its action (Confirm for a pencil, Open for a confirmed job). The rows have
 * no role of their own, so they are found by what they say. The actions
 * that go somewhere are links dressed as buttons, and say they are buttons.
 */
const jobRow = (page: Page, job: string): Locator =>
  comingUp(page)
    .locator("div")
    .filter({ has: page.getByText(job, { exact: true }) })
    .filter({ has: page.getByRole("button") })
    .last();

const openDiary = async (page: Page) => {
  await page.goto("/invoices/diary");
  await expect(
    page.getByRole("heading", { level: 1, name: "Diary" }),
  ).toBeVisible();
  await expect(comingUp(page).getByText(JOB, { exact: true })).toBeVisible();
};

/** The two the spec must not touch: both pencils, the clash shown on each */
const expectTheClashUntouched = async (page: Page) => {
  const triplemania = jobRow(page, "Triplemania 35");
  await expect(triplemania).toContainText("1st pencil");
  await expect(triplemania).toContainText("Clashes with Raw Glasgow");
  await expect(
    triplemania.getByRole("button", { name: "Confirm" }),
  ).toBeVisible();

  const raw = jobRow(page, "Raw Glasgow");
  await expect(raw).toContainText("2nd pencil");
  await expect(raw).toContainText("Clashes with Triplemania 35");
  await expect(raw.getByRole("button", { name: "Confirm" })).toBeVisible();
};

/**
 * The dates painted as work days in the editor's calendar, by their labels
 * ("Sunday 17 January: work day"). The pencil's dates are set from
 * today, so they can run over a month end. The grid shows whole weeks, so a
 * date can appear under both months: they are gathered as a set.
 */
const paintedWorkDays = async (page: Page) => {
  const days = page
    .getByRole("group", { name: "Calendar days" })
    .getByRole("button", { name: /: work day/ });
  const labels = async () =>
    (await days.all()).map((day) => day.getAttribute("aria-label"));

  await expect(days.first()).toBeVisible();
  const seen = new Set(await Promise.all(await labels()));
  if (seen.size < 3) {
    await page
      .getByRole("region", { name: "Days" })
      .getByRole("button", { name: "Next month" })
      .click();
    await expect(days.first()).toBeVisible();
    for (const label of await Promise.all(await labels())) seen.add(label);
  }
  return seen;
};

test("a pencil is confirmed into a draft invoice", async ({ page }) => {
  await openDiary(page);
  const pencil = jobRow(page, JOB);
  await expect(pencil).toContainText("1st pencil");
  await expect(pencil).toContainText(CLIENT);
  await expect(pencil).toContainText("3 days");
  await expectTheClashUntouched(page);

  await pencil.getByRole("button", { name: "Confirm" }).click();

  // The editor, started from the pencil: client, job and dates already there
  await expect(page).toHaveURL(/\/invoices\/new\?hold=[^&]+$/);
  await expect(
    page.getByRole("region", { name: "Client and job" }).getByRole("combobox"),
  ).toHaveText(CLIENT);
  await expect(page.getByRole("textbox", { name: /^Job/ })).toHaveValue(JOB);
  expect((await paintedWorkDays(page)).size).toBe(3);

  // The invoice being built bills those three and no more…
  const preview = page.getByRole("article", { name: /^Invoice / });
  await expect(
    preview.getByRole("row", { name: /^Work days 3 / }).first(),
  ).toBeVisible();
  // …and has its number, which the editor won't create without
  await expect(preview).toHaveAccessibleName(/^Invoice INV-\d+/);
  await page.getByRole("button", { name: "Create invoice" }).click();

  await expect(page).toHaveURL(/\/invoices\/(?!new)[^/?]+$/);
  await expect(
    page.getByRole("heading", { level: 1, name: JOB, exact: true }),
  ).toBeVisible();

  // Back on the Diary it is a confirmed job: it opens its invoice, and
  // nothing on its row would confirm it again
  await openDiary(page);
  const confirmed = jobRow(page, JOB);
  await expect(
    confirmed.getByRole("button", { name: /^Open INV-\d+/ }),
  ).toBeVisible();
  await expect(confirmed).not.toContainText("pencil");
  await expect(confirmed.getByRole("button", { name: "Confirm" })).toHaveCount(
    0,
  );
  // …and that is its only action: no Edit, no Release
  await expect(confirmed.getByRole("button")).toHaveCount(1);
  await expect(
    comingUp(page).getByRole("button", { name: "Confirm" }),
  ).toHaveCount(2);

  await expectTheClashUntouched(page);
});
