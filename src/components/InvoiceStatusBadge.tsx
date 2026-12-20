import { getInvoiceStatusConfig } from "@/lib/invoice-status";
import { cn } from "@/lib/utils";

interface InvoiceStatusBadgeProps {
  status: string;
  className?: string;
}

/**
 * An invoice's status as a small mark and a word, not a tinted pill: draft
 * hollow, sent the accent, paid green, overdue red, void a dash. The word is
 * the accessible text; the mark is decoration.
 */
export const InvoiceStatusBadge = ({
  status,
  className,
}: InvoiceStatusBadgeProps) => {
  const config = getInvoiceStatusConfig(status);

  return (
    <span
      className={cn(
        "text-label inline-flex items-center gap-[7px] font-medium whitespace-nowrap",
        config.badgeClass,
        className,
      )}
    >
      <span
        className={cn("size-[7px] shrink-0", config.dotClass)}
        aria-hidden="true"
      />
      {config.label}
    </span>
  );
};
