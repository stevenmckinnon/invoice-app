import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type { BillableDay, InvoiceTerms } from "@/lib/billing";
import type { StoredDay } from "@/lib/day-strip";
import type { InvoiceStatus } from "@/lib/invoice-lifecycle";
import { undoStatus } from "@/lib/invoice-list";
import { getInvoiceStatusConfig } from "@/lib/invoice-status";

export type Invoice = {
  id: string;
  invoiceNumber: string;
  invoiceDate: Date | string;
  showName: string;
  fullName: string;
  clientName: string | null;
  totalAmount: number;
  currency: string;
  status: string;
  /** When it was marked paid; null if it isn't, or was paid before this was recorded */
  paidAt: Date | string | null;
  createdAt: Date | string;
  /** The job's dated days, in date order (yyyy-mm-dd). Empty on count-based invoices. */
  days: StoredDay[];
};

// Prisma Decimal columns serialize to JSON as strings ("1732.5"), not numbers.
// Coerce them here so the declared `number` types above are actually true and
// `===`, Math.max, .toFixed() and sorting behave downstream.
const toNumber = (value: unknown): number => Number(value ?? 0);

const normalizeInvoice = (invoice: Invoice): Invoice => ({
  ...invoice,
  totalAmount: toNumber(invoice.totalAmount),
  // A date column arrives as an ISO timestamp at midnight UTC; keep the day
  days: (invoice.days ?? []).map((day) => ({
    ...day,
    date: String(day.date).slice(0, 10),
    overtimeHours:
      day.overtimeHours == null ? null : toNumber(day.overtimeHours),
  })),
});

const normalizeInvoiceWithRelations = (
  invoice: InvoiceWithRelations,
): InvoiceWithRelations => ({
  ...invoice,
  regularRate: toNumber(invoice.regularRate),
  overtimeRate: toNumber(invoice.overtimeRate),
  perDiemRate: toNumber(invoice.perDiemRate),
  travelDayRate: toNumber(invoice.travelDayRate),
  subtotalLabor: toNumber(invoice.subtotalLabor),
  subtotalPerDiem: toNumber(invoice.subtotalPerDiem),
  subtotalTravel: toNumber(invoice.subtotalTravel),
  totalAmount: toNumber(invoice.totalAmount),
  items: invoice.items.map((item) => ({
    ...item,
    unitPrice: toNumber(item.unitPrice),
    cost: toNumber(item.cost),
  })),
  overtimeEntries: invoice.overtimeEntries.map((entry) => ({
    ...entry,
    hours: toNumber(entry.hours),
  })),
  customExpenseEntries: invoice.customExpenseEntries.map((entry) => ({
    ...entry,
    unitPrice: toNumber(entry.unitPrice),
    cost: toNumber(entry.cost),
  })),
  // A date column arrives as an ISO timestamp at midnight UTC; the day is
  // all that's meant, so keep just yyyy-mm-dd
  days: (invoice.days ?? []).map((day) => ({
    ...day,
    date: String(day.date).slice(0, 10),
    overtimeHours:
      day.overtimeHours == null ? null : toNumber(day.overtimeHours),
  })),
  terms: invoice.terms ?? null,
});

export const fetchInvoices = async (): Promise<Invoice[]> => {
  const res = await fetch("/api/invoices");
  if (!res.ok) {
    throw new Error("Failed to fetch invoices");
  }
  const data: Invoice[] = await res.json();
  return data.map(normalizeInvoice);
};

export const useInvoices = () => {
  return useQuery({
    queryKey: ["invoices"],
    queryFn: fetchInvoices,
  });
};

// Fetch single invoice with relations
export type InvoiceWithRelations = {
  id: string;
  invoiceNumber: string;
  invoiceDate: Date | string;
  showName: string;
  fullName: string;
  email: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string | null;
  postalCode: string;
  country: string;
  clientId: string | null;
  clientName: string | null;
  clientAddress1: string | null;
  clientAddress2: string | null;
  clientCity: string | null;
  clientState: string | null;
  clientPostalCode: string | null;
  clientCountry: string | null;
  attentionTo: string | null;
  iban: string;
  swiftBic: string;
  accountNumber: string | null;
  sortCode: string | null;
  bankAddress: string | null;
  dateOfBirth: Date | string | null;
  currency: string;
  regularHours: number;
  overtimeHours: number;
  regularRate: number;
  overtimeRate: number;
  perDiemDays: number;
  perDiemRate: number;
  travelDays: number;
  travelDayRate: number;
  subtotalLabor: number;
  subtotalPerDiem: number;
  subtotalTravel: number;
  totalAmount: number;
  status: string;
  /** When it was marked paid; null if it isn't, or was paid before this was recorded */
  paidAt: Date | string | null;
  notes: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  userId: string;
  /** The invoice this one replaces */
  corrects?: { id: string; invoiceNumber: string } | null;
  /** The invoices that replaced this one, newest first */
  corrections?: Array<{ id: string; invoiceNumber: string; status: string }>;
  items: Array<{
    id: string;
    description: string;
    quantity: number;
    unitPrice: number;
    cost: number;
    invoiceId: string;
    createdAt: Date | string;
    updatedAt: Date | string;
  }>;
  overtimeEntries: Array<{
    id: string;
    date: Date | string;
    hours: number;
    rateType: string;
    description: string | null;
    invoiceId: string;
    createdAt: Date | string;
    updatedAt: Date | string;
  }>;
  customExpenseEntries: Array<{
    id: string;
    description: string;
    quantity: number;
    unitPrice: number;
    cost: number;
    invoiceId: string;
    createdAt: Date | string;
    updatedAt: Date | string;
  }>;
  /** The job's dated days, in date order. Empty on count-based invoices. */
  days: Array<StoredDay & { id: string }>;
  /** The terms its days were priced under; null on count-based invoices */
  terms: InvoiceTerms | null;
};

/** Carries the response status, so a 404 can be told from a failure worth retrying */
export class InvoiceLoadError extends Error {
  constructor(readonly status: number) {
    super(status === 404 ? "Invoice not found" : "Failed to fetch invoice");
  }
}

const fetchInvoice = async (id: string): Promise<InvoiceWithRelations> => {
  const res = await fetch(`/api/invoices/${id}`);
  if (!res.ok) throw new InvoiceLoadError(res.status);
  return normalizeInvoiceWithRelations(await res.json());
};

export const useInvoice = (id: string | undefined) => {
  return useQuery({
    queryKey: ["invoice", id],
    queryFn: () => fetchInvoice(id!),
    enabled: !!id,
    // Not found stays not found; anything else gets the usual one retry
    retry: (failures, error) =>
      !(error instanceof InvoiceLoadError && error.status === 404) &&
      failures < 1,
  });
};

// Types for invoice mutations
export type CreateInvoiceInput = {
  invoiceNumber: string;
  invoiceDate: string;
  showName: string;
  fullName: string;
  email: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state?: string;
  postalCode: string;
  country: string;
  clientId?: string;
  clientName?: string;
  clientAddress1?: string;
  clientAddress2?: string;
  clientCity?: string;
  clientState?: string;
  clientPostalCode?: string;
  clientCountry?: string;
  attentionTo?: string;
  iban: string;
  swiftBic: string;
  accountNumber?: string;
  sortCode?: string;
  bankAddress?: string;
  dateOfBirth?: string;
  currency?: string;
  /** The server prices these from the client's terms */
  days: BillableDay[];
  customExpenseEntries: Array<{
    id: string;
    description: string;
    quantity: number;
    unitPrice: number;
    cost: number;
  }>;
  status?: "draft" | "sent" | "paid" | "overdue";
  notes?: string;
  correctsId?: string;
  /** The pencil this invoice confirms */
  holdId?: string;
};

export type UpdateInvoiceInput = CreateInvoiceInput;

type CreateInvoiceResponse = {
  id: string;
  invoiceNumber: string;
};

type UpdateInvoiceResponse = CreateInvoiceResponse;

// Create invoice mutation
export const useCreateInvoice = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (
      data: CreateInvoiceInput,
    ): Promise<CreateInvoiceResponse> => {
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(err.error ?? "Failed to create invoice");
      }

      return res.json();
    },
    onSuccess: (data) => {
      // A confirmed pencil now links to it
      queryClient.invalidateQueries({ queryKey: ["holds"] });
      // Invalidate and refetch invoices after successful creation
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      // Also invalidate the single invoice query if it exists
      queryClient.invalidateQueries({ queryKey: ["invoice", data.id] });
      toast.success("Invoice created");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to create invoice");
    },
  });
};

// Update invoice mutation
export const useUpdateInvoice = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: UpdateInvoiceInput;
    }): Promise<UpdateInvoiceResponse> => {
      const res = await fetch(`/api/invoices/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(err.error ?? "Failed to update invoice");
      }

      return res.json();
    },
    onSuccess: (_, variables) => {
      // Invalidate and refetch invoices after successful update
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      // Also invalidate the single invoice query
      queryClient.invalidateQueries({ queryKey: ["invoice", variables.id] });
      toast.success("Invoice saved");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to update invoice");
    },
  });
};

// Delete invoice mutation
export const useDeleteInvoice = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      const res = await fetch(`/api/invoices/${id}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(err.error ?? "Failed to delete invoice");
      }
    },
    onSuccess: (_, id) => {
      // Invalidate and refetch invoices after successful deletion
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      // Remove the single invoice query from cache
      queryClient.removeQueries({ queryKey: ["invoice", id] });
      toast.success("Invoice deleted");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to delete invoice");
    },
  });
};

type StatusChange = {
  id: string;
  status: InvoiceStatus;
  /** For the toast: "INV-2607 marked as paid" */
  invoiceNumber?: string;
  /** The status it had, so the toast can offer to go back to it */
  from?: string;
};

const statusWord = (status: string) =>
  getInvoiceStatusConfig(status).label.toLowerCase();

// Update invoice status mutation
export const useUpdateInvoiceStatus = () => {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async ({
      id,
      status,
    }: StatusChange): Promise<{ id: string; status: string }> => {
      const res = await fetch(`/api/invoices/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(err.error ?? "Failed to update invoice status");
      }

      return res.json();
    },
    onSuccess: (_, variables) => {
      // Invalidate and refetch invoices after successful status update
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      // Also invalidate the single invoice query
      queryClient.invalidateQueries({ queryKey: ["invoice", variables.id] });
      const { invoiceNumber, from, status } = variables;
      const message = `${invoiceNumber ?? "Invoice"} marked as ${statusWord(status)}`;
      // Undo is itself a change, so it doesn't offer another
      const back = from ? undoStatus(from, status) : null;
      toast.success(message, {
        action: back
          ? {
              label: "Undo",
              onClick: () =>
                mutation.mutate({
                  id: variables.id,
                  status: back as InvoiceStatus,
                  invoiceNumber,
                }),
            }
          : undefined,
      });
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to update invoice status");
    },
  });

  return mutation;
};

// Notes stay editable on every invoice, including one whose billing is locked
export const useUpdateInvoiceNotes = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      notes,
    }: {
      id: string;
      notes: string;
    }): Promise<{ id: string; notes: string | null }> => {
      const res = await fetch(`/api/invoices/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(err.error ?? "Failed to save notes");
      }

      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["invoice", variables.id] });
      toast.success("Notes saved");
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to save notes");
    },
  });
};

export const useBulkUpdateInvoiceStatus = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      ids,
      status,
    }: {
      ids: string[];
      status: "draft" | "sent" | "paid" | "overdue";
    }): Promise<{ count: number }> => {
      const res = await fetch("/api/invoices", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, status }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(err.error ?? "Failed to update invoices");
      }

      return res.json();
    },
    onSuccess: ({ count }, { ids, status }) => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      for (const id of ids) {
        queryClient.invalidateQueries({ queryKey: ["invoice", id] });
      }
      toast.success(
        `${count} invoice${count !== 1 ? "s" : ""} marked as ${statusWord(status)}`,
      );
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to update invoices");
    },
  });
};
