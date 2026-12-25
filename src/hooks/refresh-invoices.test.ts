/**
 * Queries are kept for five minutes, so a change to an invoice has to say
 * which of them it made stale.
 */
import { QueryClient } from "@tanstack/react-query";
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { refreshInvoices } from "@/hooks/refresh-invoices";

const stale = (ids: string[]) => {
  const client = new QueryClient();
  const keys = [
    ["holds"],
    ["invoices"],
    ["invoice", "new"],
    ["invoice", "original"],
    ["invoice", "another"],
    ["clients"],
  ];
  for (const key of keys) client.setQueryData(key, {});
  refreshInvoices(client, ids);
  return keys
    .filter((key) => client.getQueryState(key)?.isInvalidated)
    .map((key) => key.join("/"));
};

describe("refreshInvoices", () => {
  it("refreshes the list, the invoices named, and the Diary that quotes them", () => {
    assert.deepEqual(stale(["new", "original"]), [
      "holds",
      "invoices",
      "invoice/new",
      "invoice/original",
    ]);
  });
});
