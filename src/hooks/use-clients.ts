import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import type { Client } from "@/components/ClientSelector";
import { request } from "@/hooks/request";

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
  await request(`/api/clients/${id}`, {
    method: "DELETE",
    failure: "Failed to delete client",
  });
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
    // The form's own values: the route validates and converts them
    mutationFn: async (clientData: Record<string, unknown>) => {
      return request<Client>("/api/clients", {
        method: "POST",
        body: JSON.stringify(clientData),
        failure: "Failed to create client",
      });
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
      return request<Client>(`/api/clients/${id}`, {
        method: "PUT",
        body: JSON.stringify(input),
        failure: "Failed to update client",
      });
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
