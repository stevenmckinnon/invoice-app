/** What the editor posts for a one-day invoice, with `fields` on top */
export const testInvoiceBody = (fields: {
  invoiceNumber: string;
  clientId: string;
  [field: string]: unknown;
}) => ({
  invoiceDate: "2026-08-14",
  showName: "Show",
  fullName: "Freelancer",
  email: "freelancer@example.test",
  addressLine1: "1 Street",
  city: "Glasgow",
  postalCode: "G1 1AA",
  country: "United Kingdom",
  iban: "GB00TEST0000000000000",
  swiftBic: "TESTGB2L",
  days: [{ date: "2026-08-14", type: "work" }],
  customExpenseEntries: [],
  ...fields,
});
