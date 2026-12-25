import { Alert01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Spinner } from "@/components/ui/spinner";

export type StepStatus = "pending" | "active" | "done" | "error";

/** Where a tool call has got to, as the mark at the start of its line */
export const StepIcon = ({ status }: { status: StepStatus }) => (
  <span className="flex size-5 shrink-0 items-center justify-center">
    {status === "done" && (
      <HugeiconsIcon
        icon={Tick02Icon}
        strokeWidth={2}
        className="text-success size-4"
      />
    )}
    {status === "active" && (
      <Spinner
        aria-hidden
        role={undefined}
        aria-label={undefined}
        className="text-primary size-4"
      />
    )}
    {status === "pending" && (
      <span className="border-muted-foreground/40 size-3.5 rounded-full border border-dashed" />
    )}
    {status === "error" && (
      <HugeiconsIcon icon={Alert01Icon} className="text-destructive size-4" />
    )}
  </span>
);
