import { useEffect } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

export type Profile = {
  id: string;
  name: string | null;
  firstName: string | null;
  lastName: string | null;
  email: string;
  fullName: string | null;
  image: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
  dateOfBirth: string | null;
  iban: string | null;
  swiftBic: string | null;
  accountNumber: string | null;
  sortCode: string | null;
  bankAddress: string | null;
  currency: string | null;
};

export type UpdateProfileInput = Partial<Omit<Profile, "id" | "image">> & {
  name?: string;
  fullName?: string;
};

export const fetchProfile = async (): Promise<Profile> => {
  const res = await fetch("/api/profile");
  if (!res.ok) {
    throw new Error("Failed to fetch profile");
  }
  return res.json();
};

/**
 * `fresh` reads it again whenever the window regains focus. The invoice editor
 * wants that: if you fix a missing detail in another tab, coming back should
 * clear the notice without a reload.
 */
export const useProfile = ({ fresh = false }: { fresh?: boolean } = {}) => {
  const query = useQuery({
    queryKey: ["profile"],
    queryFn: fetchProfile,
    ...(fresh && { refetchOnWindowFocus: true, staleTime: 0 }),
  });
  // React Query's focus refetch listens only for `visibilitychange`, which a
  // second window side by side never fires: the window's `focus` does
  const { refetch } = query;
  useEffect(() => {
    if (!fresh) return;
    const onFocus = () => void refetch();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [fresh, refetch]);
  return query;
};

export const useUpdateProfile = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: UpdateProfileInput): Promise<Profile> => {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Request failed" }));
        throw new Error(err.error ?? "Failed to update profile");
      }

      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Your details are saved", {
        description: "New invoices will use them.",
      });
    },
    onError: (error: Error) => {
      toast.error("Couldn't save your details", {
        description: error.message || "Try again in a moment.",
      });
    },
  });
};
