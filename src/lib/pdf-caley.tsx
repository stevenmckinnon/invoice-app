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

let fonts: Array<{
  family: string;
  src: Uint8Array;
  fontWeight: number;
}> | null = null;

/** Satoshi and JetBrains Mono, as on the page; read once per server process */
const loadFonts = () =>
  (fonts ??= [
    [SANS, "Satoshi-Regular", 400],
    [SANS, "Satoshi-Bold", 700],
    [MONO, "JetBrainsMono-Regular", 400],
    [MONO, "JetBrainsMono-Bold", 700],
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
            fontSize: 9,
            color: MUTED,
            lineHeight: 1.45,
            textAlign: align,
          }}
        >
          {line}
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
      [
        "Travel",
        { backgroundColor: PRIMARY_TINT, ...outline(PRIMARY) },
      ],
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
          <Text style={{ flex: 1, fontSize: 9, color: INK, paddingRight: 10 }}>
            {line.description}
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
            <Text style={{ fontSize: 7.5, color: MUTED }}>
              {input.invoiceNumber} · {input.fullName}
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
                  fontSize: 10,
                  fontWeight: "bold",
                  color: INK,
                  textAlign: "right",
                }}
              >
                {input.fullName}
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
                  <Text style={{ fontSize: 9, fontWeight: "bold", color: INK }}>
                    {input.clientName}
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
              <Eyebrow>Project</Eyebrow>
              <Text style={{ fontSize: 9, fontWeight: "bold", color: INK }}>
                {input.showName}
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
              <Text style={{ fontSize: 9, color: INK, lineHeight: 1.45 }}>
                {input.notes}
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
                <Text style={{ fontSize: 8, color: MUTED, marginTop: 2 }}>
                  {input.fullName}
                </Text>
              </View>
              {payment.map(([label, value]) => (
                <View key={label} style={{ width: "33%", marginBottom: 6 }}>
                  <Text style={{ fontSize: 8, fontWeight: "bold", color: INK }}>
                    {label}
                  </Text>
                  <Text
                    style={{
                      fontFamily: label === "Bank address" ? SANS : MONO,
                      fontSize: 8,
                      color: MUTED,
                      marginTop: 2,
                    }}
                  >
                    {value}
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
