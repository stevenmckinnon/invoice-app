import { LinkSquare01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";

import CaleyLogo from "@/components/CaleyLogo";

import { CONTACT_EMAIL } from "./site-owner";

/**
 * The public pages' footer: the home page, the privacy policy, the terms and
 * the cookie page. It sits on the canvas under a hairline, as the app's own
 * pages do, with the wordmark, the links and the owner's site.
 */
const GROUPS = [
  {
    title: "Product",
    links: [
      ["Create an account", "/auth/signup"],
      ["Sign in", "/auth/signin"],
      ["Features", "/#features"],
    ],
  },
  {
    title: "Support",
    links: [
      ["Questions", "/#faq"],
      ["Contact", `mailto:${CONTACT_EMAIL}`],
    ],
  },
  {
    title: "Legal",
    links: [
      ["Privacy policy", "/privacy"],
      ["Terms", "/terms"],
      ["Cookies", "/cookies"],
    ],
  },
];

const LINK =
  "text-foreground-2 hover:text-foreground rounded-[4px] transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export const SiteFooter = () => (
  <footer className="mx-auto max-w-6xl px-4 pb-10 md:px-8 md:pb-14">
    <div className="border-border flex flex-col gap-10 border-t pt-10 md:flex-row md:justify-between md:pt-12">
      <div className="max-w-xs">
        <Link
          href="/"
          aria-label="Caley home"
          className={`-ml-1 inline-flex items-center gap-2 ${LINK}`}
        >
          <CaleyLogo className="size-7" />
          <span className="text-foreground text-[1.0625rem] font-semibold tracking-[-0.015em]">
            Caley
          </span>
        </Link>
        <p className="text-foreground-2 mt-3 text-sm text-pretty">
          Invoicing for freelancers who bill by the day.
        </p>
      </div>

      <nav
        aria-label="Footer"
        className="grid grid-cols-2 gap-x-10 gap-y-8 sm:grid-cols-3 sm:gap-x-16"
      >
        {GROUPS.map((group) => (
          <div key={group.title}>
            <p className="text-foreground text-sm font-medium">{group.title}</p>
            <ul className="mt-3 space-y-2.5 text-sm whitespace-nowrap">
              {group.links.map(([label, href]) => (
                <li key={href}>
                  <Link href={href} className={LINK}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </div>

    <div className="text-muted-foreground mt-10 flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p>© {new Date().getFullYear()} Caley, made in Scotland</p>
      <Link
        href="https://stevenmckinnon.co.uk"
        className={`inline-flex items-center gap-1 self-start ${LINK.replace("text-foreground-2", "text-muted-foreground")}`}
        target="_blank"
        rel="noopener"
      >
        Built by Steve McKinnon
        <HugeiconsIcon icon={LinkSquare01Icon} className="size-3" aria-hidden="true" />
        <span className="sr-only">(opens in a new tab)</span>
      </Link>
    </div>
  </footer>
);
