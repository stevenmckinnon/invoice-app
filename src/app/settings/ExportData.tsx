"use client";

import { useState } from "react";

import { Download04Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

/** The server's name for the file, else a dated one */
const filenameOf = (res: Response) => {
  const header = res.headers.get("Content-Disposition") ?? "";
  return (
    /filename="([^"]+)"/.exec(header)?.[1] ??
    `caley-export-${new Date().toISOString().slice(0, 10)}.json`
  );
};

/**
 * Downloads everything you have in Caley as JSON (`GET /api/account/export`).
 * Fetched rather than linked, so a refusal is said in a toast instead of
 * replacing the page with the server's JSON.
 */
export const ExportData = () => {
  const [busy, setBusy] = useState(false);

  const download = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/account/export");
      if (res.status === 429) {
        toast.error(
          "You've exported a few times in the last hour. Try again later.",
        );
        return;
      }
      if (!res.ok) {
        toast.error("Your data wasn't downloaded", {
          description: "Try again in a moment.",
        });
        return;
      }
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = filenameOf(res);
      document.body.append(link);
      link.click();
      link.remove();
      // Let the download start before the blob goes
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error("Your data wasn't downloaded", {
        description: "Check your connection and try again.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <Button
        variant="outline"
        className="max-sm:h-11"
        onClick={() => void download()}
        // Not disabled: that would drop keyboard focus to the page
        aria-disabled={busy || undefined}
      >
        {busy ? <Spinner /> : <HugeiconsIcon icon={Download04Icon} />}
        {busy ? "Preparing your data…" : "Export your data"}
      </Button>
    </div>
  );
};
