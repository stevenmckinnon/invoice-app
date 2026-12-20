import Link from "next/link";

import { cn } from "@/lib/utils";

/**
 * List or Diary: two views of the same work, so they share the Invoices nav
 * item rather than adding a fifth (it doesn't fit at 375px). Links, not tabs,
 * so each view has its own address and the back button works. Drawn as the
 * design's segmented control: a recessed track, the current view raised.
 */
export const InvoicesViewSwitch = ({
  current,
  className,
}: {
  current: "list" | "diary";
  className?: string;
}) => (
  <nav
    aria-label="Invoices view"
    className={cn(
      "bg-muted inset-ring-border flex w-fit gap-0.5 rounded-[10px] p-[3px] inset-ring",
      className,
    )}
  >
    {(
      [
        { id: "list", label: "List", href: "/invoices" },
        { id: "diary", label: "Diary", href: "/invoices/diary" },
      ] as const
    ).map((view) => (
      <Link
        key={view.id}
        href={view.href}
        aria-current={current === view.id ? "page" : undefined}
        className={cn(
          // 38px on a phone, so the track makes a 44px target; 30px beside
          // the 36px buttons from md
          "focus-visible:ring-ring rounded-control inline-flex h-[38px] min-w-[72px] items-center justify-center px-3.5 text-[0.9375rem] font-medium transition-[color,background-color,box-shadow] duration-120 outline-none focus-visible:ring-2 motion-reduce:transition-none md:h-[30px] md:min-w-0 md:text-sm",
          current === view.id
            ? "bg-card dark:bg-tile text-foreground shadow-raised"
            : "text-foreground-2 hover:text-foreground",
        )}
      >
        {view.label}
      </Link>
    ))}
  </nav>
);
