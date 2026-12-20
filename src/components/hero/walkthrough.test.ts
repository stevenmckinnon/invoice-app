import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ASSISTANT_TAXI,
  assistantDraft,
  tourStoredTotal,
  tourSummary,
  tourTotal,
} from "./walkthrough";

// public/invoice-pdf-preview.png shows this invoice as the PDF route rendered
// it. If this total moves, render the image again from the new invoice.
test("the home page's week on tour comes to what its PDF image shows", () => {
  assert.equal(tourTotal, 3308.5);
  assert.equal(tourStoredTotal, tourTotal);
});

test("the assistant's draft adds up", () => {
  const { days, overtime, perDiems, total, withTaxi } = assistantDraft;
  // 4 work + 1 travel at £450; 2h at £67.50 + 1h at £90; 4 × £45 + 1 × £60
  assert.deepEqual([days, overtime, perDiems], [2250, 225, 240]);
  assert.equal(total, days + overtime + perDiems);
  assert.equal(withTaxi, total + ASSISTANT_TAXI);
});

test("the walkthrough bills every kind of day it describes", () => {
  const labels = tourSummary.labour.map((l) => `${l.description} ${l.qty}`);
  assert.deepEqual(labels, [
    "Travel days 2",
    "Work days 4",
    "Dark days 1",
    "Overtime at 1.5× 2",
    "Overtime at 2× 1",
  ]);
  const perDiems = tourSummary.perDiems.map((l) => `${l.description} ${l.qty}`);
  assert.deepEqual(perDiems, ["Travel days (incl. 1 dark) 3", "Work days 4"]);
});
