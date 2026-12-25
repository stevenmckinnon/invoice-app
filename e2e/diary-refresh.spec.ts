import { expect, type Page, test } from "@playwright/test";

import { answerChat, toolReply } from "./chat";

/**
 * The Diary keeps up with changes made elsewhere while it's already loaded:
 * an invoice deleted on its own page, a pencil released by the assistant.
 * The spec moves by links, since a reload would fetch everything afresh. It
 * makes its own pencil, months clear of the seeded ones.
 */
const jobRow = (page: Page, job: string) =>
  page
    .getByRole("region", { name: "Coming up" })
    .getByRole("listitem")
    .filter({ has: page.getByText(job, { exact: true }) });

const dayFromNow = (days: number) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

/** A pencil of the spec's own; each test takes a date to itself */
const makePencil = async (page: Page, date: string) => {
  const job = `E2E diary ${date} ${Date.now()}`;
  const clients = await (await page.request.get("/api/clients")).json();
  const clientId = clients.find(
    (c: { name: string }) => c.name === "Mallard Productions",
  ).id as string;
  const made = await page.request.post("/api/holds", {
    data: { clientId, showName: job, dates: [date], rank: 1 },
  });
  expect(made.ok(), await made.text()).toBe(true);
  return { job, clientId, holdId: (await made.json()).id as string };
};

test("a loaded Diary shows a pencil again when its draft is deleted", async ({
  page,
}) => {
  const date = dayFromNow(150);
  const { job, clientId, holdId } = await makePencil(page, date);
  const { invoiceNumber } = await (
    await page.request.get("/api/invoices/next-number")
  ).json();
  const confirmed = await page.request.post("/api/invoices", {
    data: {
      invoiceNumber,
      invoiceDate: date,
      showName: job,
      fullName: "Dev",
      email: "dev@caley.test",
      addressLine1: "1 Street",
      city: "Glasgow",
      postalCode: "G1 1AA",
      country: "United Kingdom",
      iban: "GB00TEST0000000000000",
      swiftBic: "TESTGB2L",
      clientId,
      holdId,
      days: [{ date, type: "work" }],
      customExpenseEntries: [],
    },
  });
  expect(confirmed.ok(), await confirmed.text()).toBe(true);

  await page.goto("/invoices/diary");
  await jobRow(page, job).getByRole("link", { name: /^Open INV-/ }).click();
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete invoice" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: /Delete/ })
    .click();
  await expect(page).toHaveURL(/\/invoices$/);
  await page.getByRole("link", { name: "Diary", exact: true }).click();
  await expect(jobRow(page, job)).toContainText("1st pencil");
});

test("a loaded Diary drops a pencil the assistant releases", async ({
  page,
}) => {
  const { job, holdId } = await makePencil(page, dayFromNow(160));
  await page.goto("/invoices/diary");
  await expect(jobRow(page, job)).toContainText("1st pencil");

  // Released as its tool does it: straight to the database
  await answerChat(page, async () => {
    const released = await page.request.delete(`/api/holds/${holdId}`);
    expect(released.ok()).toBe(true);
    return toolReply("releasePencil", { success: true, released: job });
  });
  await page.getByRole("button", { name: "Assistant", exact: true }).click();
  const box = page.getByRole("textbox", { name: "Ask the assistant" });
  await box.fill("Release it");
  await box.press("Enter");
  await expect(page.getByText(`Released: ${job}`)).toBeVisible();
  await expect(jobRow(page, job)).toHaveCount(0);
});
