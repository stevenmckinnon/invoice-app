import assert from "node:assert/strict";
import { test } from "node:test";

import {
  DEMO_INVOICES,
  demoLanes,
  demoRevenue,
  demoStatBand,
} from "./demo-year";
import { assistantDraft, tourTotal } from "./walkthrough";

const pence = (n: number) => Math.round(n * 100);

test("the home page's dashboard adds up", () => {
  const band = demoStatBand;
  // Everything invoiced is either paid or still owed
  assert.equal(pence(band.paid + band.outstanding), pence(band.invoiced));
  // The bars are the same money by month
  assert.equal(
    pence(demoRevenue.reduce((n, m) => n + m, 0)),
    pence(band.invoiced),
  );
  assert.equal(
    pence(band.average * band.invoicedCount),
    pence(band.invoiced),
  );
  // Drafts are shown apart and never counted
  const draft = DEMO_INVOICES.filter((inv) => inv.status === "draft");
  assert.equal(pence(band.drafts), pence(draft[0]!.totalAmount));
  assert.equal(band.invoicedCount + draft.length, DEMO_INVOICES.length);
});

test("the dashboard's jobs are the ones the page bills elsewhere", () => {
  const byNumber = new Map(DEMO_INVOICES.map((inv) => [inv.invoiceNumber, inv]));
  assert.equal(byNumber.get("INV-2611")!.totalAmount, tourTotal);
  assert.equal(byNumber.get("INV-2610")!.totalAmount, assistantDraft.total);
});

test("every job is drawn in the year schedule", () => {
  const drawn = demoLanes.flatMap((lane) => lane.jobs.map((j) => j.invoiceNumber));
  assert.deepEqual(
    [...drawn].sort(),
    DEMO_INVOICES.map((inv) => inv.invoiceNumber).sort(),
  );
  assert.ok(demoLanes.every((lane) => lane.jobs.every((j) => j.dated)));
});
