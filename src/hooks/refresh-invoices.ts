import type { QueryClient } from "@tanstack/react-query";

/**
 * Refetches what a change to these invoices made out of date: the list, each
 * invoice, and the Diary, whose jobs carry their invoice's number and status.
 */
export const refreshInvoices = (queryClient: QueryClient, ids: string[]) => {
  queryClient.invalidateQueries({ queryKey: ["holds"] });
  queryClient.invalidateQueries({ queryKey: ["invoices"] });
  for (const id of ids) {
    queryClient.invalidateQueries({ queryKey: ["invoice", id] });
  }
};
