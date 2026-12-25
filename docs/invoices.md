# Invoices: data model, day billing and locking

## Data Model

Core models in `prisma/schema.prisma`:

- `User` — extended with profile fields (address, banking details like IBAN/SWIFT) used to pre-fill invoices
- `Invoice` — belongs to `User`, optionally to a `Client`. Has `InvoiceLineItem[]`, `OvertimeEntry[]`, `CustomExpenseEntry[]` and `InvoiceDay[]` relations, plus `terms` (a JSON snapshot of the client's billing terms; null on count-based invoices) and `correctsId` (the invoice this one replaces). Status: `draft | sent | paid | overdue | void`; see "Issued invoices are records" below. `paidAt` is when it was marked paid (see below). `invoiceNumber` is unique per user.
- `InvoiceDay` — one billed date of a day-based invoice; see "Invoices built from days" below
- `Client` — belongs to `User`, stores address and billing terms: `dayRate`, `perDiemWork`, `perDiemTravel`, the overtime tier (`overtimeTierHours`, `overtimeFirstRate`, `overtimeAfterRate`) and the travel + work rule (`travelWorkBill`, `travelWorkPerDiem`)

`totalAmount` is worked out by `billDays()` on every save and stored; pages, PDFs and exports read it back. `subtotalLabor`, `subtotalPerDiem` and `subtotalTravel` are legacy columns, always zero.

## Invoices built from days

New invoices are built from the **dated days** of a job, not typed counts. Every invoice is one of two kinds, **for life**:

- **Day-based** (`Invoice.terms` is set): its `InvoiceDay` rows (`work | travel | dark`, an optional `alsoTravel: out | home` for a work day that also had travel, `overtimeHours`) are the source of truth. A day off is the absence of a row. On every save, `billDays()` (`src/lib/billing.ts`) turns the days and the invoice's `terms` into the five standard line items, dated overtime entries and the total, written by `dayBillingWrites()` (`src/lib/day-invoice.ts`). The calendar editor (`src/components/invoice-editor/`), the API and the chat tools all go through it.
- **Count-based** (`terms` is null): invoices made before days existed. They keep their stored lines and are **never converted**, and their billing is **locked**: `POST` and `PUT` take days only, `PUT` refuses a count-based invoice, and its edit route shows a notes-only view. Status and notes change through `PATCH`. A mistake on one is fixed by issuing a corrected invoice. The old count form is gone; nothing can create a count-based invoice any more.

The rules live in one place, `billDays`. Work, travel and dark days bill at the day rate. **Dark days take the travel per diem.** A work day with travel bills per the client's rule (`Client.travelWorkBill` / `travelWorkPerDiem`, default: both a work and a travel day, with the travel per diem). Overtime is day rate ÷ 10 an hour, split by the client's tier **per day**; no tier means all of it at 1.5×. Rates never vary by job for a client, so the form has no rate fields.

`Invoice.terms` is a **snapshot** of the client's terms when the invoice was created. Editing an invoice keeps it; only switching client re-prices. A later change to a client's rates never re-prices a sent invoice.

Pages read money from the **stored** rows (`summariseInvoice`, `src/lib/invoice-summary.ts`), never by re-billing in the browser, so they can't disagree with the PDF. INV-2605 (a real invoice, £3,748.13) is pinned in the tests: if a change moves it, the change is wrong.

**`PUT` takes the whole invoice.** An optional field left out of the body is cleared, which is how both editors send an emptied one. `PUT` and the assistant's `updateInvoiceDraft` replace the billing rows inside a transaction that starts with `lockDraft` (`src/lib/day-invoice.ts`), so two edits at once can't bill a draft twice, and one that was waiting while the invoice was sent is refused.

UI: the invoice page shows the paper document plus the day strip (`src/components/invoice/`); new and day-based invoices use the calendar editor (`src/components/invoice-editor/`), whose preview runs the same `billDays`. The invoice list draws each row's days with `DayMarks` (nothing for count-based invoices), lists the summary's currencies apart (`listSummary().totals`, never added) and tags an amount whose currency isn't the account's own (`mainCurrency`, both in `src/lib/invoice-list.ts`). A row's PDF action shows on hover or focus (always on touch); a void row has none. Phones get rows, not a table, and bulk changes there go through a Select mode.

**The editor says what it needs before the click, not after.** `profileGaps` (`src/lib/profile-readiness.ts`, shared with the assistant's `isProfileComplete`) names what a new invoice still needs from your profile (name, address, bank details), and the editor shows that as a notice at the top. Its link opens the profile in a **new tab** so the invoice in progress isn't lost; the editor reads the profile again when the tab regains focus, so the notice clears on return. Client and Job are marked required, "Before you can create it: …" appears once a day is painted, and Create invoice with something missing moves focus to the first problem (client, then job) with an inline message and `aria-invalid`.

**The job summary adds up.** The legend on the invoice page lists work, travel, dark, overtime, per diems and expenses (the last two only when there are some) with a Total, all from `summaryTotals` (`invoice-summary.ts`), which a test holds equal to the stored total. Pass `summariseInvoice` the stored `totalAmount`: overtime can come to half a penny, and the total decides which way it rounds. A per diem row with days but no rate (a client paid a travel per diem only) is left out rather than shown as £0.00.

## Issued invoices are records

A draft is yours to change or delete. Once it leaves draft its billing is locked and it can't be deleted. The rules are in one pure module, `src/lib/invoice-lifecycle.ts`, tested in `src/app/api/invoices/lifecycle.test.ts`; the status menu on iOS mirrors them (`InvoiceStatus.choices`).

- **Locked**: `PUT` and `DELETE` answer 409 on anything but a draft, and so does the assistant's `updateInvoiceDraft`. Notes still change through `PATCH`, and the edit route shows the notes-only view.
- **Status changes**: void is permanent. Sent or overdue can go back to draft, after a confirmation, for one marked by mistake (iOS's Undo after sharing relies on this); paid can't, though paid can go back to sent. So paid → sent → draft is possible: the lock stops accidents, it isn't an audit trail. Bulk `PATCH` skips invoices that can't make the change and doesn't count them.
- **Paid date**: `paidAt` is stamped when an invoice becomes paid, through any route (`PATCH`, bulk `PATCH`, `PUT`), and cleared if it goes back to sent or overdue; voiding keeps it, since the money came in. One rule, `paidAtAfter` (`invoice-lifecycle.ts`), and iOS's optimistic `InvoiceStore.setStatus` mirrors it. The one exception is Undo on the web: going back to paid sends the date the invoice had (`PATCH { status: "paid", paidAt }`, null if it had none), because stamping today would move the money to another month. `paidAt` is refused with any other status or in the future. Invoices paid before the column existed have none, so "paid in November" can't count them; nothing backfills a guess. The `invoice_paid_at` migration is additive: migrate Neon before merging.
- **Void** comes from its own confirmed action, never the status menu. A void invoice stays on record and keeps its number, is left out of dashboards, widgets, the assistant's totals and the export, and has no PDF (409), so it can't be sent by mistake. `INVOICE_STATUSES` (what you can choose and what dashboards list) deliberately excludes it; `VOID_STATUS` is separate.
- **Corrected invoice**: `POST /api/invoices` with `correctsId` creates the replacement as a **draft** and voids the original in one transaction. It starts from the original's job, days, expenses and date (so it stays in the same tax year), and bills at the original's `terms` unless the client changes (the preview takes the original's id as `invoiceId`, the same rule). Its note starts "Replaces invoice INV-…", which prints on the PDF. Refused on a draft, or while a correction that isn't void stands; that and a pencil's "already confirmed" are checked again inside the transaction, so two requests at once can't both pass. Web: `/invoices/new?corrects=<id>`. Deleting an unwanted correction leaves the original void; it can be corrected again.
- **Deploying**: the `invoice_corrections` migration is additive, so migrate Neon before merging as usual. **Older iOS builds can't decode `void`**: `InvoiceStatus` is a strict enum, so one void invoice makes their invoice list and widgets fail to load. Get the new build onto devices before voiding anything in production.
