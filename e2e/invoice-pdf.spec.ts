import { expect, test } from "@playwright/test";

import { openInvoice } from "./invoice-list";

/**
 * The PDF route serving a real document from the running app, and the
 * preview opening on it. INV-2607 ("Triplemania 34") is the seed's invoice
 * built from days. Nothing here writes: the spec only reads and looks, and
 * what the PDF says is left to the unit tests.
 */
const INVOICE = "INV-2607";
const JOB = "Triplemania 34";

const pdfRoute = (id: string) => `/api/invoices/${id}/pdf`;

test("the PDF route serves a PDF to the signed-in user", async ({ page }) => {
  const id = await openInvoice(page, INVOICE, JOB);

  const response = await page.request.get(pdfRoute(id));

  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/pdf");
  const body = await response.body();
  expect(body.subarray(0, 4).toString("latin1")).toBe("%PDF");
  expect(body.byteLength).toBeGreaterThan(10_000);
});

test("the PDF route refuses a request with no session", async ({
  page,
  browser,
}) => {
  const id = await openInvoice(page, INVOICE, JOB);

  // A fresh context with nothing saved: no cookie goes with the request
  const signedOut = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  });
  try {
    const response = await signedOut.request.get(pdfRoute(id), {
      maxRedirects: 0,
    });

    // 401 today; a redirect to sign in would be as good. Never the document
    expect([401, 302, 303, 307, 308]).toContain(response.status());
    expect(response.headers()["content-type"] ?? "").not.toContain(
      "application/pdf",
    );
    expect((await response.body()).subarray(0, 4).toString("latin1")).not.toBe(
      "%PDF",
    );
  } finally {
    await signedOut.close();
  }
});

test("the preview opens on the invoice's PDF", async ({ page }) => {
  const id = await openInvoice(page, INVOICE, JOB);
  const status = page.getByRole("combobox", { name: "Status" });
  await expect(status).toHaveText("Sent");

  await page.getByRole("button", { name: "View PDF" }).click();

  const dialog = page.getByRole("dialog", { name: new RegExp(INVOICE) });
  await expect(dialog).toBeVisible();
  const frame = dialog.getByTitle(`Invoice ${INVOICE}`);
  await expect(frame).toBeVisible();
  const address = new URL((await frame.getAttribute("src"))!, page.url());
  expect(address.pathname).toBe(pdfRoute(id));

  // Looking at it changed nothing
  // The dialog's corner X and its footer button are both named Close
  await dialog.getByRole("button", { name: "Close" }).first().click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(status).toHaveText("Sent");
});
