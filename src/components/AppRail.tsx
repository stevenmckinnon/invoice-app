"use client";
import { Add01Icon, SidebarLeftIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";

import { useChatSessionOptional } from "@/components/ai/ChatProvider";
import CaleyLogo from "@/components/CaleyLogo";
import { navItems } from "@/components/MobileBottomNav";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { UserMenu } from "@/components/UserMenu";
import { useClients } from "@/hooks/use-clients";
import { useInvoices } from "@/hooks/use-invoices";
import { usePrefetchAppData } from "@/hooks/use-prefetch";
import { useRailExpanded } from "@/hooks/use-rail-expanded";
import { useSession } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

import {
  ThemeToggleButton,
  useThemeTransition,
} from "./ui/shadcn-io/theme-toggle-button";

const NEW_INVOICE_HREF = "/invoices/new";

/** Icon tile when collapsed, full-width labelled row when expanded */
const RAIL_ACTION =
  "text-foreground-2 hover:bg-foreground/5 hover:text-foreground rail-expanded:w-full rail-expanded:justify-start rail-expanded:gap-2.5 rail-expanded:px-2.5 rounded-control";

/** A nav row: quiet until chosen, then a raised surface with an accent icon */
const NAV_ROW =
  "focus-visible:ring-ring rail-expanded:w-full rail-expanded:justify-start rail-expanded:gap-2.5 rail-expanded:px-2.5 relative flex size-10 items-center justify-center rounded-control text-sm font-medium transition-colors duration-120 outline-none focus-visible:ring-2";
const RAIL_LABEL = "rail-expanded:inline hidden whitespace-nowrap";

/**
 * Desktop navigation: a rail straight on the canvas, beside the page (see
 * ConditionalLayout). Dashboard, Invoices, Clients and Assistant, in the
 * bottom bar's order (navItems); the Assistant opens the docked chat
 * drawer here rather than leaving the page. Collapsed, icons carry no
 * captions, so every control has a tooltip and an accessible name.
 *
 * From lg up it can expand into a labelled sidebar. That switch is the
 * `rail-expanded:` CSS variant rather than conditional JSX, and icons keep the
 * same x-offset in both widths so nothing jumps sideways on toggle.
 *
 * Below `md` the AppHeader + MobileBottomNav pair takes over.
 */
export const AppRail = () => {
  const { data: session, isPending } = useSession();
  // The resolved theme, not the setting: on "system" the setting says
  // nothing about what's on screen, so the button would name the wrong one
  const { resolvedTheme, setTheme } = useTheme();
  const pathname = usePathname();
  const { startTransition } = useThemeTransition();
  const { prefetchInvoices, prefetchClients } = usePrefetchAppData();
  const chatSession = useChatSessionOptional();
  const { expanded, toggle } = useRailExpanded();
  const reduceMotion = useReducedMotion();
  const { data: invoices } = useInvoices();
  const { data: clients } = useClients();

  const countByHref: Record<string, number | undefined> = {
    // Void invoices stay on record but aren't counted, as in the list
    "/invoices": invoices?.filter((inv) => inv.status !== "void").length,
    "/clients": clients?.length,
  };

  const prefetchByHref: Record<string, () => void> = {
    "/dashboard": prefetchInvoices,
    "/invoices": prefetchInvoices,
    "/clients": prefetchClients,
  };

  const isCreatingInvoice = pathname === NEW_INVOICE_HREF;

  const handleThemeToggle = () => {
    startTransition(() => {
      setTheme(resolvedTheme === "dark" ? "light" : "dark");
    });
  };

  // px-4 + items-start (not items-center) keeps every icon at the same x in
  // both widths, so the width transition only ever reveals labels
  return (
    <aside className="rail-expanded:w-56 rail-expanded:items-stretch fixed inset-y-0 left-[env(safe-area-inset-left)] z-40 hidden w-18 flex-col items-start gap-5 overflow-x-clip px-4 pt-5 pb-4 transition-[width] duration-200 ease-out motion-reduce:transition-none md:flex">
      <Link
        href="/dashboard"
        aria-label="Caley, go to dashboard"
        className="rail-expanded:w-auto rail-expanded:justify-start rail-expanded:px-2 focus-visible:ring-ring flex size-10 items-center justify-center gap-2.5 rounded-control outline-none focus-visible:ring-2"
      >
        <CaleyLogo className="size-6.5" />
        <span className="rail-expanded:inline hidden text-[1.0625rem] font-semibold tracking-[-0.015em] whitespace-nowrap">
          Caley
        </span>
      </Link>

      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="default"
              size="icon-lg"
              nativeButton={false}
              aria-label="New invoice"
              aria-current={isCreatingInvoice ? "page" : undefined}
              className="rail-expanded:w-full rail-expanded:justify-start rail-expanded:gap-2.5 rail-expanded:px-2.5"
              render={<Link href={NEW_INVOICE_HREF} />}
            />
          }
        >
          <HugeiconsIcon icon={Add01Icon} className="size-5" />
          <span className="rail-expanded:inline hidden whitespace-nowrap">
            New invoice
          </span>
        </TooltipTrigger>
        {/* Tooltips only stand in for the labels the collapsed rail lacks */}
        <TooltipContent
          side="right"
          sideOffset={10}
          className="rail-expanded:hidden"
        >
          New invoice
        </TooltipContent>
      </Tooltip>

      <nav aria-label="Main" className="rail-expanded:w-full">
        <LayoutGroup>
          <ul className="rail-expanded:items-stretch m-0 flex list-none flex-col items-start gap-0.5 p-0">
            {navItems.map((item) => {
              // The New invoice button above owns /invoices/new
              const isActive = item.isActive(pathname) && !isCreatingInvoice;
              // The Assistant opens the drawer, unless this is its own page
              const opensDrawer =
                item.assistant && chatSession && pathname !== "/chat";
              const pressed = opensDrawer && chatSession.open;
              const chosen = isActive || pressed;

              const contents = (
                <>
                  {/* Chosen is a raised surface on the canvas */}
                  {chosen && (
                    <motion.span
                      layoutId="rail-nav-pill"
                      className="bg-card dark:bg-tile shadow-raised absolute inset-0 rounded-control"
                      transition={
                        reduceMotion
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 500, damping: 30 }
                      }
                    />
                  )}
                  <HugeiconsIcon
                    icon={item.icon}
                    aria-hidden="true"
                    className={cn(
                      "relative z-10 size-[18px]",
                      chosen && "text-primary",
                    )}
                  />
                  <span className="rail-expanded:inline relative z-10 hidden whitespace-nowrap">
                    {item.label}
                  </span>
                  {countByHref[item.href] !== undefined && (
                    <span className="text-muted-foreground rail-expanded:inline text-caption relative z-10 ml-auto hidden tabular-nums">
                      {countByHref[item.href]}
                    </span>
                  )}
                </>
              );
              const rowClass = cn(
                NAV_ROW,
                chosen
                  ? "text-foreground"
                  : "text-foreground-2 hover:bg-foreground/5 hover:text-foreground",
              );

              return (
                <li key={item.href}>
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        opensDrawer ? (
                          <button
                            type="button"
                            onClick={() => chatSession.setOpen(!chatSession.open)}
                            aria-label={item.label}
                            aria-pressed={chatSession.open}
                            className={rowClass}
                          />
                        ) : (
                          <Link
                            href={item.href}
                            onMouseEnter={prefetchByHref[item.href]}
                            onFocus={prefetchByHref[item.href]}
                            aria-label={item.label}
                            aria-current={isActive ? "page" : undefined}
                            className={rowClass}
                          />
                        )
                      }
                    >
                      {contents}
                    </TooltipTrigger>
                    <TooltipContent
                      side="right"
                      sideOffset={10}
                      className="rail-expanded:hidden"
                    >
                      {item.label}
                    </TooltipContent>
                  </Tooltip>
                </li>
              );
            })}
          </ul>
        </LayoutGroup>
      </nav>

      {/* A column in both widths: a control that changed position on toggle
          would move the collapse button out from under the cursor */}
      <div className="rail-expanded:items-stretch mt-auto flex flex-col items-start gap-1">
        {!isPending && (
          <ThemeToggleButton
            size="icon"
            theme={resolvedTheme === "dark" ? "dark" : "light"}
            onClick={handleThemeToggle}
            variant="circle-blur"
            start="bottom-left"
            showLabel
            // The component only renders its label unconditionally, so the
            // collapsed rail hides it from here
            className={cn(
              RAIL_ACTION,
              "rail-expanded:[&>span:last-child]:inline size-10 gap-0 [&>span:last-child]:hidden",
            )}
          />
        )}

        {/* Below lg the rail is always icons, so there is nothing to toggle */}
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-lg"
                onClick={toggle}
                aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
                aria-expanded={expanded}
                className={cn(RAIL_ACTION, "hidden lg:inline-flex")}
              />
            }
          >
            <HugeiconsIcon icon={SidebarLeftIcon} className="size-5" />
            <span className={RAIL_LABEL}>Collapse</span>
          </TooltipTrigger>
          <TooltipContent
            side="right"
            sideOffset={10}
            className="rail-expanded:hidden"
          >
            {expanded ? "Collapse sidebar" : "Expand sidebar"}
          </TooltipContent>
        </Tooltip>

        {!isPending && session && (
          <UserMenu
            user={session.user}
            variant="rail"
            side="top"
            align="start"
          />
        )}
      </div>
    </aside>
  );
};
