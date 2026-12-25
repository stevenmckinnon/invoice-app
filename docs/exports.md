# Exports

## Year-end export

`GET /api/invoices/export?year=2026` (cookie or bearer; no `year` means the current one) is a CSV of tax year 2026/27, 6 April 2026 to 5 April 2027, for an accountant: one row per invoice that has gone out (**drafts and void invoices are left out**), oldest first, with Invoice number, Invoice date (ISO), Client, Job, Status, Currency, Labour, Per diems, Expenses and Total. `src/lib/invoice-export.ts` is the pure part (`fyBounds`, `csvCell`, `buildInvoiceCsv`); the route is `src/app/api/invoices/export/route.ts`.

- **Amounts come from the stored rows, grouped as the invoice page groups them** (`summariseInvoice`: labour including overtime, per diems, expenses plus any other fee), and the total is the stored `totalAmount`. **Never use the `subtotalLabor/PerDiem/Travel` columns**: day-based invoices leave them at zero. The groups add up to the total, half pennies of overtime included; `export.test.ts` zeroes the subtotals on purpose to keep it that way. There's no Travel column because travel days sit inside labour and per diems. It exports amounts as they are (there's no VAT in Caley), one currency per row.
- **Safe to open in a spreadsheet**: text starting with `=`, `+`, `-` or `@` gets a leading apostrophe (a job called `=HYPERLINK(...)` would otherwise run), cells are quoted per RFC 4180, lines end CRLF and there's a UTF-8 byte order mark so Excel reads it right. `Cache-Control: private, no-store`.
- **Web**: an Export menu on the Invoices page lists the tax years that have invoices (`ExportMenu.tsx`). **iOS**: Account's "Export for your accountant" (`TaxYearExport.swift`) fetches it with the bearer token into a temp file named like the server's and opens the share sheet. `DiskCache.isCacheable` excludes `api/invoices/export`, which otherwise looks like an invoice's path.

## Full data export

`GET /api/account/export` (cookie or bearer) downloads everything the user has as JSON, `caley-export-YYYY-MM-DD.json`: `{ exportedAt, format: 1, account, profile (bank details and photo included), clients, invoices (lines, overtime, expenses, days, terms, status, paidAt, correctsId), pencils, chats }`. Built in `src/lib/account-export.ts` with named selects scoped to the user, so password hashes, sessions, OAuth tokens and rate-limit rows never appear; Decimals are strings as elsewhere. 5 downloads an hour per user (429 beyond). `export.test.ts` checks two users' data never mix and no key looks like a password, token, secret or hash.
