import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";

import { EFFECTIVE_DATE } from "./site-owner";
import { SiteFooter } from "./SiteFooter";

/**
 * The frame for the privacy policy, terms and cookie page: one readable
 * column of plain prose on the canvas, headed by the title and the date the
 * version took effect. Sections are `<h2>`s with paragraphs and lists; the
 * typography lives here so the three pages read alike. The column is held
 * to about 65 characters (32rem of Instrument Sans at 16px; `ch` measures
 * the zero, which runs wider than prose), and the public footer closes
 * each page.
 */
export const LegalDocument = ({
  title,
  summary,
  children,
}: {
  title: string;
  /** One or two sentences under the title: the page in brief */
  summary: React.ReactNode;
  children: React.ReactNode;
}) => (
  <>
    {/* Clear of the fixed header at every width: 56px tall at the top on a
        phone, floating 20px down from md */}
    <article className="mx-auto w-full max-w-[calc(32rem+2rem)] px-4 pt-24 pb-20 md:max-w-[calc(32rem+4rem)] md:px-8 md:pt-36 md:pb-28">
      <Link
        href="/"
        className="text-foreground-2 hover:text-foreground focus-visible:outline-ring -ml-1 inline-flex items-center gap-1 rounded-[6px] py-1 pr-2 pl-1 text-[0.875rem] font-medium transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" aria-hidden="true" />
        Caley
      </Link>

      <h1 className="mt-8 text-[2.25rem] leading-[1.08] font-semibold tracking-[-0.03em] text-balance md:mt-10 md:text-[3rem]">
        {title}
      </h1>
      <p className="text-muted-foreground mt-3 text-[0.875rem]">
        In effect from {EFFECTIVE_DATE}
      </p>
      <p className="text-foreground mt-6 text-lg leading-relaxed text-pretty">
        {summary}
      </p>

      <div className="text-foreground-2 [&_a]:text-foreground [&_code]:bg-muted [&_code]:text-foreground [&_h2]:text-foreground [&_h3]:text-foreground [&_strong]:text-foreground border-border mt-10 space-y-10 border-t pt-10 text-[1rem] leading-[1.7] [&_a]:underline [&_a]:decoration-1 [&_a]:underline-offset-4 [&_a:hover]:decoration-2 [&_code]:rounded-[4px] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em] [&_code]:break-all [&_h2]:mb-3 [&_h2]:text-[1.25rem] [&_h2]:leading-snug [&_h2]:font-semibold [&_h2]:tracking-[-0.015em] [&_h3]:mt-5 [&_h3]:mb-1 [&_h3]:font-semibold [&_li]:mt-1.5 [&_li]:pl-1 [&_p+p]:mt-3 [&_strong]:font-semibold [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:marker:text-muted-foreground">
        {children}
      </div>
    </article>
    <SiteFooter />
  </>
);
