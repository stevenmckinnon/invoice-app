import Image from "next/image";
import Link from "next/link";

import { StatBand } from "@/components/dashboard/StatBand";
import { YearSchedule } from "@/components/dashboard/YearSchedule";
import { TERMS as HERO_TERMS } from "@/components/hero/caley-demo/bill";
import {
  DEMO_FY,
  DEMO_TODAY,
  demoLanes,
  demoRevenue,
  demoStatBand,
} from "@/components/hero/demo-year";
import Hero from "@/components/hero/hero";
import {
  ASSISTANT_TAXI,
  TOUR,
  TOUR_DAYS,
  TOUR_TERMS,
  assistantDraft,
  gbp,
  tourSummary,
  tourTotal,
} from "@/components/hero/walkthrough";
import { DARK_FILL, TRAVEL_HATCH } from "@/components/invoice/day-fills";
import { DayMarks } from "@/components/invoice/DayMarks";
import { EditorBill } from "@/components/invoice-editor/EditorBill";
import { Money } from "@/components/Money";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Card, CardSection } from "@/components/ui/card";
import { toStripDays } from "@/lib/day-strip";
import { cn } from "@/lib/utils";

import { SiteFooter } from "./legal/SiteFooter";

// The words a newcomer meets in the app, said once in plain English. Each
// definition is the rule `billDays` applies (src/lib/billing.ts). The mark
// beside a term is the one the app draws for it, so the page teaches the
// legend the dashboard and the editor use.
const TERMS_EXPLAINED = [
  {
    term: "Day rate",
    mark: "work",
    body: "What a client pays you for one day. Work, travel and dark days all bill at it.",
  },
  {
    term: "Per diem",
    mark: null,
    body: "A daily allowance while you're away from home. Clients often pay one rate on work days and another on travel days.",
  },
  {
    term: "Travel day",
    mark: "travel",
    body: "A day spent getting to or from the job. It bills at your day rate with the travel per diem.",
  },
  {
    term: "Dark day",
    mark: "dark",
    body: "A paid day with no work, like a day off between shows on tour. It bills at your day rate with the travel per diem.",
  },
  {
    term: "Overtime",
    mark: "overtime",
    body: "Hours past a ten-hour day, at a tenth of the day rate an hour: 1.5×, or 1.5× for the first few hours and 2× after, as the client agreed.",
  },
] as const;

const tourOvertime = tourSummary.labour.filter((l) =>
  l.description.startsWith("Overtime"),
);
const tourStrip = toStripDays(TOUR_DAYS);

const STEPS = [
  {
    title: "Set up the client once",
    body: `${TOUR.client} pays £${TOUR_TERMS.dayRate} a day, £${TOUR_TERMS.perDiem.work} per diem on work days and £${TOUR_TERMS.perDiem.travel} on travel days. Those terms live on the client, and your address and bank details on your profile.`,
  },
  {
    title: "Mark the days",
    body: "Travel out on Monday, three shows, a dark Friday, one more show, travel home on Sunday. Each day takes the right per diem.",
  },
  {
    title: "Put overtime on the day",
    body: "Three hours over on Thursday. Caley splits them at the client's rates: two at 1.5×, one at 2×.",
  },
  {
    title: "Download the PDF",
    body: "Numbered and totalled, with your bank details at the foot. Send it to your client, then mark it sent.",
  },
];

const FAQ = [
  {
    q: "Who is Caley for?",
    a: "Anyone paid by the day: crew in broadcast, film, TV, live events and touring, and other freelancers on a day rate. If your invoices are days, per diems and overtime, it fits.",
  },
  {
    q: "What does it cost?",
    a: "Nothing while Caley is in beta, and there's no card to enter.",
  },
  {
    q: "How do I get started?",
    a: "Create an account, add your address and bank details, then add a client with their day rate and per diems. Your first invoice is a matter of marking the days.",
  },
  {
    q: "How is overtime worked out?",
    a: "Put the hours on the day they happened. Caley charges a tenth of the day rate an hour, at 1.5×, or at 1.5× and then 2× after the number of hours you agreed with that client.",
  },
  {
    q: "Can Caley email the invoice for me?",
    a: "No. Download the PDF and send it however you normally would, then mark the invoice as sent so Caley knows it's outstanding.",
  },
  {
    q: "Does it handle VAT?",
    a: "No. Caley invoices amounts as they are, with no VAT. It suits freelancers who aren't VAT registered.",
  },
  {
    q: "What currencies can I bill in?",
    a: "GBP, USD, EUR, CAD and AUD. Set your usual one in your profile.",
  },
  {
    q: "What does the assistant do with my data?",
    a: "It runs on Claude, from Anthropic. When you use it, your messages, your name, your clients and their rates, and your recent invoices are sent to Anthropic to answer you. The privacy policy has the detail.",
  },
];

/** The assistant's draft: the hero's job, Monday to Thursday and travel home */
const DRAFT_STRIP = toStripDays([
  { date: "2026-10-12", type: "work" },
  { date: "2026-10-13", type: "work" },
  { date: "2026-10-14", type: "work" },
  { date: "2026-10-15", type: "work", overtimeHours: 3 },
  { date: "2026-10-16", type: "travel" },
]);

const WRAP = "mx-auto max-w-6xl px-4 md:px-8";
const SECTION = "py-20 md:py-28";
const H2 =
  "text-[2rem] leading-[1.08] font-semibold tracking-[-0.03em] text-balance md:text-[2.75rem]";
const LEDE = "text-foreground-2 mt-4 text-lg leading-relaxed text-pretty";

const TermMark = ({ mark }: { mark: (typeof TERMS_EXPLAINED)[number]["mark"] }) =>
  mark ? (
    <span
      aria-hidden="true"
      className={cn(
        "rounded-mark relative inline-block h-4 w-[7px] shrink-0",
        (mark === "work" || mark === "overtime") && "bg-primary",
        mark === "travel" && TRAVEL_HATCH,
        mark === "dark" && DARK_FILL,
        mark === "overtime" &&
          "after:bg-foreground after:absolute after:-top-[5px] after:left-1/2 after:size-[3px] after:-translate-x-1/2 after:rounded-full",
      )}
    />
  ) : null;

export default function Home() {
  const band = demoStatBand;

  return (
    <div className="bg-background text-foreground selection:bg-primary/20 min-h-screen">
      <Hero />

      {/* The vocabulary, once: who it's for and the five words the app uses,
          as one surface divided by hairlines, like the dashboard's band */}
      <section className={SECTION}>
        <div className={WRAP}>
          <div className="max-w-2xl">
            <h2 className={H2}>Made for jobs paid by the day.</h2>
            <p className={LEDE}>
              Crew in broadcast, film, TV, live events and touring work this
              way, and so do plenty of others on a day rate. These are the terms
              Caley uses.
            </p>
          </div>

          <Card className="mt-10 gap-0 py-0 md:mt-12">
            <dl className="grid sm:grid-cols-2 lg:grid-cols-5">
              {TERMS_EXPLAINED.map(({ term, mark, body }, i) => (
                <div
                  key={term}
                  className={cn(
                    "border-border px-5 py-5 lg:px-6 lg:py-6",
                    i > 0 && "border-t",
                    i === 1 && "sm:border-t-0 sm:border-l",
                    i === 3 && "sm:border-l",
                    i === 4 && "sm:col-span-2 lg:col-span-1",
                    "lg:border-t-0",
                    i > 0 && "lg:border-l",
                  )}
                >
                  <dt className="text-heading flex items-center gap-2">
                    {term}
                    <TermMark mark={mark} />
                  </dt>
                  <dd className="text-foreground-2 mt-2 text-[0.875rem] leading-relaxed text-pretty">
                    {body}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
      </section>

      {/* Walkthrough: one invoice, start to finish, priced by billDays and
          shown in the editor's own bill */}
      <section className={cn(SECTION, "pt-0 md:pt-0")}>
        <div className={cn(WRAP, "grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-20")}>
          <div>
            <h2 className={H2}>A week on tour, invoiced.</h2>
            <p className={LEDE}>
              A lighting tech&apos;s week with {TOUR.client}, and what it takes
              to bill it.
            </p>

            <ol className="border-border mt-10 border-t">
              {STEPS.map((step, i) => (
                <li
                  key={step.title}
                  className="border-border grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 border-b py-5"
                >
                  <span
                    aria-hidden="true"
                    className="text-muted-foreground figures pt-px text-[0.9375rem] font-medium"
                  >
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="text-heading">{step.title}</h3>
                    <p className="text-foreground-2 mt-1.5 text-[0.9375rem] leading-relaxed text-pretty">
                      {step.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* The editor's bill component, with the tour's stored lines */}
          <div className="lg:sticky lg:top-28">
            <p className="text-label text-foreground-2 mb-3 flex gap-3">
              <span className="text-foreground font-mono">
                {TOUR.invoiceNumber}
              </span>
              <span>{TOUR.job}</span>
            </p>
            <EditorBill
              summary={tourSummary}
              days={tourStrip}
              currency="GBP"
              total={tourTotal}
              empty={null}
              terms={`${TOUR.client}: £${TOUR_TERMS.dayRate} a day, per diems £${TOUR_TERMS.perDiem.work} on work days and £${TOUR_TERMS.perDiem.travel} on travel days, overtime at 1.5× for ${TOUR_TERMS.overtimeTier!.tierHours} hours then 2×.`}
            />
          </div>
        </div>
      </section>

      {/* The page's one photograph, held in a surface beside the line it
          illustrates: no type over the picture, so nothing depends on a
          scrim for contrast */}
      <section className={cn(SECTION, "pt-0 md:pt-0")}>
        <div className={cn(WRAP, "grid items-center gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-14")}>
          <p className="text-[1.75rem] leading-[1.12] font-semibold tracking-[-0.025em] text-balance md:text-[2.25rem]">
            Twelve hours on the job. A few minutes on the invoice.
          </p>
          <div className="rounded-surface shadow-surface relative aspect-[16/10] overflow-hidden bg-[oklch(0.16_0.01_60)]">
            <Image
              src="/set-crew.jpg"
              alt="Two crew members adjusting a lighting rig."
              fill
              sizes="(min-width: 1152px) 640px, (min-width: 768px) 56vw, 100vw"
              className="object-cover object-[72%_center]"
            />
          </div>
        </div>
      </section>

      {/* The signature: the dashboard's own stat band and year schedule,
          fed an example year that `demo-year.test.ts` holds together */}
      <section className={cn(SECTION, "pt-0 md:pt-0")}>
        <div className={WRAP}>
          <div className="max-w-2xl">
            <h2 className={H2}>What you&apos;re owed, at a glance.</h2>
            <p className={LEDE}>
              Invoiced, paid and outstanding for the UK tax year, with every
              job drawn at its dates. Export the year as a spreadsheet for your
              accountant.
            </p>
          </div>

          <figure className="mt-10 md:mt-12">
            <Card className="gap-0 overflow-hidden py-0" inert>
              <StatBand {...band} />
              <CardSection className="border-border border-t">
                {/* The phone schedule is taller than the chart: reserve each
                    one's space so nothing moves when the chart measures */}
                <div className="min-h-[38rem] lg:min-h-[20.5rem]">
                  <YearSchedule
                    lanes={demoLanes}
                    fy={DEMO_FY}
                    today={DEMO_TODAY}
                    currency="GBP"
                    revenue={demoRevenue}
                    previous={null}
                    change={null}
                    changeAgainst="this point last year"
                  />
                </div>
              </CardSection>
            </Card>
            <figcaption className="text-caption text-muted-foreground mt-3">
              <span className="sr-only">
                The Caley dashboard for an example year:{" "}
                {gbp(band.invoiced)} invoiced in tax year {band.fyLabel} from{" "}
                {band.invoicedCount} invoices, {gbp(band.paid)} paid,{" "}
                {gbp(band.outstanding)} outstanding with {band.overdueCount}{" "}
                overdue, and each client&apos;s jobs drawn by month above the
                revenue for each month.{" "}
              </span>
              An example year. The clients are made up; the sums are
              Caley&apos;s.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* Features: one surface, divided by hairlines. The PDF leads */}
      <section className={cn(SECTION, "pt-0 md:pt-0")} id="features">
        <div className={WRAP}>
          <h2 className={cn(H2, "max-w-2xl")}>
            Everything a day-rate job puts on an invoice.
          </h2>

          <Card className="mt-10 gap-0 overflow-hidden py-0 md:mt-12 lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            {/* The PDF a new account gets */}
            <div className="flex flex-col">
              <div className="px-5 pt-6 md:px-8 md:pt-8">
                <h3 className="text-title">The PDF your client gets</h3>
                <p className="text-foreground-2 mt-2 max-w-md text-[0.9375rem] leading-relaxed text-pretty">
                  Labour, per diems and expenses in their own groups, the days
                  at a glance, and your bank details at the foot. This is the
                  week on tour above, as Caley renders it.
                </p>
              </div>
              {/* public/invoice-pdf-preview.png is the walkthrough invoice
                  rendered by the PDF route (Caley template), cropped below
                  the bank details. walkthrough.test.ts pins its total. The
                  well shows it as a page, cut off at the surface's foot */}
              <div className="bg-inset inset-ring-border mt-6 flex flex-1 items-end justify-center overflow-hidden px-5 pt-6 inset-ring md:mt-8 md:px-10 md:pt-10">
                <Image
                  src="/invoice-pdf-preview.png"
                  alt={`Caley's PDF of invoice ${TOUR.invoiceNumber} for ${TOUR.job}, billed to ${TOUR.client}: travel, work and dark days, overtime on 12 November, per diems and a taxi, totalling ${gbp(tourTotal)}.`}
                  width={1000}
                  height={1025}
                  sizes="(min-width: 1152px) 520px, (min-width: 1024px) 48vw, 92vw"
                  className="shadow-float -mb-px block w-full max-w-[32.5rem] rounded-t-[6px] bg-white"
                />
              </div>
            </div>

            <div className="border-border flex flex-col border-t lg:border-t-0 lg:border-l">
              {/* Overtime */}
              <div className="px-5 py-6 md:px-8 md:py-7">
                <h3 className="text-heading">Overtime on the day</h3>
                <p className="text-foreground-2 mt-1.5 text-[0.875rem] leading-relaxed text-pretty">
                  Type the hours on the day they happened. Caley splits them at
                  that client&apos;s rates.
                </p>
                <dl className="mt-4">
                  {tourOvertime.map((line) => (
                    <div
                      key={line.description}
                      className="border-border flex items-baseline justify-between gap-3 border-t py-2.5 text-[0.875rem]"
                    >
                      <dt>
                        <span className="font-medium">{line.description}</span>
                        <span className="text-muted-foreground block text-[0.75rem] tabular-nums">
                          {line.qty}h × {gbp(line.rate)}, 12 Nov
                        </span>
                      </dt>
                      <dd>
                        <Money amount={line.amount} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>

              {/* Clients and rates */}
              <div className="border-border border-t px-5 py-6 md:px-8 md:py-7">
                <h3 className="text-heading">Clients and their terms</h3>
                <p className="text-foreground-2 mt-1.5 text-[0.875rem] leading-relaxed text-pretty">
                  Save each client with their day rate, per diems and overtime
                  terms, and every invoice for them is priced the same way.
                </p>
                <dl className="mt-4">
                  {[
                    ["Foxglove Pictures", HERO_TERMS.dayRate],
                    [TOUR.client, TOUR_TERMS.dayRate],
                  ].map(([client, rate]) => (
                    <div
                      key={client}
                      className="border-border flex items-baseline justify-between gap-3 border-t py-2.5 text-[0.875rem]"
                    >
                      <dt className="truncate font-medium">{client}</dt>
                      <dd className="text-foreground-2 shrink-0">
                        <Money amount={rate} className="text-foreground" /> a
                        day
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>

              {/* Pencils */}
              <div className="border-border border-t px-5 py-6 md:px-8 md:py-7">
                <h3 className="text-heading">Pencils</h3>
                <p className="text-foreground-2 mt-1.5 text-[0.875rem] leading-relaxed text-pretty">
                  Hold dates for a job before it&apos;s confirmed, as a 1st or
                  2nd pencil. Caley shows where two holds clash, and a
                  confirmed pencil becomes the invoice.
                </p>
              </div>
            </div>
          </Card>
        </div>
      </section>

      {/* Assistant: the same surfaces as the app's chat. The user's turn is
          the one tinted thing; the reply sits on the panel */}
      <section className={cn(SECTION, "pt-0 md:pt-0")}>
        <div className={cn(WRAP, "grid items-center gap-12 lg:grid-cols-2 lg:gap-20")}>
          <div>
            <h2 className={H2}>Or describe the job in a sentence.</h2>
            <p className={LEDE}>
              Tell the assistant what you worked. It drafts the invoice at your
              client&apos;s terms and hands it back for you to check.
            </p>
            <ul className="text-foreground-2 mt-8 space-y-3 text-[0.9375rem]">
              {[
                "Draft or change an invoice: add a day, overtime or a taxi",
                "Ask what you're owed and what's overdue",
                "Pencil dates in and see what clashes",
                "Runs on Claude, from Anthropic",
              ].map((item) => (
                <li key={item} className="flex gap-3">
                  <span
                    aria-hidden="true"
                    className="bg-foreground-2 mt-[0.6em] size-1 shrink-0 rounded-full"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <figure>
            <Card className="gap-0 py-0" inert>
              <CardSection className="py-3.5">
                <p className="text-heading">Assistant</p>
              </CardSection>
              <CardSection className="space-y-5 text-[0.875rem]">
                <p className="bg-primary text-primary-foreground ml-auto w-fit max-w-[85%] rounded-xl px-4 py-3">
                  Invoice Foxglove for Harbour Lights. Worked Monday to
                  Thursday, 3 hours over on Thursday, travelled home Friday.
                </p>
                <div className="max-w-[92%]">
                  <p>
                    Drafted for <strong className="font-semibold">Foxglove Pictures</strong>{" "}
                    at their saved terms. Have a look before you send it.
                  </p>
                  <div className="rounded-panel shadow-raised bg-card mt-3">
                    <div className="border-border flex items-center justify-between gap-3 border-b px-3.5 py-2.5">
                      <span className="text-label font-medium">
                        Harbour Lights Pilot
                      </span>
                      <span className="text-caption text-foreground-2 flex items-center gap-1.5">
                        <span className="inset-ring-muted-foreground size-[7px] rounded-full inset-ring-[1.5px]" />
                        Draft
                      </span>
                    </div>
                    <div className="px-3.5 pt-3">
                      <DayMarks days={DRAFT_STRIP} />
                    </div>
                    <dl className="text-label px-3.5 pt-1.5 pb-3">
                      {[
                        ["4 work days, 1 travel day", assistantDraft.days],
                        ["3h overtime", assistantDraft.overtime],
                        ["Per diems", assistantDraft.perDiems],
                      ].map(([label, amount]) => (
                        <div
                          key={label}
                          className="flex items-baseline justify-between py-1"
                        >
                          <dt className="text-foreground-2">{label}</dt>
                          <dd>
                            <Money amount={amount} />
                          </dd>
                        </div>
                      ))}
                      <div className="border-border mt-1.5 flex items-baseline justify-between border-t pt-2.5">
                        <dt className="font-medium">Total</dt>
                        <dd>
                          <Money amount={assistantDraft.total} />
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
                <p className="bg-primary text-primary-foreground ml-auto w-fit max-w-[85%] rounded-xl px-4 py-3">
                  Add {gbp(ASSISTANT_TAXI)} for a taxi.
                </p>
                <p className="max-w-[92%]">
                  Added as an expense. The draft is now{" "}
                  <Money amount={assistantDraft.withTaxi} />.
                </p>
              </CardSection>
              <CardSection className="py-3">
                <div className="bg-card shadow-control text-muted-foreground flex h-10 items-center rounded-[8px] px-3.5 text-[0.875rem]">
                  Ask about your invoices
                </div>
              </CardSection>
            </Card>
            <figcaption className="sr-only">
              An example conversation. Asked to invoice Foxglove Pictures for
              four work days, three hours of overtime and a travel day, the
              assistant drafts it at {gbp(assistantDraft.total)}, then adds a{" "}
              {gbp(ASSISTANT_TAXI)} taxi to make {gbp(assistantDraft.withTaxi)}.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* FAQ */}
      <section className={cn(SECTION, "pt-0 md:pt-0")} id="faq">
        <div className={cn(WRAP, "grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-20")}>
          <h2 className={H2}>Questions</h2>

          <Card className="gap-0 px-5 py-1 md:px-6">
            <Accordion className="w-full">
              {FAQ.map((faq, i) => (
                <AccordionItem key={faq.q} value={`item-${i}`}>
                  <AccordionTrigger className="text-[0.9375rem] font-medium hover:no-underline md:text-base">
                    {faq.q}
                  </AccordionTrigger>
                  <AccordionContent className="text-foreground-2 max-w-[62ch] pb-5 text-[0.9375rem] leading-relaxed">
                    {faq.a}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </Card>
        </div>
      </section>

      {/* Closing call to action */}
      <section className="pb-20 md:pb-28">
        <div className={WRAP}>
          <Card className="gap-0 px-6 py-10 md:flex-row md:items-end md:justify-between md:gap-10 md:px-12 md:py-14">
            <h2 className={cn(H2, "max-w-[18ch]")}>
              Mark the days. Download the invoice.
            </h2>
            <div className="mt-8 md:mt-0 md:text-right">
              <Button
                size="lg"
                className="h-11 w-full px-5 text-[0.9375rem] sm:w-auto"
                nativeButton={false}
                render={<Link href="/auth/signup">Create your account</Link>}
              />
              <p className="text-muted-foreground mt-3 text-sm">
                Free while Caley is in beta. No card required.
              </p>
            </div>
          </Card>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
