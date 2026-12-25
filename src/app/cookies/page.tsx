import Link from "next/link";

import { LegalDocument } from "../legal/LegalDocument";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Cookies",
  description:
    "The two cookies Caley sets to keep you signed in, and what else it keeps in your browser.",
};

// What's listed here is everything the web app sets, as of the date in
// effect: the cookies come from better-auth (src/lib/auth.ts: the session
// token, and the signed cookie cache, `session.cookieCache`), the storage
// keys from next-themes (`theme`), use-rail-expanded.ts, ChatProvider.tsx,
// PdfPreviewDialog.tsx, ConfirmStatusDialog.tsx and editor-draft.ts. Add a
// cookie or key, add it here; cookies.test.ts looks for the keys.
const COOKIES = [
  {
    name: "better-auth.session_token",
    what: "Keeps you signed in. Without it you'd have to sign in on every page.",
    lasts: "7 days, renewed as you use Caley",
  },
  {
    name: "better-auth.session_data",
    what: "A signed copy of your session (your name, email and when the session ends), so pages load without checking the database every time.",
    lasts: "5 minutes",
  },
];

const STORAGE = [
  { name: "theme", what: "Light, dark or the system setting." },
  {
    name: "caley-rail-expanded",
    what: "Whether the side menu is open or collapsed.",
  },
  {
    name: "caley-chat-session",
    what: "The assistant conversation you have open, so a refresh doesn't lose it. Cleared when you start a new chat, sign out or delete your account.",
  },
  {
    name: "caley-pdf-template",
    what: "The PDF template you last previewed.",
  },
  {
    name: "caley-skip-lock-confirm",
    what: "That you ticked “Don't ask again” when marking an invoice as sent.",
  },
  {
    name: "caley-invoice-draft",
    what: "An invoice you've started and not saved, so a refresh doesn't lose it. Kept for that tab only, and cleared when you save it, leave it, sign out, delete your account or close the tab.",
  },
];

const Entry = ({
  name,
  children,
}: {
  name: string;
  children: React.ReactNode;
}) => (
  <div>
    <h3>
      <code>{name}</code>
    </h3>
    {children}
  </div>
);

export default function CookiesPage() {
  return (
    <LegalDocument
      title="Cookies"
      summary={
        <>
          Caley sets two cookies, both to keep you signed in, and keeps a few
          preferences and unfinished work in your browser. Nothing tracks you or shows you
          adverts, so there&apos;s no cookie banner.
        </>
      }
    >
      <section>
        <h2>Cookies</h2>
        <p>
          Both are set when you sign in and are strictly necessary: Caley
          can&apos;t keep you signed in without them. They&apos;re readable
          only by Caley&apos;s server, not by scripts on the page. On
          caley.app their names start with <code>__Secure-</code>, which means
          they&apos;re only ever sent over HTTPS.
        </p>
        {COOKIES.map((cookie) => (
          <Entry key={cookie.name} name={cookie.name}>
            <p>{cookie.what}</p>
            <p>Lasts: {cookie.lasts}.</p>
          </Entry>
        ))}
      </section>

      <section>
        <h2>Kept in your browser</h2>
        <p>
          These are saved in your browser&apos;s own storage. Unless it says
          otherwise below, each stays until you clear it.
        </p>
        {STORAGE.map((item) => (
          <Entry key={item.name} name={item.name}>
            <p>{item.what}</p>
          </Entry>
        ))}
      </section>

      <section>
        <h2>Page statistics</h2>
        <p>
          Caley uses Vercel Web Analytics and Speed Insights to count page
          visits and measure how fast pages load. They set no cookies.
        </p>
      </section>

      <section>
        <h2>Managing them</h2>
        <p>
          Signing out removes the two cookies. You can also clear cookies and
          site data in your browser&apos;s settings; you&apos;ll be signed out
          and your preferences will reset. The{" "}
          <Link href="/privacy">privacy policy</Link> covers everything else
          Caley stores.
        </p>
      </section>
    </LegalDocument>
  );
}
