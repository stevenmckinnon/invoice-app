import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type { Client } from "@/components/ClientSelector";

export const fetchClients = async (): Promise<Client[]> => {
  const res = await fetch("/api/clients");
  if (!res.ok) {
    throw new Error("Failed to fetch clients");
  }
  return res.json();
};

export const useClients = () => {
  return useQuery({
    queryKey: ["clients"],
    queryFn: fetchClients,
  });
};

const deleteClient = async (id: string): Promise<void> => {
  const res = await fetch(`/api/clients/${id}`, {
    method: "DELETE",
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Request failed" }));
    throw new Error(err.error ?? "Failed to delete client");
  }
};

export const useDeleteClient = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteClient,
    onSuccess: () => {
      // Its pencils went with it (they cascade), so the Diary is stale too
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      queryClient.invalidateQueries({ queryKey: ["holds"] });
      toast.success("Client deleted");
    },
    onError: (error: Error) => {
      toast.error("Couldn't delete the client", {
        description: error.message || "Try again in a moment.",
      });
    },
  });
};

export const useCreateClient = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (clientData: Omit<Client, "id" | "createdAt" | "updatedAt">) => {
      const res = await fetch("/api/clients", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(clientData),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(err.error ?? "Failed to create client");
      }

      return res.json() as Promise<Client>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      toast.success("Client added");
    },
    onError: (error: Error) => {
      toast.error("Couldn't add the client", {
        description: error.message || "Try again in a moment.",
      });
    },
  });
};


/**
 * Saves a client's details and rates. The cached list is updated with what
 * the server stored and then read again, so the next invoice for this client
 * prices at the new rates without a reload (the invoice editor's live total
 * comes from this cache, and must match what `POST /api/invoices` stores).
 */
export const useUpdateClient = () => {
  const queryClient = useQueryClient();

  return useMutation({
    // The form's own values: the route validates and converts them
    mutationFn: async ({
      id,
      ...input
    }: { id: string } & Record<string, unknown>) => {
      const res = await fetch(`/api/clients/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(err.error ?? "Failed to update client");
      }
      return res.json() as Promise<Client>;
    },
    onSuccess: (saved) => {
      queryClient.setQueryData<Client[]>(["clients"], (clients) =>
        clients?.map((c) => (c.id === saved.id ? { ...c, ...saved } : c)),
      );
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      // An open draft prices from its own stored terms, but its page shows
      // the client's details: read those again too
      queryClient.invalidateQueries({ queryKey: ["invoice"] });
      toast.success("Client saved");
    },
    onError: (error: Error) => {
      toast.error("Couldn't save the client", {
        description: error.message || "Try again in a moment.",
      });
    },
  });
};
