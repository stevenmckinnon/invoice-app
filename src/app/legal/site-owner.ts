/**
 * Facts only the owner can settle, used by the privacy policy, the terms, the
 * cookie page and the home page's footer. These are best guesses taken from
 * the old /legal page and the footer: confirm each before relying on the
 * legal pages.
 *
 * CONTACT_EMAIL: the domain is stevenmckinnon.co.uk (confirmed by the owner,
 * 20 Dec 2026).
 */
export const SITE_OWNER = {
  /** Who decides what happens to the data (the "controller" under UK GDPR) */
  CONTROLLER_NAME: "Steve McKinnon",
  CONTACT_EMAIL: "hello@stevenmckinnon.co.uk",
  /** From the footer's "made in Scotland" */
  GOVERNING_LAW: "Scotland",
  /** When these versions of the privacy policy, terms and cookie page apply */
  EFFECTIVE_DATE: "20 December 2026",
} as const;

export const { CONTROLLER_NAME, CONTACT_EMAIL, GOVERNING_LAW, EFFECTIVE_DATE } =
  SITE_OWNER;
