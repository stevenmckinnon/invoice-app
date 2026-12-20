"use client";

import { useState } from "react";

import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export const ConsentForm = () => {
  const [pending, setPending] = useState<"accept" | "deny" | null>(null);

  const answer = async (accept: boolean) => {
    setPending(accept ? "accept" : "deny");
    // The client plugin adds the signed query; the response redirects back to
    // the app that asked, so there's nothing to do on success
    const { error } = await authClient.oauth2.consent({ accept });
    if (error) {
      toast.error("Couldn't finish connecting", {
        description: error.message ?? "Try again from the app.",
      });
      setPending(null);
    }
  };

  return (
    // The decision sits in the surface's quiet foot band, Allow on the right
    // as in every other dialog
    <div className="bg-surface-sub flex flex-col-reverse gap-2 border-t px-6 py-4 sm:flex-row sm:justify-end sm:px-8">
      <Button
        variant="outline"
        className="max-sm:h-11"
        disabled={pending !== null}
        onClick={() => answer(false)}
      >
        Cancel
      </Button>
      <Button
        className="max-sm:h-11"
        disabled={pending !== null}
        onClick={() => answer(true)}
      >
        {pending === "accept" ? "Connecting…" : "Allow"}
      </Button>
    </div>
  );
};
