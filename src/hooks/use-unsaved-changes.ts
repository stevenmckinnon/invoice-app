"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { useRouter } from "next/navigation";

import { leavingHref } from "@/lib/leave-guard";

/** Marks the copied history entry, so a reload on it is recognised */
const COPY = { caleyLeaveCopy: true };

/** The pending leave was the browser's Back button */
const BACK = Symbol("back");

/**
 * Asks before unsaved work is thrown away. While `dirty`:
 *
 * - closing or reloading the tab, or following a link to another site, gets
 *   the browser's own "leave site?" prompt (`beforeunload`);
 * - a click on an in-app link anywhere on the page (rail, header, bottom nav,
 *   the page's own Cancel) is held, and `pending` is set so the page can ask;
 * - browser Back is held too: a copy of this page's history entry is pushed
 *   when the work first changes, so Back lands on it and is asked about.
 *
 * Next 16 has no router-wide way to block navigation (Link's `onNavigate` is
 * per link), so links are caught by a capture-phase click listener on the
 * window, before React's. It can't see `router.push` calls made in code, or
 * Forward. Call `finish(href)` after a save, so nothing asks on the way out.
 */
export const useUnsavedChanges = (
  dirty: boolean,
  { onLeave, home }: {
    onLeave?: () => void;
    /** Where Back's Leave goes when this page is the tab's first */
    home: string;
  },
) => {
  const router = useRouter();
  const [pending, setPending] = useState<string | typeof BACK | null>(null);
  const dirtyRef = useRef(dirty);
  const onLeaveRef = useRef(onLeave);
  useLayoutEffect(() => {
    dirtyRef.current = dirty;
    onLeaveRef.current = onLeave;
  });
  // A copy of this entry is on the history stack, for Back to land on
  const guarded = useRef(false);
  // This page opened the tab, so there is nothing behind it to go back to
  const first = useRef(false);
  // Saved, or the person chose to leave: nothing asks any more
  const done = useRef(false);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (done.current) return;
      event.preventDefault();
      // Older browsers want a value set as well
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  useEffect(() => {
    if (!dirty) return;
    const onClick = (event: MouseEvent) => {
      if (done.current) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const href = leavingHref(
        {
          href: anchor.href,
          target: anchor.target,
          download: anchor.hasAttribute("download"),
          button: event.button,
          modified: event.metaKey || event.ctrlKey || event.shiftKey || event.altKey,
          defaultPrevented: event.defaultPrevented,
        },
        window.location.href,
      );
      if (!href) return;
      event.preventDefault();
      event.stopPropagation();
      setPending(href);
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, [dirty]);

  // The first change pushes a copy of this entry. Next keeps the router's
  // state on a native pushState, so Back to it is a no-op for the router
  useEffect(() => {
    if (!dirty || guarded.current || done.current) return;
    // Reloaded on the copy: a second one would leave Back this page to land on
    if (!window.history.state?.caleyLeaveCopy) {
      window.history.pushState({ ...COPY }, "", window.location.href);
    }
    guarded.current = true;
    // A push drops whatever was ahead, so two entries are this page and its copy
    first.current = window.history.length === 2;
  }, [dirty]);

  useEffect(() => {
    const onPopState = () => {
      if (!guarded.current || done.current) return;
      guarded.current = false;
      if (dirtyRef.current) {
        setPending(BACK);
      } else {
        // The work was undone or saved since: Back goes where it was going
        // (nowhere, on the tab's first page, as it would have without a copy)
        window.history.back();
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  /** Leaves for `href` without asking: replaces the copied entry if there is one */
  const finish = useCallback(
    (href: string) => {
      done.current = true;
      if (guarded.current) router.replace(href);
      else router.push(href);
    },
    [router],
  );

  const keepEditing = useCallback(() => {
    if (pending === BACK) {
      window.history.pushState({ ...COPY }, "", window.location.href);
      guarded.current = true;
    }
    setPending(null);
  }, [pending]);

  const leave = useCallback(() => {
    const target = pending;
    setPending(null);
    if (target === null) return;
    onLeaveRef.current?.();
    if (target === BACK) {
      done.current = true;
      if (first.current) router.replace(home);
      else window.history.back();
    } else {
      finish(target);
    }
  }, [pending, finish, router, home]);

  return {
    /** Whether a leave is waiting on the person's answer */
    asking: pending !== null,
    keepEditing,
    leave,
    finish,
  };
};
