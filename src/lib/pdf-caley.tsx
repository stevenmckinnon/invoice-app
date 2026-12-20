import { renderDocument } from "@formepdf/core";
import { Document, Fixed, Page, Text, View } from "@formepdf/react";
import { readFileSync } from "node:fs";
import path from "node:path";

import { type StripDay, shortDateList, toStripDays } from "@/lib/day-strip";
import { summariseInvoice, type SummaryLine } from "@/lib/invoice-summary";
import type { InvoicePdfInput, calculateInvoiceTotals } from "@/lib/pdf";

/*
 * The "Caley" template: the invoice page's paper, on A4. Same order and the
 * same grouped lines (read through summariseInvoice, so the PDF can't
 * disagree with the page), the same mini schedule. Colours are the page's
 * tokens as flat print-safe hex, and the fonts are the page's too: Satoshi for
 * text, JetBrains Mono for figures.
 */
const FONT_DIR = path.join(process.cwd(), "src/fonts/pdf");
const SANS = "Satoshi";
const MONO = "JetBrains Mono";
/** Noto Sans (SIL OFL, src/fonts/pdf/OFL.txt): Latin, Greek, Cyrillic, Vietnamese */
export const FALLBACK_SANS = "Noto Sans";

/*
 * Every character Satoshi draws (its cmap, the same in both weights), as
 * inclusive code point ranges. It is Latin only, about 430 glyphs.
 */
// prettier-ignore
const SATOSHI_RANGES: Array<[number, number]> = [
  [0x20, 0x7e], [0xa0, 0xa9], [0xab, 0xac], [0xae, 0xb9], [0xbb, 0x123],
  [0x126, 0x12b], [0x12e, 0x131], [0x134, 0x137], [0x139, 0x148],
  [0x14a, 0x14d], [0x150, 0x16b], [0x16e, 0x17e], [0x192, 0x192],
  [0x1fa, 0x1ff], [0x218, 0x21b], [0x237, 0x237], [0x2c6, 0x2c7],
  [0x2d8, 0x2dd], [0x300, 0x304], [0x306, 0x308], [0x30a, 0x30c],
  [0x312, 0x312], [0x326, 0x327], [0x335, 0x335], [0x337, 0x338],
  [0x3a9, 0x3a9], [0x3c0, 0x3c0], [0x1e80, 0x1e85], [0x1ef2, 0x1ef3],
  [0x2013, 0x2014], [0x2018, 0x201a], [0x201c, 0x201e], [0x2020, 0x2022],
  [0x2026, 0x2026], [0x2030, 0x2030], [0x2032, 0x2032], [0x2039, 0x203a],
  [0x2042, 0x2042], [0x2044, 0x2044], [0x2070, 0x2070], [0x2074, 0x2079],
  [0x2080, 0x2089], [0x20ac, 0x20ac], [0x2116, 0x2117], [0x2122, 0x2122],
  [0x212e, 0x212e], [0x215b, 0x215e], [0x2190, 0x2199], [0x2202, 0x2202],
  [0x2205, 0x2206], [0x220f, 0x220f], [0x2211, 0x2212], [0x221a, 0x221a],
  [0x221e, 0x221e], [0x222b, 0x222b], [0x2248, 0x2248], [0x2260, 0x2260],
  [0x2264, 0x2265], [0x25a0, 0x25a1], [0x25b2, 0x25b3], [0x25ca, 0x25cb],
  [0x25cf, 0x25cf], [0x262e, 0x262e], [0x2713, 0x2713], [0xfb00, 0xfb04],
];

const satoshiHas = (codePoint: number) =>
  // Line breaks and tabs are layout, not glyphs
  codePoint < 0x20 ||
  SATOSHI_RANGES.some(([from, to]) => codePoint >= from && codePoint <= to);

/*
 * The blocks Noto Sans covers: Latin, IPA, Greek, Cyrillic and their
 * extensions (Vietnamese is in Latin Extended Additional), punctuation,
 * currency and letterlike symbols.
 */
// prettier-ignore
const NOTO_RANGES: Array<[number, number]> = [
  [0x20, 0x52f], [0x1d00, 0x1fff], [0x2000, 0x215f], [0x2c60, 0x2c7f],
  [0x2de0, 0x2e5d], [0xa640, 0xa7ff], [0xab30, 0xab6b], [0xfb00, 0xfb06],
  [0xfe20, 0xfe2f], [0xfffc, 0xfffd],
];

/**
 * The text as the PDF can draw it. A character no embedded font has (CJK,
 * emoji) becomes "?": left in, the engine draws its own "?" but advances by
 * less than its width, so it overprints the next letter. An emoji
 * presentation selector has nothing to show and is dropped.
 */
export const drawable = (text: string | null | undefined) => {
  let out = "";
  for (const char of text ?? "") {
    const codePoint = char.codePointAt(0)!;
    if (codePoint === 0xfe0f) continue;
    out +=
      satoshiHas(codePoint) ||
      NOTO_RANGES.some(([from, to]) => codePoint >= from && codePoint <= to)
        ? char
        : "?";
  }
  return out;
};

/**
 * The font for one run of text, as `drawable` leaves it: Satoshi whenever it
 * has every character, else Noto Sans for the whole run, so a Greek,
 * Cyrillic or Vietnamese name is drawn in one face rather than Satoshi with
 * Noto letters dropped in.
 */
export const fontFor = (text: string | null | undefined) => {
  for (const char of drawable(text)) {
    if (!satoshiHas(char.codePointAt(0)!)) return FALLBACK_SANS;
  }
  return SANS;
};

/** The style for a run of sans text */
const sans = (text: string | null | undefined) => ({
  fontFamily: fontFor(text),
});

let fonts: Array<{
  family: string;
  src: Uint8Array;
  fontWeight: number;
}> | null = null;

/**
 * Satoshi and JetBrains Mono, as on the page, and Noto Sans for text Satoshi
 * can't draw; read once per server process
 */
const loadFonts = () =>
  (fonts ??= [
    [SANS, "Satoshi-Regular", 400],
    [SANS, "Satoshi-Bold", 700],
    [MONO, "JetBrainsMono-Regular", 400],
    [MONO, "JetBrainsMono-Bold", 700],
    [FALLBACK_SANS, "NotoSans-Regular", 400],
    [FALLBACK_SANS, "NotoSans-Bold", 700],
  ].map(([family, file, fontWeight]) => ({
    family: family as string,
    src: new Uint8Array(readFileSync(path.join(FONT_DIR, `${file}.ttf`))),
    fontWeight: fontWeight as number,
  })));

const INK = "#0F1A24";
const MUTED = "#5C6670";
const RULE = "#E4E1D8";
const PRIMARY = "#1F66A8";
const PRIMARY_TINT = "#DCE8F4";
const WARNING = "#B0610A";
const WARNING_TINT = "#F6E3CC";

const MARGIN = 44;
const CELL = 20;

/*
 * formepdf strokes a border centred on the box's edge, so half of it lands
 * outside: a bordered 20pt box draws 20.75pt wide beside a 20pt solid one.
 * Inset bordered boxes by half the stroke (and take the stroke off any fixed
 * size) so their outer edge meets the solid blocks' edge.
 */
const STROKE = 0.75;
const outline = (color: string) => ({
  borderWidth: STROKE,
  borderColor: color,
  margin: STROKE / 2,
});

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const dayMonth = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

const Eyebrow = ({ children }: { children: string }) => (
  <Text
    style={{
      fontSize: 7,
      fontWeight: "bold",
      color: MUTED,
      letterSpacing: 1.2,
      marginBottom: 5,
    }}
  >
    {children.toUpperCase()}
  </Text>
);

const Block = ({
  lines,
  align = "left",
}: {
  lines: Array<string | undefined>;
  align?: "left" | "right";
}) => (
  <View>
    {lines
      .map((line) => line?.trim())
      .filter(Boolean)
      .map((line, i) => (
        <Text
          key={i}
          style={{
            ...sans(line),
            fontSize: 9,
            color: MUTED,
            lineHeight: 1.45,
            textAlign: align,
          }}
        >
          {drawable(line)}
        </Text>
      ))}
  </View>
);

/** One day as a block, with its overtime stood on top */
const ScheduleDay = ({
  day,
  overtime,
  first,
}: {
  day: StripDay;
  overtime: number;
  first: boolean;
}) => {
  // A long job crosses months, so the first of each one says which
  const dayOfMonth = Number(day.date.slice(8, 10));
  const month =
    first || dayOfMonth === 1 ? MONTHS[Number(day.date.slice(5, 7)) - 1] : null;
  const fill =
    day.type === "work"
      ? { backgroundColor: PRIMARY }
      : day.type === "travel"
        ? { backgroundColor: PRIMARY_TINT, ...outline(PRIMARY) }
        : day.type === "dark"
          ? outline(MUTED)
          : { borderBottomWidth: 0.75, borderColor: RULE };
  const outlined = day.type === "travel" || day.type === "dark";
  return (
    <View style={{ width: CELL + 4, paddingRight: 4, paddingBottom: 6 }}>
      <View style={{ height: 9, justifyContent: "flex-end" }}>
        {overtime > 0 && (
          <View
            style={{
              height: Math.min(8, 2 + overtime * 1.2) - STROKE,
              backgroundColor: WARNING_TINT,
              ...outline(WARNING),
            }}
          />
        )}
      </View>
      <View
        style={{
          height: outlined ? 9 - STROKE : 9,
          flexDirection: day.alsoTravel === "home" ? "row-reverse" : "row",
          ...fill,
        }}
      >
        {day.alsoTravel && (
          <View style={{ width: 5, backgroundColor: PRIMARY_TINT }} />
        )}
      </View>
      <Text
        style={{
          fontFamily: MONO,
          fontSize: 6.5,
          color: MUTED,
          textAlign: "center",
          marginTop: 2,
        }}
      >
        {dayOfMonth}
      </Text>
      {month && (
        <Text
          style={{
            fontFamily: MONO,
            fontSize: 6.5,
            color: MUTED,
            textAlign: "center",
          }}
        >
          {month}
        </Text>
      )}
    </View>
  );
};

const Legend = () => (
  <View style={{ flexDirection: "row", marginTop: 2 }}>
    {[
      ["Work", { backgroundColor: PRIMARY }],
      ["Travel", { backgroundColor: PRIMARY_TINT, ...outline(PRIMARY) }],
      ["Dark", outline(MUTED)],
      ["Overtime", { backgroundColor: WARNING_TINT, ...outline(WARNING) }],
    ].map(([label, swatch]) => (
      <View
        key={label as string}
        style={{ flexDirection: "row", alignItems: "center", paddingRight: 14 }}
      >
        <View style={{ width: 14, paddingRight: 6 }}>
          <View
            style={{
              width: label === "Work" ? 8 : 8 - STROKE,
              height: label === "Work" ? 6 : 6 - STROKE,
              ...(swatch as object),
            }}
          />
        </View>
        <Text style={{ fontSize: 7, color: MUTED }}>{label as string}</Text>
      </View>
    ))}
  </View>
);

const COLS = { qty: 52, rate: 66, amount: 80 };

const Cell = ({
  children,
  width,
  muted,
  bold,
}: {
  children: string;
  width: number;
  muted?: boolean;
  bold?: boolean;
}) => (
  <Text
    style={{
      fontFamily: MONO,
      width,
      textAlign: "right",
      fontSize: 9,
      fontWeight: bold ? "bold" : "normal",
      color: muted ? MUTED : INK,
    }}
  >
    {children}
  </Text>
);

/** The figures' column names, in the section labels' muted small caps */
const ColumnHeads = () => (
  <View wrap={false} style={{ flexDirection: "row", marginTop: 18 }}>
    <Text style={{ flex: 1 }}>{""}</Text>
    {(
      [
        ["Qty", COLS.qty],
        ["Rate", COLS.rate],
        ["Amount", COLS.amount],
      ] as const
    ).map(([label, width]) => (
      <Text
        key={label}
        style={{
          width,
          textAlign: "right",
          fontSize: 7,
          fontWeight: "bold",
          color: MUTED,
          letterSpacing: 1.2,
        }}
      >
        {label.toUpperCase()}
      </Text>
    ))}
  </View>
);

const LineGroup = ({
  title,
  lines,
  fmt,
}: {
  title: string;
  lines: SummaryLine[];
  fmt: Intl.NumberFormat;
}) =>
  lines.length ? (
    <View style={{ marginTop: 14 }}>
      <Eyebrow>{title}</Eyebrow>
      {lines.map((line, i) => (
        <View
          key={i}
          wrap={false}
          style={{
            flexDirection: "row",
            alignItems: "flex-start",
            paddingVertical: 4.5,
            borderTopWidth: 0.5,
            borderColor: RULE,
          }}
        >
          <Text
            style={{
              ...sans(line.description),
              flex: 1,
              fontSize: 9,
              color: INK,
              paddingRight: 10,
            }}
          >
            {drawable(line.description)}
            {line.dates?.length ? (
              <Text style={{ color: MUTED }}>
                {" · "}
                {shortDateList(line.dates)}
              </Text>
            ) : (
              ""
            )}
          </Text>
          <Cell width={COLS.qty}>{`${line.qty}${line.unit ?? ""}`}</Cell>
          <Cell width={COLS.rate} muted>
            {fmt.format(line.rate)}
          </Cell>
          <Cell width={COLS.amount}>{fmt.format(line.amount)}</Cell>
        </View>
      ))}
    </View>
  ) : null;

export const generateCaleyInvoicePdf = async (
  input: InvoicePdfInput,
  totals: ReturnType<typeof calculateInvoiceTotals>,
): Promise<Uint8Array> => {
  const fmt = new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: totals.currency,
  });

  const storedDays = input.days ?? [];
  const summary = summariseInvoice({
    items: totals.items,
    overtimeEntries: totals.overtimeEntries,
    customExpenseEntries: totals.customExpenseEntries,
    days: storedDays,
    terms: input.terms,
  });
  const days = toStripDays(storedDays);
  const overtime = new Map<string, number>();
  for (const e of totals.overtimeEntries) {
    const date = e.date.toISOString().slice(0, 10);
    overtime.set(date, (overtime.get(date) ?? 0) + e.hours);
  }

  const payment = [
    ["IBAN", input.iban],
    ["SWIFT / BIC", input.swiftBic],
    // Sort code first, the way UK bank details are written
    ["Sort code", input.sortCode],
    ["Account no.", input.accountNumber],
    ["Bank address", input.bankAddress],
  ].filter(([, value]) => value);

  const groups = [
    summary.labour,
    summary.perDiems,
    summary.other,
    summary.expenses,
  ];

  const schedule = (
    <View wrap={false}>
      <Eyebrow>Schedule</Eyebrow>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {days.map((day, i) => (
          <ScheduleDay
            key={day.date}
            first={i === 0}
            day={day}
            overtime={overtime.get(day.date) ?? 0}
          />
        ))}
      </View>
      <Legend />
    </View>
  );

  const doc = (
    <Document
      title={`Invoice ${input.invoiceNumber}`}
      author={input.fullName}
      fonts={loadFonts()}
      style={{ fontFamily: SANS }}
    >
      <Page size="A4" margin={{ top: 48, right: 0, bottom: 20, left: 0 }}>
        <Fixed position="footer">
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              paddingHorizontal: MARGIN,
              paddingBottom: 20,
            }}
          >
            <Text
              style={{ ...sans(input.fullName), fontSize: 7.5, color: MUTED }}
            >
              {input.invoiceNumber} · {drawable(input.fullName)}
            </Text>
            <Text style={{ fontSize: 7.5, color: MUTED }}>
              Page {"{{pageNumber}}"} of {"{{totalPages}}"}
            </Text>
          </View>
        </Fixed>

        <View style={{ paddingHorizontal: MARGIN, paddingTop: 4 }}>
          <View
            style={{ flexDirection: "row", justifyContent: "space-between" }}
          >
            <View>
              <Eyebrow>Invoice</Eyebrow>
              <Text
                style={{
                  fontFamily: MONO,
                  fontSize: 22,
                  fontWeight: "bold",
                  color: INK,
                }}
              >
                {input.invoiceNumber}
              </Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text
                style={{
                  ...sans(input.fullName),
                  fontSize: 10,
                  fontWeight: "bold",
                  color: INK,
                  textAlign: "right",
                }}
              >
                {drawable(input.fullName)}
              </Text>
              <View style={{ alignItems: "flex-end" }}>
                <Block
                  align="right"
                  lines={[
                    input.email,
                    input.addressLine1,
                    input.addressLine2,
                    [input.city, input.state, input.postalCode]
                      .filter(Boolean)
                      .join(", "),
                    input.country,
                  ]}
                />
              </View>
            </View>
          </View>

          <View style={{ flexDirection: "row", marginTop: 20 }}>
            <View style={{ flex: 1.2, paddingRight: 16 }}>
              <Eyebrow>Billed to</Eyebrow>
              {input.clientName ? (
                <>
                  <Text
                    style={{
                      ...sans(input.clientName),
                      fontSize: 9,
                      fontWeight: "bold",
                      color: INK,
                    }}
                  >
                    {drawable(input.clientName)}
                  </Text>
                  <Block
                    lines={[
                      input.attentionTo
                        ? `Attn: ${input.attentionTo}`
                        : undefined,
                      input.clientAddress1,
                      input.clientAddress2,
                      [
                        input.clientCity,
                        input.clientState,
                        input.clientPostalCode,
                      ]
                        .filter(Boolean)
                        .join(", "),
                      input.clientCountry,
                    ]}
                  />
                </>
              ) : (
                <Text style={{ fontSize: 9, color: MUTED }}>—</Text>
              )}
            </View>
            <View style={{ flex: 1, paddingRight: 16 }}>
              <Eyebrow>Job</Eyebrow>
              <Text
                style={{
                  ...sans(input.showName),
                  fontSize: 9,
                  fontWeight: "bold",
                  color: INK,
                }}
              >
                {drawable(input.showName)}
              </Text>
              <View style={{ paddingTop: 12 }}>
                <Eyebrow>Date</Eyebrow>
                <Text style={{ fontSize: 9, color: INK }}>
                  {dayMonth(input.invoiceDate.toISOString().slice(0, 10))}
                </Text>
              </View>
            </View>
            {/* A short job's schedule sits beside the details; a long one
                needs the full width below */}
            {days.length > 0 && days.length <= 8 && (
              <View style={{ flex: 1.2 }}>{schedule}</View>
            )}
          </View>

          {days.length > 8 && <View style={{ marginTop: 18 }}>{schedule}</View>}

          {groups.some((g) => g.length) && <ColumnHeads />}
          <LineGroup title="Labour" lines={summary.labour} fmt={fmt} />
          <LineGroup title="Per diems" lines={summary.perDiems} fmt={fmt} />
          <LineGroup title="Other" lines={summary.other} fmt={fmt} />
          <LineGroup title="Expenses" lines={summary.expenses} fmt={fmt} />
          {groups.every((g) => !g.length) && (
            <Text style={{ fontSize: 9, color: MUTED, marginTop: 16 }}>
              Nothing billed on this invoice.
            </Text>
          )}

          <View
            wrap={false}
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              marginTop: 12,
              paddingTop: 10,
              borderTopWidth: 1.5,
              borderColor: INK,
            }}
          >
            <Text
              style={{
                fontSize: 7.5,
                fontWeight: "bold",
                color: INK,
                letterSpacing: 1.2,
              }}
            >
              TOTAL DUE
            </Text>
            <Text
              style={{
                fontFamily: MONO,
                fontSize: 18,
                fontWeight: "bold",
                color: INK,
              }}
            >
              {fmt.format(totals.totalAmount)}
            </Text>
          </View>

          {input.notes && (
            <View style={{ marginTop: 18 }} wrap={false}>
              <Eyebrow>Notes</Eyebrow>
              <Text
                style={{
                  ...sans(input.notes),
                  fontSize: 9,
                  color: INK,
                  lineHeight: 1.45,
                }}
              >
                {drawable(input.notes)}
              </Text>
            </View>
          )}

          {payment.length > 0 && (
            <View
              wrap={false}
              style={{
                marginTop: 16,
                paddingTop: 10,
                borderTopWidth: 0.5,
                borderColor: RULE,
                flexDirection: "row",
                flexWrap: "wrap",
              }}
            >
              <View style={{ width: "33%", marginBottom: 6 }}>
                <Text style={{ fontSize: 8, fontWeight: "bold", color: INK }}>
                  Pay to
                </Text>
                <Text
                  style={{
                    ...sans(input.fullName),
                    fontSize: 8,
                    color: MUTED,
                    marginTop: 2,
                  }}
                >
                  {drawable(input.fullName)}
                </Text>
              </View>
              {payment.map(([label, value]) => (
                <View key={label} style={{ width: "33%", marginBottom: 6 }}>
                  <Text style={{ fontSize: 8, fontWeight: "bold", color: INK }}>
                    {label}
                  </Text>
                  <Text
                    style={{
                      fontFamily:
                        label === "Bank address" ? fontFor(value) : MONO,
                      fontSize: 8,
                      color: MUTED,
                      marginTop: 2,
                    }}
                  >
                    {label === "Bank address" ? drawable(value) : value}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </Page>
    </Document>
  );

  return renderDocument(doc);
};
