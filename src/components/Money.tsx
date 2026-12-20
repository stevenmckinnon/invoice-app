import { cn, formatCurrency } from "@/lib/utils";

/**
 * An amount of money, presented the design's way: in ink, tabular and
 * narrowed figures, the pence lighter on the big sizes. Presentation only:
 * the value is formatted by `formatCurrency` exactly as everywhere else.
 *
 *   import { Money } from "@/components/Money";
 *
 *   <Money amount={invoice.totalAmount} currency={invoice.currency} size="hero" />
 *   <Money amount={paid} size="figure" />            // stat figures, totals
 *   <Money amount={line.amount} />                   // body: table cells, lines
 *   <Money amount={draftTotal} muted />              // not counted (drafts)
 *   <Money amount={inv.totalAmount} struck />        // a void invoice
 *
 * size  "hero"   52px (42 on phones), width 82: the one big figure on a page
 *       "figure" 26px (22 on phones), width 85: stat figures, the bill total
 *       "body"   inherits the size around it, width 92 (default)
 * Pence are lighter on hero and figure; in body text the whole amount is
 * ink, as in the design's tables. `lightPence` overrides either way.
 *
 * The accessible name is the plain amount ("£3,748.13"): the parts are
 * adjacent spans with no separator, so a screen reader reads one figure.
 */
interface MoneyProps {
  amount: number | string;
  /** ISO 4217 code; GBP if omitted */
  currency?: string;
  size?: "hero" | "figure" | "body";
  /** Meta colour, for amounts that aren't counted (drafts) */
  muted?: boolean;
  /** Struck through in the meta colour, for void invoices */
  struck?: boolean;
  lightPence?: boolean;
  className?: string;
}

const SIZE = {
  hero: "text-hero figures-hero font-semibold",
  figure: "text-figure figures-figure font-semibold",
  body: "figures font-semibold",
} as const;

/** "£14,778.13" → ["£14,778", ".13"]. en-GB always uses "." for decimals */
const splitPence = (formatted: string): [string, string] => {
  const dot = formatted.lastIndexOf(".");
  return dot === -1
    ? [formatted, ""]
    : [formatted.slice(0, dot), formatted.slice(dot)];
};

export const Money = ({
  amount,
  currency = "GBP",
  size = "body",
  muted = false,
  struck = false,
  lightPence,
  className,
}: MoneyProps) => {
  const value = typeof amount === "string" ? Number(amount) : amount;
  const [whole, pence] = splitPence(formatCurrency(value, currency));
  const quiet = muted || struck;
  const lighter = !quiet && (lightPence ?? size !== "body");

  return (
    <span
      data-slot="money"
      className={cn(
        "whitespace-nowrap",
        SIZE[size],
        quiet ? "text-muted-foreground font-medium" : "text-foreground",
        struck && "line-through decoration-1",
        className,
      )}
    >
      {whole}
      {pence && (
        <span className={cn(lighter && "text-muted-foreground font-medium")}>
          {pence}
        </span>
      )}
    </span>
  );
};
