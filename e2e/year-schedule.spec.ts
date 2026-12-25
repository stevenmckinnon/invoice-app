import { expect, test } from "@playwright/test";

/**
 * The phone's year schedule keeps its marks when the year changes. April's
 * row is a button in a year with an April job and plain text in one without,
 * and the width the marks are laid out in is measured there.
 */
test.use({ viewport: { width: 375, height: 800 } });

test("the schedule still shows its jobs after changing year", async ({
  page,
}) => {
  const now = new Date();
  // The year before last and the one before that: both over, whatever today is
  const start = now.getUTCFullYear() - 3;
  const invoice = (number: string, date: string) => ({
    id: number,
    invoiceNumber: number,
    invoiceDate: `${date}T00:00:00.000Z`,
    showName: `Job ${number}`,
    fullName: "Dev",
    clientName: "Mallard Productions",
    totalAmount: "525",
    currency: "GBP",
    status: "sent",
    paidAt: null,
    createdAt: `${date}T00:00:00.000Z`,
    days: [{ date: `${date}T00:00:00.000Z`, type: "work", overtimeHours: null }],
  });
  await page.route("**/api/invoices", (route) =>
    route.fulfill({
      json: [
        invoice("INV-9101", `${start}-04-20`),
        invoice("INV-9102", `${start + 1}-06-15`),
      ],
    }),
  );
  await page.goto("/dashboard");

  const chooseYear = async (from: number) => {
    await page.getByRole("combobox", { name: "Tax year" }).click();
    await page
      .getByRole("option", { name: new RegExp(`^${from}/`) })
      .click();
  };
  /** The number drawn under a job's mark, not the one in its folded-up row */
  const mark = (from: number, tag: string) =>
    page
      .getByRole("list", {
        name: new RegExp(`^Tax year ${from}/.* by month$`),
      })
      .getByText(tag, { exact: true })
      .filter({ visible: true });

  await chooseYear(start);
  await expect(mark(start, "9101")).toBeVisible();
  await chooseYear(start + 1);
  await expect(mark(start + 1, "9102")).toBeVisible();
  await chooseYear(start);
  await expect(mark(start, "9101")).toBeVisible();
});
