import { renderDocument } from "@formepdf/core";
import { Document, Page, View, Text, Table, Row, Cell, Fixed } from "@formepdf/react";

import type { InvoiceTerms } from "@/lib/billing";
import type { StoredDay } from "@/lib/day-strip";
import { deriveOvertimeHourlyRate, overtimeEntryCost, overtimeMultiplier } from "@/lib/overtime";
import { generateCaleyInvoicePdf } from "@/lib/pdf-caley";

// Helper to format date without timezone conversion
const formatDateGB = (date: Date | string): string => {
  const d = typeof date === "string" ? new Date(date + "T00:00:00") : date;
  return d.toLocaleDateString("en-GB", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
};

const formatDateGBShort = (date: Date | string): string => {
  const d = typeof date === "string" ? new Date(date + "T00:00:00") : date;
  return d.toLocaleDateString("en-GB");
};

export type InvoiceLine = {
  description: string;
  quantity: number;
  unitPrice: number;
  cost?: number;
};

export type OvertimeEntry = {
  date: Date;
  hours: number;
  rateType: "1.5x" | "2x";
  description?: string;
};

export type CustomExpenseEntry = {
  description: string;
  quantity: number;
  unitPrice: number;
  cost: number;
};

export type InvoicePdfInput = {
  invoiceNumber: string;
  invoiceDate: Date;
  showName: string;

  fullName: string;
  email: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state?: string;
  postalCode: string;
  country: string;

  // Client
  clientName?: string;
  clientAddress1?: string;
  clientAddress2?: string;
  clientCity?: string;
  clientState?: string;
  clientPostalCode?: string;
  clientCountry?: string;
  attentionTo?: string;

  /** Empty on a UK invoice paid by sort code and account number */
  iban: string;
  swiftBic: string;
  accountNumber?: string;
  sortCode?: string;
  bankAddress?: string;
  dateOfBirth?: string | Date;
  currency?: string;

  // Itemized lines
  items: InvoiceLine[];
  overtimeEntries: OvertimeEntry[];
  customExpenseEntries: CustomExpenseEntry[];

  notes?: string;

  /** The stored total: the PDF prints it, so it can't differ from the page */
  totalAmount: number;

  /** Day-based invoices: the dated days and the terms they were priced at */
  days?: StoredDay[];
  terms?: InvoiceTerms | null;
};

/** Adds the lines up; the total is the stored one when the invoice has one */
export const calculateInvoiceTotals = (
  input: Omit<InvoicePdfInput, "totalAmount"> & { totalAmount?: number },
) => {
  const currency = input.currency || "GBP";
  const regularRate = deriveOvertimeHourlyRate(input.items);

  const normalized = input.items.map((it) => ({
    ...it,
    cost: typeof it.cost === "number" ? it.cost : it.quantity * it.unitPrice,
  }));

  const overtimeTotal = input.overtimeEntries.reduce(
    (sum, entry) => sum + overtimeEntryCost(entry, regularRate),
    0,
  );

  const customExpensesTotal = input.customExpenseEntries.reduce(
    (sum, entry) => sum + entry.cost,
    0,
  );

  const itemsTotal = normalized.reduce((sum, it) => sum + (it.cost ?? 0), 0);
  const totalAmount =
    input.totalAmount ?? itemsTotal + overtimeTotal + customExpensesTotal;

  return {
    currency,
    regularRate,
    items: normalized,
    overtimeEntries: input.overtimeEntries,
    customExpenseEntries: input.customExpenseEntries,
    itemsTotal,
    overtimeTotal,
    customExpensesTotal,
    totalAmount,
  };
};

export const PDF_TEMPLATES = ["caley", "classic", "modern", "minimal"] as const;
export type PdfTemplate = (typeof PDF_TEMPLATES)[number];

type Totals = ReturnType<typeof calculateInvoiceTotals>;

// The parts the classic, modern and minimal templates share. An optional field
// is tested with `value && ...`, so an empty string still draws a blank line.
const Footer = ({
  name,
  color,
  paddingHorizontal,
  paddingBottom,
}: {
  name: string;
  color: string;
  paddingHorizontal: number;
  paddingBottom: number;
}) => (
  <Fixed position="footer">
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        paddingHorizontal,
        paddingTop: 8,
        paddingBottom,
      }}
    >
      <Text style={{ fontSize: 8, color }}>{name}</Text>
      <Text style={{ fontSize: 8, color }}>
        Page {"{{pageNumber}}"} of {"{{totalPages}}"}
      </Text>
    </View>
  </Fixed>
);

/** The From and To columns, for a row the template lays out */
const Parties = ({
  input,
  fromLabel,
  toLabel,
  labelSize = 9,
  labelColor,
  nameSize = 11,
  textColor,
  mutedTextColor,
  dobMargin = 6,
}: {
  input: InvoicePdfInput;
  fromLabel: string;
  toLabel: string;
  labelSize?: number;
  labelColor: string;
  nameSize?: number;
  textColor: string;
  mutedTextColor: string;
  dobMargin?: number;
}) => {
  const label = { fontSize: labelSize, fontWeight: "bold", color: labelColor } as const;
  const name = { fontSize: nameSize, fontWeight: "bold", color: textColor, marginTop: 6 } as const;
  const line = { fontSize: 9, color: textColor };
  const spacedLine = { ...line, marginTop: 2 };

  return (
    <>
      <View style={{ width: "45%" }}>
        <Text style={label}>{fromLabel}</Text>
        <Text style={name}>{input.fullName}</Text>
        <Text style={spacedLine}>{input.email}</Text>
        <Text style={spacedLine}>{input.addressLine1}</Text>
        {input.addressLine2 && <Text style={line}>{input.addressLine2}</Text>}
        <Text style={line}>
          {input.city}
          {input.state ? `, ${input.state}` : ""} {input.postalCode}
        </Text>
        <Text style={line}>{input.country}</Text>
        {input.dateOfBirth && (
          <Text style={{ fontSize: 8, color: mutedTextColor, marginTop: dobMargin }}>
            {`DOB: ${formatDateGBShort(input.dateOfBirth)}`}
          </Text>
        )}
      </View>
      <View style={{ width: "45%" }}>
        <Text style={label}>{toLabel}</Text>
        {input.clientName && <Text style={name}>{input.clientName}</Text>}
        {input.attentionTo && (
          <Text style={spacedLine}>{`Attn: ${input.attentionTo}`}</Text>
        )}
        {input.clientAddress1 && <Text style={spacedLine}>{input.clientAddress1}</Text>}
        {input.clientAddress2 && <Text style={line}>{input.clientAddress2}</Text>}
        {(input.clientCity || input.clientState || input.clientPostalCode) && (
          <Text style={line}>
            {[input.clientCity, input.clientState, input.clientPostalCode]
              .filter(Boolean)
              .join(", ")}
          </Text>
        )}
        {input.clientCountry && <Text style={line}>{input.clientCountry}</Text>}
      </View>
    </>
  );
};

/** The items, overtime and expenses, one table row each */
const tableRows = (
  totals: Totals,
  fmt: Intl.NumberFormat,
  rowStyle: { borderBottomWidth: number; borderColor: string },
  cellStyle: { padding?: number; paddingVertical?: number; fontSize: number; color: string },
) => {
  const row = (
    key: string,
    description: string,
    quantity: number | string,
    rate: number,
    amount: number,
  ) => (
    <Row key={key} style={rowStyle}>
      <Cell style={cellStyle}>{description}</Cell>
      <Cell style={cellStyle}>{quantity}</Cell>
      <Cell style={cellStyle}>{fmt.format(rate)}</Cell>
      <Cell style={{ ...cellStyle, textAlign: "right" }}>{fmt.format(amount)}</Cell>
    </Row>
  );

  return [
    ...totals.items
      .filter((item) => item.quantity > 0)
      .map((item, i) =>
        row(`item-${i}`, item.description, item.quantity, item.unitPrice, item.cost),
      ),
    ...totals.overtimeEntries.map((entry, i) => {
      const hourlyRate = totals.regularRate * overtimeMultiplier(entry.rateType);
      return row(
        `ot-${i}`,
        `Overtime ${entry.rateType} - ${formatDateGBShort(entry.date)}`,
        `${entry.hours}h`,
        hourlyRate,
        entry.hours * hourlyRate,
      );
    }),
    ...totals.customExpenseEntries.map((entry, i) =>
      row(`exp-${i}`, entry.description, entry.quantity, entry.unitPrice, entry.cost),
    ),
  ];
};

const SubtotalRows = ({
  totals,
  fmt,
  textColor,
  mutedTextColor,
  suffix = "",
}: {
  totals: Totals;
  fmt: Intl.NumberFormat;
  textColor: string;
  mutedTextColor: string;
  suffix?: string;
}) => {
  const rows = [
    { label: "Items Subtotal", amount: totals.itemsTotal },
    { label: "Overtime Subtotal", amount: totals.overtimeTotal },
    { label: "Expenses Subtotal", amount: totals.customExpensesTotal },
  ].filter((row) => row.amount > 0);

  return (
    <>
      {rows.map(({ label, amount }) => (
        <View
          key={label}
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            paddingVertical: 3,
          }}
        >
          <Text style={{ fontSize: 9, color: mutedTextColor }}>{`${label}${suffix}`}</Text>
          <Text style={{ fontSize: 9, color: textColor }}>{fmt.format(amount)}</Text>
        </View>
      ))}
    </>
  );
};

const PaymentLines = ({
  input,
  fontSize,
  color,
  firstMargin,
}: {
  input: InvoicePdfInput;
  fontSize: number;
  color: string;
  firstMargin: number;
}) => {
  const line = { fontSize, color, marginTop: 2 };

  return (
    <>
      {input.iban && (
        <Text style={{ ...line, marginTop: firstMargin }}>{`IBAN: ${input.iban}`}</Text>
      )}
      {input.swiftBic && <Text style={line}>{`SWIFT/BIC: ${input.swiftBic}`}</Text>}
      {input.accountNumber && (
        <Text style={line}>{`Account Number: ${input.accountNumber}`}</Text>
      )}
      {input.sortCode && <Text style={line}>{`Sort Code: ${input.sortCode}`}</Text>}
      {input.bankAddress && (
        <Text style={line}>{`Bank Address: ${input.bankAddress}`}</Text>
      )}
    </>
  );
};

// Modern template — sidebar layout with an accent-colored header block.
const generateModernInvoicePdf = async (
  input: InvoicePdfInput,
  totals: Totals,
): Promise<Uint8Array> => {
  const accentColor = "#B36633"; // rgb(0.7, 0.4, 0.2)
  const secondaryColor = "#F2F2F7"; // rgb(0.95, 0.95, 0.97)
  const textColor = "#262626"; // rgb(0.15, 0.15, 0.15)
  const mutedTextColor = "#808080"; // rgb(0.5, 0.5, 0.5)
  const borderColor = "#E6E6E6"; // rgb(0.9, 0.9, 0.9)

  const fmt = new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: totals.currency,
  });

  const doc = (
    <Document title={`Invoice ${input.invoiceNumber}`} author={input.fullName}>
      <Page size="A4" margin={0}>
        <Footer
          name={input.fullName}
          color={mutedTextColor}
          paddingHorizontal={25}
          paddingBottom={16}
        />

        {/* The sidebar is pinned to the page, so it can run the full height
            while the details and table flow beside it at their own length */}
        <View style={{ flexDirection: "row" }}>
          <View
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: 170,
              height: 830,
              backgroundColor: secondaryColor,
            }}
          >
            <View
              style={{
                backgroundColor: accentColor,
                paddingHorizontal: 25,
                paddingTop: 45,
                paddingBottom: 20,
              }}
            >
              <Text style={{ fontSize: 28, fontWeight: "bold", color: "#ffffff" }}>
                INVOICE
              </Text>
              <Text
                style={{ fontSize: 14, fontWeight: "bold", color: "#ffffff", marginTop: 12 }}
              >
                {`#${input.invoiceNumber}`}
              </Text>
              <Text style={{ fontSize: 10, color: "#f2f2f2", marginTop: 4 }}>
                {formatDateGB(input.invoiceDate)}
              </Text>
            </View>

            <View style={{ paddingHorizontal: 25, paddingTop: 40 }}>
              <Text style={{ fontSize: 10, fontWeight: "bold", color: textColor }}>
                PAYMENT
              </Text>
              <Text
                style={{ fontSize: 10, fontWeight: "bold", color: textColor, marginBottom: 4 }}
              >
                DETAILS
              </Text>

              {input.iban && (
                <>
                  <Text
                    style={{ fontSize: 7, fontWeight: "bold", color: mutedTextColor, marginTop: 12 }}
                  >
                    IBAN
                  </Text>
                  <Text style={{ fontSize: 8, color: textColor, marginTop: 2 }}>
                    {input.iban}
                  </Text>
                </>
              )}

              {input.swiftBic && (
                <>
                  <Text
                    style={{ fontSize: 7, fontWeight: "bold", color: mutedTextColor, marginTop: 8 }}
                  >
                    SWIFT/BIC
                  </Text>
                  <Text style={{ fontSize: 8, color: textColor, marginTop: 2 }}>
                    {input.swiftBic}
                  </Text>
                </>
              )}

              {input.accountNumber && (
                <View style={{ marginTop: 8 }}>
                  <Text style={{ fontSize: 7, fontWeight: "bold", color: mutedTextColor }}>
                    ACCOUNT
                  </Text>
                  <Text style={{ fontSize: 8, color: textColor, marginTop: 2 }}>
                    {input.accountNumber}
                  </Text>
                </View>
              )}

              {input.sortCode && (
                <View style={{ marginTop: 8 }}>
                  <Text style={{ fontSize: 7, fontWeight: "bold", color: mutedTextColor }}>
                    SORT CODE
                  </Text>
                  <Text style={{ fontSize: 8, color: textColor, marginTop: 2 }}>
                    {input.sortCode}
                  </Text>
                </View>
              )}
            </View>
          </View>

          <View
            style={{
              flex: 1,
              marginLeft: 170,
              paddingHorizontal: 30,
              paddingTop: 32,
              paddingBottom: 20,
            }}
          >
            {input.showName && (
              <Text
                style={{ fontSize: 20, fontWeight: "bold", color: accentColor, marginBottom: 20 }}
              >
                {input.showName.toUpperCase()}
              </Text>
            )}

            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                marginBottom: 24,
              }}
            >
              <Parties
                input={input}
                fromLabel="FROM"
                toLabel="TO"
                labelColor={mutedTextColor}
                textColor={textColor}
                mutedTextColor={mutedTextColor}
              />
            </View>
          </View>
        </View>

        {/* Table lives outside the sidebar row: a Table forced to paginate
            inside a flex row pushes the whole row (and this table) onto the
            next page, leaving the first page blank. Indenting to align under
            the sidebar keeps the visual continuity without that bug. */}
        <View style={{ paddingLeft: 200, paddingRight: 50, paddingTop: 20 }}>
          <Table style={{ marginBottom: 20 }}>
              <Row header style={{ backgroundColor: secondaryColor }}>
                <Cell
                  style={{
                    width: "48%",
                    padding: 6,
                    fontSize: 9,
                    fontWeight: "bold",
                    color: textColor,
                  }}
                >
                  Description
                </Cell>
                <Cell
                  style={{ width: "14%", padding: 6, fontSize: 9, fontWeight: "bold", color: textColor }}
                >
                  Qty
                </Cell>
                <Cell
                  style={{ width: "19%", padding: 6, fontSize: 9, fontWeight: "bold", color: textColor }}
                >
                  Rate
                </Cell>
                <Cell
                  style={{
                    width: "19%",
                    padding: 6,
                    fontSize: 9,
                    fontWeight: "bold",
                    color: textColor,
                    textAlign: "right",
                  }}
                >
                  Amount
                </Cell>
              </Row>
              {tableRows(
                totals,
                fmt,
                { borderBottomWidth: 0.5, borderColor },
                { padding: 6, fontSize: 9, color: textColor },
              )}
            </Table>

            <View style={{ alignItems: "flex-end", marginBottom: 24 }}>
              <View style={{ width: 220 }}>
                <SubtotalRows
                  totals={totals}
                  fmt={fmt}
                  textColor={textColor}
                  mutedTextColor={mutedTextColor}
                />
                <View
                  style={{
                    backgroundColor: accentColor,
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                    flexDirection: "row",
                    justifyContent: "space-between",
                    marginTop: 8,
                  }}
                >
                  <Text style={{ fontSize: 12, fontWeight: "bold", color: "#ffffff" }}>
                    TOTAL
                  </Text>
                  <Text style={{ fontSize: 13, fontWeight: "bold", color: "#ffffff" }}>
                    {fmt.format(totals.totalAmount)}
                  </Text>
                </View>
              </View>
            </View>

          {input.notes && (
            <View>
              <Text style={{ fontSize: 10, fontWeight: "bold", color: accentColor }}>
                Notes
              </Text>
              <Text style={{ fontSize: 9, color: textColor, marginTop: 6 }}>
                {input.notes}
              </Text>
            </View>
          )}
        </View>
      </Page>
    </Document>
  );

  return renderDocument(doc);
};

// Minimal template — clean lines and separators, no color blocks.
const generateMinimalInvoicePdf = async (
  input: InvoicePdfInput,
  totals: Totals,
): Promise<Uint8Array> => {
  const textColor = "#1A1A1A"; // rgb(0.1, 0.1, 0.1)
  const mutedTextColor = "#666666"; // rgb(0.4, 0.4, 0.4)
  const lineColor = "#BFBFBF"; // rgb(0.75, 0.75, 0.75)
  const subtleLineColor = "#E6E6E6"; // rgb(0.9, 0.9, 0.9)

  const fmt = new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: totals.currency,
  });

  const doc = (
    <Document title={`Invoice ${input.invoiceNumber}`} author={input.fullName}>
      <Page size="A4" margin={0}>
        <Footer
          name={input.fullName}
          color={mutedTextColor}
          paddingHorizontal={60}
          paddingBottom={20}
        />

        <View style={{ paddingHorizontal: 60, paddingTop: 44 }}>
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "flex-end",
              paddingBottom: 16,
              borderBottomWidth: 0.5,
              borderColor: lineColor,
            }}
          >
            <Text style={{ fontSize: 32, fontWeight: "bold", color: textColor }}>
              INVOICE
            </Text>
            <Text style={{ fontSize: 12, color: mutedTextColor }}>
              {`#${input.invoiceNumber}`}
            </Text>
          </View>

          <View style={{ marginTop: 16 }}>
            {input.showName && (
              <Text
                style={{ fontSize: 16, fontWeight: "bold", color: textColor, marginBottom: 24 }}
              >
                {input.showName}
              </Text>
            )}

            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Parties
                input={input}
                fromLabel="From"
                toLabel="To"
                labelSize={8}
                labelColor={mutedTextColor}
                nameSize={10}
                textColor={textColor}
                mutedTextColor={mutedTextColor}
                dobMargin={4}
              />
            </View>

            <View
              style={{
                marginTop: 24,
                paddingTop: 16,
                borderTopWidth: 0.5,
                borderColor: subtleLineColor,
              }}
            >
              <Text style={{ fontSize: 9, color: mutedTextColor }}>
                {`Date: ${formatDateGB(input.invoiceDate)}`}
              </Text>
            </View>

            <Table style={{ marginTop: 16 }}>
              <Row header style={{ borderBottomWidth: 0.5, borderColor: lineColor }}>
                <Cell
                  style={{ width: "48%", paddingVertical: 6, fontSize: 9, fontWeight: "bold", color: textColor }}
                >
                  Description
                </Cell>
                <Cell
                  style={{ width: "14%", paddingVertical: 6, fontSize: 9, fontWeight: "bold", color: textColor }}
                >
                  Qty
                </Cell>
                <Cell
                  style={{ width: "19%", paddingVertical: 6, fontSize: 9, fontWeight: "bold", color: textColor }}
                >
                  Rate
                </Cell>
                <Cell
                  style={{
                    width: "19%",
                    paddingVertical: 6,
                    fontSize: 9,
                    fontWeight: "bold",
                    color: textColor,
                    textAlign: "right",
                  }}
                >
                  Amount
                </Cell>
              </Row>
              {tableRows(
                totals,
                fmt,
                { borderBottomWidth: 0.3, borderColor: subtleLineColor },
                { paddingVertical: 6, fontSize: 9, color: textColor },
              )}
            </Table>

            <View style={{ alignItems: "flex-end", marginTop: 16 }}>
              <View style={{ width: 220 }}>
                <SubtotalRows
                  totals={totals}
                  fmt={fmt}
                  textColor={textColor}
                  mutedTextColor={mutedTextColor}
                />
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    paddingTop: 10,
                    marginTop: 6,
                    borderTopWidth: 0.5,
                    borderColor: lineColor,
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: "bold", color: textColor }}>
                    Total
                  </Text>
                  <Text style={{ fontSize: 11, fontWeight: "bold", color: textColor }}>
                    {fmt.format(totals.totalAmount)}
                  </Text>
                </View>
              </View>
            </View>

            <View
              style={{
                marginTop: 20,
                paddingTop: 16,
                borderTopWidth: 0.5,
                borderColor: subtleLineColor,
              }}
            >
              <Text style={{ fontSize: 9, fontWeight: "bold", color: textColor }}>
                Payment Details
              </Text>
              <PaymentLines input={input} fontSize={8} color={textColor} firstMargin={8} />
            </View>

            {input.notes && (
              <View
                style={{
                  marginTop: 20,
                  paddingTop: 16,
                  borderTopWidth: 0.5,
                  borderColor: subtleLineColor,
                }}
              >
                <Text style={{ fontSize: 9, fontWeight: "bold", color: textColor }}>
                  Notes
                </Text>
                <Text style={{ fontSize: 9, color: textColor, marginTop: 8 }}>
                  {input.notes}
                </Text>
              </View>
            )}
          </View>
        </View>
      </Page>
    </Document>
  );

  return renderDocument(doc);
};

export const generateInvoicePdf = async (
  input: InvoicePdfInput,
  template: PdfTemplate = "caley",
): Promise<Uint8Array> => {
  const totals = calculateInvoiceTotals(input);

  // Route to appropriate template
  if (template === "caley") {
    return generateCaleyInvoicePdf(input, totals);
  }

  if (template === "modern") {
    return generateModernInvoicePdf(input, totals);
  }

  if (template === "minimal") {
    return generateMinimalInvoicePdf(input, totals);
  }


  return generateClassicInvoicePdf(input, totals);
};

// Classic template.
const generateClassicInvoicePdf = async (
  input: InvoicePdfInput,
  totals: Totals,
): Promise<Uint8Array> => {
  const primaryColor = "#334D80"; // rgb(0.2, 0.3, 0.5)
  const accentColor = "#6680B3"; // rgb(0.4, 0.5, 0.7)
  const textColor = "#333333"; // rgb(0.2, 0.2, 0.2)
  const lightGray = "#F2F2F2"; // rgb(0.95, 0.95, 0.95)
  const borderColor = "#D9D9D9"; // rgb(0.85, 0.85, 0.85)
  const mutedTextColor = "#808080";

  const fmt = new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: totals.currency,
  });

  const doc = (
    <Document title={`Invoice ${input.invoiceNumber}`} author={input.fullName}>
      <Page size="A4" margin={0}>
        <Footer
          name={input.fullName}
          color={mutedTextColor}
          paddingHorizontal={50}
          paddingBottom={20}
        />

        <View
          style={{
            backgroundColor: primaryColor,
            paddingHorizontal: 50,
            paddingVertical: 32,
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "flex-start",
          }}
        >
          <Text style={{ fontSize: 32, fontWeight: "bold", color: "#ffffff" }}>
            INVOICE
          </Text>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={{ fontSize: 14, fontWeight: "bold", color: "#ffffff" }}>
              #{input.invoiceNumber}
            </Text>
            <Text style={{ fontSize: 10, color: "#e5e7eb", marginTop: 4 }}>
              Date: {formatDateGB(input.invoiceDate)}
            </Text>
          </View>
        </View>

        <View style={{ paddingHorizontal: 50, paddingTop: 24 }}>
          {input.showName && (
            <View style={{ marginBottom: 20 }}>
              <Text style={{ fontSize: 9, fontWeight: "bold", color: accentColor }}>
                PROJECT
              </Text>
              <Text style={{ fontSize: 11, color: textColor, marginTop: 2 }}>
                {input.showName}
              </Text>
            </View>
          )}

          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              marginBottom: 30,
            }}
          >
            <Parties
              input={input}
              fromLabel="BILL FROM"
              toLabel="BILL TO"
              labelColor={accentColor}
              textColor={textColor}
              mutedTextColor={mutedTextColor}
            />
          </View>

          {/* Items, overtime, and custom expenses share one table — table
              headers repeat automatically if this overflows onto a new page. */}
          <Table style={{ marginBottom: 20 }}>
            <Row header style={{ backgroundColor: lightGray }}>
              <Cell
                style={{
                  width: "48%",
                  padding: 6,
                  fontSize: 9,
                  fontWeight: "bold",
                  color: textColor,
                }}
              >
                DESCRIPTION
              </Cell>
              <Cell
                style={{ width: "14%", padding: 6, fontSize: 9, fontWeight: "bold", color: textColor }}
              >
                QTY
              </Cell>
              <Cell
                style={{ width: "19%", padding: 6, fontSize: 9, fontWeight: "bold", color: textColor }}
              >
                RATE
              </Cell>
              <Cell
                style={{
                  width: "19%",
                  padding: 6,
                  fontSize: 9,
                  fontWeight: "bold",
                  color: textColor,
                  textAlign: "right",
                }}
              >
                AMOUNT
              </Cell>
            </Row>
            {tableRows(
              totals,
              fmt,
              { borderBottomWidth: 0.5, borderColor },
              { padding: 6, fontSize: 9, color: textColor },
            )}
          </Table>

          <View style={{ alignItems: "flex-end", marginBottom: 24 }}>
            <View style={{ width: 220 }}>
              <SubtotalRows
                totals={totals}
                fmt={fmt}
                textColor={textColor}
                mutedTextColor={mutedTextColor}
                suffix=":"
              />
              <View
                style={{
                  backgroundColor: primaryColor,
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  flexDirection: "row",
                  justifyContent: "space-between",
                  marginTop: 8,
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: "bold", color: "#ffffff" }}>
                  TOTAL
                </Text>
                <Text style={{ fontSize: 12, fontWeight: "bold", color: "#ffffff" }}>
                  {fmt.format(totals.totalAmount)}
                </Text>
              </View>
            </View>
          </View>

          <View>
            <Text style={{ fontSize: 10, fontWeight: "bold", color: accentColor }}>
              PAYMENT DETAILS
            </Text>
            <PaymentLines input={input} fontSize={9} color={textColor} firstMargin={6} />
          </View>

          {input.notes && (
            <View style={{ marginTop: 20 }}>
              <Text style={{ fontSize: 10, fontWeight: "bold", color: accentColor }}>
                NOTES
              </Text>
              <Text style={{ fontSize: 9, color: textColor, marginTop: 6 }}>
                {input.notes}
              </Text>
            </View>
          )}
        </View>
      </Page>
    </Document>
  );

  return renderDocument(doc);
};
