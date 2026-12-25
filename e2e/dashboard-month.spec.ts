import { expect, test } from "@playwright/test";

/**
 * "This month" is the calendar month. In April it runs across two tax years,
 * and an invoice dated 1 to 5 April counts in it like any other.
 */
test("this month in April counts the days before the new tax year", async ({
  page,
}) => {
  await page.clock.setFixedTime("2027-04-10T12:00:00Z");
  const invoice = (number: string, date: string, totalAmount: string) => ({
    id: number,
    invoiceNumber: number,
    invoiceDate: `${date}T00:00:00.000Z`,
    showName: `Job ${number}`,
    fullName: "Dev",
    clientName: "Mallard Productions",
    totalAmount,
    currency: "GBP",
    status: "sent",
    paidAt: null,
    createdAt: `${date}T00:00:00.000Z`,
    days: [],
  });
  await page.route("**/api/invoices", (route) =>
    route.fulfill({
      json: [
        invoice("INV-9201", "2027-04-03", "1000"),
        invoice("INV-9202", "2027-04-08", "500"),
      ],
    }),
  );
  await page.goto("/dashboard");
  const month = page.locator("section", {
    has: page.getByRole("heading", { name: "This month", exact: true }),
  });
  await expect(month.last()).toContainText("April 2027");
  await expect(month.last()).toContainText("£1,500.00");
  await expect(month.last()).toContainText("Invoices created2");
});
