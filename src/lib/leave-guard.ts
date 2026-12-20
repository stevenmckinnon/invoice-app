/**
 * Which link clicks would leave a page with unsaved work, for the guard in
 * `useUnsavedChanges`. Pure, so it's tested without a browser.
 */
export interface LinkClick {
  /** The anchor's resolved href */
  href: string;
  target?: string | null;
  download?: boolean;
  button: number;
  modified: boolean;
  /** Already handled by something else */
  defaultPrevented: boolean;
}

/**
 * The in-app address a click would navigate this tab to, or null when it
 * doesn't (a new tab, a download, a hash on the same page) or when the
 * browser's own leave prompt covers it (another site).
 */
export const leavingHref = (click: LinkClick, current: string) => {
  if (click.defaultPrevented || click.button !== 0 || click.modified) return null;
  if (click.download) return null;
  if (click.target && click.target !== "_self") return null;
  let url: URL;
  let here: URL;
  try {
    here = new URL(current);
    url = new URL(click.href, here);
  } catch {
    return null;
  }
  if (url.origin !== here.origin) return null;
  if (url.pathname === here.pathname && url.search === here.search) return null;
  return `${url.pathname}${url.search}${url.hash}`;
};
