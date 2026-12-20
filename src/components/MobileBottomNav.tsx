"use client";
import {
  BubbleChatIcon,
  DashboardSquare01Icon,
  File01Icon,
  UserMultipleIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, IconSvgElement } from "@hugeicons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { usePrefetchAppData } from "@/hooks/use-prefetch";
import { useSession } from "@/lib/auth-client";
import { hapticLight } from "@/lib/haptics";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: IconSvgElement;
  isActive: (pathname: string) => boolean;
  /** The assistant: a page on a phone, the docked drawer on the rail */
  assistant?: boolean;
}

/**
 * The four destinations, in one order, shared by this bar and AppRail so the
 * two can't drift. Settings lives in the account menu: five labelled items
 * clipped at 375px. Labels match page titles, so "Dashboard" not "Home".
 */
export const navItems: NavItem[] = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: DashboardSquare01Icon,
    isActive: (pathname) => pathname === "/dashboard",
  },
  {
    href: "/invoices",
    label: "Invoices",
    icon: File01Icon,
    isActive: (pathname) => pathname.startsWith("/invoices"),
  },
  {
    href: "/clients",
    label: "Clients",
    icon: UserMultipleIcon,
    isActive: (pathname) => pathname.startsWith("/clients"),
  },
  {
    href: "/chat",
    label: "Assistant",
    icon: BubbleChatIcon,
    isActive: (pathname) => pathname === "/chat",
    assistant: true,
  },
];

/**
 * The phone's bottom bar: four equal items, icon over label. It is sticky in
 * the page's flow rather than fixed, so at the end of a page it sits below
 * the content instead of over it, and pages need no bottom spacer. It stays
 * put while scrolling (no hide-on-scroll: an in-flow bar that slid away
 * would leave a hole).
 */
export const MobileBottomNav = () => {
  const pathname = usePathname();
  const { data: session } = useSession();
  const { prefetchInvoices, prefetchClients } = usePrefetchAppData();

  // Warm the data cache as soon as a nav item is touched, before navigation
  const prefetchByHref: Record<string, () => void> = {
    "/dashboard": prefetchInvoices,
    "/invoices": prefetchInvoices,
    "/clients": prefetchClients,
  };

  if (!session?.user) {
    return null;
  }

  return (
    <nav
      aria-label="Main"
      className="bg-background/92 border-border sticky bottom-0 z-40 border-t px-[max(0.25rem,env(safe-area-inset-left))] pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] backdrop-blur-[14px] backdrop-saturate-140 md:hidden"
    >
      <ul className="m-0 grid list-none grid-cols-4 p-0">
        {navItems.map((item) => {
          const isActive = item.isActive(pathname);
          return (
            <li key={item.href} className="min-w-0">
              <Link
                href={item.href}
                onClick={() => hapticLight()}
                onTouchStart={prefetchByHref[item.href]}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "focus-visible:ring-ring flex min-h-12 flex-col items-center gap-[3px] rounded-md pt-[5px] text-[0.6875rem] font-medium transition-colors duration-120 outline-none focus-visible:ring-2",
                  isActive
                    ? "text-primary"
                    : "text-muted-foreground active:text-foreground",
                )}
              >
                <HugeiconsIcon
                  icon={item.icon}
                  aria-hidden="true"
                  className="size-[22px]"
                />
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};
