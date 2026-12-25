import Link from "next/link";

import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";

import { CaleyDemo } from "./caley-demo";
import { assistantDraft } from "./walkthrough";

// The entrance is decorative and lives in CSS (`rise-in`, globals.css), so the
// headline and CTAs are painted by the server HTML rather than waiting on
// hydration. `prefers-reduced-motion` is honoured by the utility itself.
const Hero = () => (
  <section className="relative">
    <div className="rise-in mx-auto max-w-6xl px-4 pt-28 md:px-8 md:pt-40">
      <h1 className="max-w-[16ch] text-[2.75rem] leading-[1.02] font-semibold tracking-[-0.04em] text-balance sm:text-6xl md:text-[4.5rem]">
        Invoicing for freelancers who bill by the day.
      </h1>

      <div className="mt-6 grid gap-x-12 gap-y-6 md:mt-8 md:grid-cols-[minmax(0,34rem)_auto] md:items-end md:justify-between">
        <p className="text-foreground-2 text-lg leading-relaxed text-pretty md:text-xl md:leading-relaxed">
          Mark the days you worked on a calendar. Caley prices them at your
          client&apos;s day rate, per diems and overtime, and makes the PDF.
        </p>

        <div className="md:text-right">
          <div className="flex flex-col gap-3 sm:flex-row md:justify-end">
            <Button
              size="lg"
              className="h-11 px-5 text-[0.9375rem]"
              nativeButton={false}
              render={<Link href="/auth/signup">Create your first invoice</Link>}
            />
            <Button
              variant="outline"
              size="lg"
              className="h-11 px-5 text-[0.9375rem]"
              nativeButton={false}
              render={<Link href="/auth/signin">Sign in</Link>}
            />
          </div>
          <p className="text-muted-foreground mt-3 text-sm">
            Free while Caley is in beta. No card required.
          </p>
        </div>
      </div>
    </div>

    {/* The hero's picture: Caley's editor painting a job, animated
        (Stageshow), drawn in the app's own surfaces. `inert` because it is
        a picture of the product, not the product; the figure's caption says
        what it shows. The host reserves the stage's height in CSS, so
        nothing below moves when it measures itself. */}
    <figure className="rise-in mx-auto mt-12 max-w-6xl px-4 [--rise-delay:0.2s] [--rise-distance:32px] [--rise-duration:0.9s] md:mt-16 md:px-8">
      <div className="cd-host" inert>
        <CaleyDemo />
      </div>
      <figcaption className="sr-only">
        Caley&apos;s invoice editor. Four work days and a travel day are
        painted on an October calendar, three hours of overtime go on the
        Thursday, and the bill beside it adds up to {formatCurrency(assistantDraft.total)}.
      </figcaption>
    </figure>
  </section>
);

export default Hero;
