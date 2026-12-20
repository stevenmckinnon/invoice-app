import {
  AlertCircleIcon,
  CancelCircleIcon,
  CheckmarkCircle02Icon,
  FileEditIcon,
  SentIcon,
} from "@hugeicons/core-free-icons";

import type { InvoiceStatus } from "./invoice-lifecycle";
import type { IconSvgElement } from "@hugeicons/react";


interface InvoiceStatusConfig {
  value: InvoiceStatus;
  label: string;
  /** The status mark: a small dot (hollow for draft, a dash for void). Size
   *  it where it's used; the shape and colour come from here */
  dotClass: string;
  /** Colour of the status word beside the mark (InvoiceStatusBadge) */
  badgeClass: string;
  /** Leading icon for list rows */
  icon: IconSvgElement;
  /** Square behind a row icon. Neutral: the design says status with the
   *  mark and the word, so colour isn't spent on tiles */
  tileClass: string;
}

const TILE = "bg-muted text-foreground-2";

/**
 * Single source of truth for invoice status display: every mark, word and
 * select option derives from this so the colour language stays consistent.
 * Draft is hollow, sent is the accent, paid green, overdue red with a halo,
 * void a dash in the meta colour.
 */
export const INVOICE_STATUSES: (InvoiceStatusConfig & {
  value: Exclude<InvoiceStatus, "void">;
})[] = [
  {
    value: "draft",
    label: "Draft",
    dotClass: "rounded-full bg-transparent inset-ring-[1.5px] inset-ring-muted-foreground",
    badgeClass: "text-foreground-2",
    icon: FileEditIcon,
    tileClass: TILE,
  },
  {
    value: "sent",
    label: "Sent",
    dotClass: "rounded-full bg-primary",
    badgeClass: "text-foreground-2",
    icon: SentIcon,
    tileClass: TILE,
  },
  {
    value: "paid",
    label: "Paid",
    dotClass: "rounded-full bg-success",
    badgeClass: "text-foreground-2",
    icon: CheckmarkCircle02Icon,
    tileClass: TILE,
  },
  {
    value: "overdue",
    label: "Overdue",
    dotClass: "rounded-full bg-destructive ring-[3px] ring-destructive-tint",
    badgeClass: "text-destructive",
    icon: AlertCircleIcon,
    tileClass: TILE,
  },
];

/**
 * Kept apart from the list above, which is what you can choose and what the
 * dashboards count: voiding is its own confirmed action, and void isn't owed.
 */
export const VOID_STATUS: InvoiceStatusConfig = {
  value: "void",
  label: "Void",
  // A dash, not a dot: void is the absence of a status. `!h-[1.5px]` beats
  // the square size a caller gives the dot
  dotClass: "!h-[1.5px] rounded-[1px] bg-muted-foreground",
  badgeClass: "text-muted-foreground",
  icon: CancelCircleIcon,
  tileClass: TILE,
};

export const getInvoiceStatusConfig = (status: string): InvoiceStatusConfig =>
  [...INVOICE_STATUSES, VOID_STATUS].find((s) => s.value === status) ?? {
    value: "draft",
    label: status,
    dotClass: INVOICE_STATUSES[0].dotClass,
    badgeClass: INVOICE_STATUSES[0].badgeClass,
    icon: FileEditIcon,
    tileClass: TILE,
  };
