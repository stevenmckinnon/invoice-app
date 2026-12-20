"use client";

import { useEffect, useRef } from "react";

import { usePathname } from "next/navigation";

import { AiChat } from "@/components/ai/AiChat";
import { ChatProvider } from "@/components/ai/ChatProvider";
import { AppHeader } from "@/components/AppHeader";
import { AppRail } from "@/components/AppRail";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { useSession } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

/** Public pages: a signed-out visitor gets the marketing chrome on these */
const PUBLIC_PAGES = ["/privacy", "/terms", "/cookies"];

interface ConditionalLayoutProps {
  children: React.ReactNode;
}

export const ConditionalLayout = ({ children }: ConditionalLayoutProps) => {
  const pathname = usePathname();
  const panelRef = useRef<HTMLElement>(null);
  const { data: session, isPending } = useSession();

  // From md up the content panel is its own scroll container, so Next's
  // scroll-to-top on navigation (which targets the document) never reaches it
  useEffect(() => {
    panelRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  const authRoutes = [
    "/auth/signin",
    "/auth/signup",
    "/auth/forgot-password",
    "/auth/reset-password",
    // An app asking to connect: a page of its own, like signing in
    "/consent",
  ];

  // Until the session is known a public page keeps the marketing chrome,
  // so a signed-out visitor never sees the app's rail flash in
  const isPublicPage = PUBLIC_PAGES.some(
    (page) => pathname === page || pathname.startsWith(`${page}/`),
  );
  const isLandingPage =
    pathname === "/" || (isPublicPage && (isPending || !session));
  const isAuthRoute = authRoutes.some((route) => pathname.startsWith(route));
  const isChatPage = pathname === "/chat";

  // Not wrapped in React's <ViewTransition>: ConditionalLayout returns a
  // completely different element shape per route type (bare <main> here vs.
  // <AppHeader> + <main> on the landing page vs. the full ChatProvider shell
  // below), so switching between them unmounts one tree and mounts another
  // rather than updating in place. Doing that while ViewTransition is mid
  // native-snapshot throws "Cannot read properties of null (removeChild)"
  // and forces React to silently tear down and rebuild the whole root.
  if (isAuthRoute) {
    return <main className="min-h-dvh w-full">{children}</main>;
  }

  if (isLandingPage) {
    return (
      <>
        <AppHeader />
        <main className="mx-auto">{children}</main>
      </>
    );
  }

  return (
    <ChatProvider>
      {/* First Tab stop: past the rail's nine stops to the page itself */}
      <a
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          panelRef.current?.focus();
        }}
        className="text-foreground focus-visible:ring-ring/50 focus:bg-card sr-only text-sm font-medium outline-none focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-xl focus:px-4 focus:py-2 focus:shadow-md focus-visible:ring-[3px]"
      >
        Skip to content
      </a>
      {/* From md up the rail carries navigation; the header is mobile chrome */}
      <AppHeader className="md:hidden" />
      <AppRail />
      {/* The page sits straight on the canvas beside the rail: surfaces
          inside it carry their own edge and shadow, so there's no frame.
          From md up it's still its own scroll container, so the rail stays
          put and the chat drawer can dock beside it (--chat-dock).
          Below md the bottom bar is in the flow (sticky), so it never
          covers the end of the page and needs no spacer. */}
      <main
        ref={panelRef}
        id="main-content"
        tabIndex={-1}
        className={cn(
          // Below md the page plus the bottom bar (61px and the safe area)
          // fill the screen exactly, so a short page doesn't scroll
          isChatPage
            ? "min-h-dvh"
            : "min-h-[calc(100dvh-61px-2*env(safe-area-inset-bottom))]",
          "rail-expanded:left-[calc(14rem+env(safe-area-inset-left))] mx-auto pt-14 outline-none md:fixed md:inset-y-0 md:right-[env(safe-area-inset-right)] md:left-[calc(4.5rem+env(safe-area-inset-left))] md:min-h-0 md:overflow-y-auto md:pt-0 motion-safe:md:transition-[left] motion-safe:md:duration-200 motion-safe:md:ease-out xl:right-[var(--chat-dock,env(safe-area-inset-right))] motion-safe:xl:transition-[left,right]",
        )}
      >
        {/* Bottom-nav taps go through here (dashboard/invoices/clients/chat).
            Deliberately not wrapped in ViewTransition: it triggers a native
            full-page snapshot on every navigation, which combined with the
            backdrop-blur nav pill was making every tab switch feel sluggish
            on iOS Safari/PWA. */}
        {children}
      </main>
      {!isChatPage && <MobileBottomNav />}
      <AiChat />
    </ChatProvider>
  );
};
