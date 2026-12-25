import Link from "next/link";

import { LegalDocument } from "../legal/LegalDocument";
import { CONTACT_EMAIL, CONTROLLER_NAME } from "../legal/site-owner";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy policy",
  description:
    "What Caley stores about you, why, who else handles it, how long it's kept and how to delete it.",
};

// Every statement here was checked against the code on the date in effect:
// the schema (prisma/schema.prisma), auth and cookies (src/lib/auth.ts),
// Sentry (src/lib/sentry-options.ts), analytics (src/app/layout.tsx), the
// assistant (src/app/api/chat/route.ts), chat limits
// (src/lib/chat-conversations.ts) and account deletion
// (src/app/api/account/delete/route.ts). Change the code, check this page.
export default function PrivacyPage() {
  return (
    <LegalDocument
      title="Privacy policy"
      summary={
        <>
          Caley keeps what you need to make invoices: your details, your
          clients and your jobs. It doesn&apos;t sell anything, show adverts or
          track you across other sites. This page says what is stored, why,
          who else handles it and how to delete it.
        </>
      }
    >
      <section>
        <h2>Who looks after your data</h2>
        <p>
          Caley is run by {CONTROLLER_NAME}, who decides how your data is used
          (the &ldquo;controller&rdquo; under UK data protection law). For
          anything about your data, email{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </section>

      <section>
        <h2>What Caley stores</h2>
        <ul>
          <li>
            <strong>Your account:</strong> your name, email address and a
            hashed password (never the password itself).
          </li>
          <li>
            <strong>Your profile:</strong> your address, date of birth if you
            add it, a profile photo if you upload one, your currency, and the
            bank details that go on your invoices (sort code and account
            number, or IBAN and SWIFT).
          </li>
          <li>
            <strong>Your clients:</strong> their names, addresses, contact
            names and the rates you agreed with them.
          </li>
          <li>
            <strong>Your invoices:</strong> the days, overtime, expenses,
            notes, amounts and status of each one, with a copy of your details
            and the client&apos;s as they were when it was made.
          </li>
          <li>
            <strong>Pencils:</strong> dates you&apos;re holding for a job, and
            for which client.
          </li>
          <li>
            <strong>Assistant chats:</strong> your conversations with the
            assistant, so you can reopen them on another device. Caley keeps
            your 50 most recent.
          </li>
          <li>
            <strong>Sessions:</strong> for each device you&apos;re signed in
            on, the IP address and browser or app it signed in from, so you
            stay signed in and a stolen session can be ended.
          </li>
          <li>
            <strong>Connected apps:</strong> if you connect Claude to Caley,
            a record of that connection and the access you approved.
          </li>
          <li>
            <strong>Abuse limits:</strong> counters that stop too many
            sign-ups from one IP address, or too many assistant messages or
            password attempts from one account, and that add up how much of
            the assistant each account has used.
          </li>
        </ul>
      </section>

      <section>
        <h2>Why</h2>
        <p>
          Most of it is needed to provide the service you signed up for: you
          can&apos;t make an invoice without your details, your client and
          the days. That is the lawful basis under UK GDPR for your account,
          profile, clients, invoices, pencils and chats.
        </p>
        <p>
          Sessions, abuse limits, error and speed reports and page statistics
          are kept
          because Caley has a legitimate interest in keeping accounts secure
          and the service working. Each is limited to what that needs, as set
          out below.
        </p>
      </section>

      <section>
        <h2>Who else handles it</h2>
        <p>
          Caley uses these companies to run. Each handles your data only to
          provide its part of the service.
        </p>
        <ul>
          <li>
            <strong>Vercel</strong> hosts the website and the app&apos;s
            server, so everything you send passes through it. Vercel Web
            Analytics and Speed Insights record which pages are visited and
            how fast they load. They set no cookies.
          </li>
          <li>
            <strong>Neon</strong> hosts the database where everything listed
            above is stored.
          </li>
          <li>
            <strong>Resend</strong> sends Caley&apos;s emails: confirming your
            address and resetting your password. It receives your email
            address and the link.
          </li>
          <li>
            <strong>Sentry</strong> receives a report when something breaks:
            the error and where in the code it happened. For about one page
            load or request in ten it also receives a speed report: the
            address of the page, which can include an invoice&apos;s ID, how
            long each step took, and the kind of browser and device. Caley turns off everything else Sentry
            can collect, so neither carries your name, email, IP address,
            cookies, request contents or what&apos;s on an invoice, and
            database error messages are removed because they can quote what
            was being saved.
          </li>
          <li>
            <strong>Anthropic</strong> runs the assistant. See the next
            section for what it receives.
          </li>
        </ul>
        <p>
          Some of these companies are based in the United States, so your
          data may be processed outside the UK. Where it is, Caley relies on
          the safeguards those companies provide for transfers from the UK.
        </p>
      </section>

      <section>
        <h2>The assistant</h2>
        <p>
          The assistant runs on Claude, from Anthropic. Nothing is sent to
          Anthropic unless you use it. When you send it a message, Caley sends
          Anthropic:
        </p>
        <ul>
          <li>the conversation so far, including what you typed</li>
          <li>your name, email address and currency</li>
          <li>your saved clients&apos; names and rates</li>
          <li>
            totals of your invoices, and the number, job, client, amount and
            status of your five most recent
          </li>
          <li>pencilled jobs that have passed and may need invoicing</li>
          <li>
            if you have an invoice open in the editor, its job, client, days
            and expenses
          </li>
          <li>
            anything the assistant looks up or drafts for you while answering,
            such as an invoice or a list of pencils
          </li>
        </ul>
        <p>
          Your bank details and home address aren&apos;t part of what&apos;s
          sent. Anthropic processes this to produce the reply, under its
          commercial terms.
        </p>
      </section>

      <section>
        <h2>Cookies and storage on your device</h2>
        <p>
          Caley uses two cookies to keep you signed in, and keeps a few
          preferences and unfinished work in your browser. The <Link href="/cookies">cookie page</Link>{" "}
          lists each one.
        </p>
      </section>

      <section>
        <h2>How long it&apos;s kept</h2>
        <ul>
          <li>
            Your account, profile, clients, invoices and pencils: until you
            delete them or your account.
          </li>
          <li>
            Assistant chats: until you delete them, or until you have more
            than 50, when the oldest goes.
          </li>
          <li>
            Sessions: seven days from your last visit, or until you sign out.
          </li>
          <li>
            Links to confirm your email or reset your password: they stop
            working after an hour.
          </li>
          <li>
            Abuse counters: they reset after their window, from ten minutes to
            a day. The count of how much of the assistant you&apos;ve used
            resets each month.
          </li>
          <li>
            Error and speed reports, server logs and backups: for the periods Sentry,
            Vercel and Neon keep them, after which they are deleted.
          </li>
        </ul>
      </section>

      <section>
        <h2>Deleting your account and taking your data</h2>
        <p>
          You can delete your account yourself, in <strong>Settings</strong>{" "}
          on the web or <strong>Account</strong> in the iPhone app. It asks for
          your password, then deletes your account and everything stored with
          it: profile, clients, invoices, pencils, chats, sessions and
          connected apps. It can&apos;t be undone.
        </p>
        <p>
          Before you go, you can download any invoice as a PDF, and export a
          tax year&apos;s invoices as a spreadsheet from the Export menu on
          the Invoices page.
        </p>
      </section>

      <section>
        <h2>Your rights</h2>
        <p>
          Under UK data protection law you can ask for a copy of your data,
          ask for it to be corrected or deleted, object to how it&apos;s used
          or ask for that to be limited, and ask for it in a form you can take
          elsewhere. Most of this you can do in the app; for anything else,
          email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> and
          you&apos;ll get an answer within a month.
        </p>
        <p>
          If you&apos;re unhappy with how your data is handled, you can
          complain to the Information Commissioner&apos;s Office (ICO), at
          ico.org.uk or on 0303 123 1113.
        </p>
      </section>

      <section>
        <h2>Keeping it safe</h2>
        <p>
          Everything travels over HTTPS. Passwords are stored only as a hash.
          Every request is checked against your account, so one person&apos;s
          invoices can&apos;t be read by another.
        </p>
      </section>

      <section>
        <h2>Changes to this policy</h2>
        <p>
          If this policy changes, the new version will be posted here with its
          date. If a change affects what happens to your data, you&apos;ll be
          told by email before it takes effect.
        </p>
      </section>
    </LegalDocument>
  );
}
