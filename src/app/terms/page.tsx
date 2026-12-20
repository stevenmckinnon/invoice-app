import Link from "next/link";

import { LegalDocument } from "../legal/LegalDocument";
import {
  CONTACT_EMAIL,
  CONTROLLER_NAME,
  GOVERNING_LAW,
} from "../legal/site-owner";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms",
  description:
    "The terms for using Caley: a free service in beta, your data stays yours, and what's expected of both sides.",
};

export default function TermsPage() {
  return (
    <LegalDocument
      title="Terms"
      summary={
        <>
          Caley is free while it&apos;s in beta and provided as it is. Your
          data is yours. These terms set out what you can expect from Caley
          and what it expects of you.
        </>
      }
    >
      <section>
        <h2>The service</h2>
        <p>
          Caley is run by {CONTROLLER_NAME}. It lets you keep your details and
          your clients&apos; terms, mark the days of a job, and make invoices
          from them as PDFs. It&apos;s free while in beta. If that ever
          changes, you&apos;ll be told by email before you&apos;re asked to
          pay anything, and you can leave instead.
        </p>
        <p>
          Being a beta, features may change, and the service may sometimes be
          unavailable. It&apos;s provided as it is, without promises that it
          will always be available or free of mistakes.
        </p>
      </section>

      <section>
        <h2>Your account</h2>
        <ul>
          <li>Give your real name and an email address you can receive.</li>
          <li>
            Keep your password to yourself. You&apos;re responsible for what
            happens in your account.
          </li>
          <li>One account is for one person.</li>
        </ul>
      </section>

      <section>
        <h2>Your data is yours</h2>
        <p>
          Everything you put into Caley stays yours. Caley uses it only to run
          the service for you, as the{" "}
          <Link href="/privacy">privacy policy</Link> describes, and never
          sells it. You can download your invoices and delete your account at
          any time.
        </p>
      </section>

      <section>
        <h2>Your invoices are yours to check</h2>
        <p>
          Caley works out each invoice from the days you mark and the rates
          you save on the client. Check every invoice before you send it: you
          are responsible for what you bill and for your own tax. Caley
          doesn&apos;t add VAT and isn&apos;t tax or accounting advice.
        </p>
        <p>
          The assistant can make mistakes. It only ever makes drafts, and
          nothing it drafts is sent anywhere until you choose to send it.
        </p>
      </section>

      <section>
        <h2>Using Caley fairly</h2>
        <p>Don&apos;t use Caley to:</p>
        <ul>
          <li>invoice for work that wasn&apos;t done, or deceive anyone</li>
          <li>store other people&apos;s data you have no right to hold</li>
          <li>
            try to get into other accounts, or test, overload or break the
            service
          </li>
          <li>
            scrape it, resell it, or run automated traffic against it, other
            than through the connections Caley offers
          </li>
        </ul>
      </section>

      <section>
        <h2>Ending</h2>
        <p>
          You can delete your account whenever you like, in Settings. Caley
          may suspend or close an account that breaks these terms, and will
          say why unless the law prevents it.
        </p>
        <p>
          If Caley closes, you&apos;ll be told by email in advance, with time
          to download your invoices before your data is deleted.
        </p>
      </section>

      <section>
        <h2>Liability</h2>
        <p>
          Caley isn&apos;t liable for indirect losses, such as lost income or
          an invoice paid late, or for losses caused by mistakes in what you
          entered. Nothing in these terms limits liability that the law
          doesn&apos;t allow to be limited, or your rights as a consumer.
        </p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>
          If these terms change, the new version will be posted here with its
          date, and you&apos;ll be told by email about anything significant
          before it takes effect. Carrying on using Caley after that means you
          accept the new terms.
        </p>
      </section>

      <section>
        <h2>The law</h2>
        <p>
          These terms are governed by the law of {GOVERNING_LAW}. Questions
          about them go to{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </section>
    </LegalDocument>
  );
}
