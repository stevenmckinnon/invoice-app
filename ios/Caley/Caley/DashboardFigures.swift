import Foundation

/// Presentation figures for the dashboard's stat band and schedule, on top of `DashboardSummary`'s
/// rules (one currency, the UK tax year, outstanding = sent + overdue, drafts and void never counted).
/// The web's `dashboard-figures.ts` (`amountsUpTo`, `sameDayLastYear`, `averageOf`).
extension DashboardSummary {
    /// Today as a calendar day, in the phone's own zone, as the web reads `today`
    var today: String { DateOnly.isoLocal(now) }

    private var issuedEver: [InvoiceListItem] { inCurrency.filter { Self.countsAsInvoiced($0.status) } }

    /// The year's invoices that count, up to and including `cutoff` (all of them with none)
    func amountsUpTo(fy year: Int, cutoff: String?) -> [Decimal] {
        issuedEver
            .filter { $0.date.map(DateOnly.fyStart(of:)) == year }
            .filter { cutoff == nil || String($0.invoiceDate.prefix(10)) <= cutoff! }
            .map(\.totalAmount.value)
    }

    /// The same date a year earlier ("2026-12-20" → "2025-12-20"). 29 February stays the 29th,
    /// which still sorts between 28 February and 1 March.
    static func sameDayLastYear(_ day: String) -> String {
        guard let year = Int(day.prefix(4)) else { return day }
        return String(format: "%04d", year - 1) + day.dropFirst(4)
    }

    static func average(_ amounts: [Decimal]) -> Decimal? {
        amounts.isEmpty ? nil : amounts.reduce(0, +) / Decimal(amounts.count)
    }

    /// The average invoice this year (invoiced over the invoices that count), 0 with none
    var averageInvoice: Decimal { issuedInYear.isEmpty ? 0 : invoiced / Decimal(issuedInYear.count) }

    /// Year to date against the same point last year (or last year whole, for a past year).
    /// Comparing a part year with a whole one always looks like a decline.
    private var toDate: (current: [Decimal], previous: [Decimal]) {
        (amountsUpTo(fy: fy, cutoff: isCurrentFy ? today : nil),
         amountsUpTo(fy: fy - 1, cutoff: isCurrentFy ? Self.sameDayLastYear(today) : nil))
    }

    /// How much more (or less) the average invoice is than at the same point last year; nil with
    /// nothing to compare
    var averageChange: Decimal? {
        let (current, previous) = toDate
        guard let a = Self.average(current), let b = Self.average(previous) else { return nil }
        return a - b
    }

    /// Invoiced to date against the same point last year, as a percentage; nil with nothing last year
    var toDateChange: Double? {
        let (current, previous) = toDate
        let now = current.reduce(0, +)
        let then = previous.reduce(0, +)
        guard then > 0 else { return nil }
        return NSDecimalNumber(decimal: (now - then) / then * 100).doubleValue
    }

    /// "this point last year", or "2025/26" for a past year
    var changeAgainst: String { isCurrentFy ? "this point last year" : DateOnly.fyLabel(fy - 1) }

    /// "this year", or "in 2025/26"
    var yearWords: String { isCurrentFy ? "this year" : "in \(DateOnly.fyLabel(fy))" }

    /// Days since an invoice's date: there's no due date, so this is age, not lateness
    func age(of invoice: InvoiceListItem) -> Int {
        max(0, YearSchedule.daysBetween(String(invoice.invoiceDate.prefix(10)), today))
    }

    /// What's owed in the year shown, oldest first
    var unpaidOldestFirst: [InvoiceListItem] {
        outstandingInvoices.sorted { age(of: $0) > age(of: $1) }
    }

    /// The paid share of invoiced, 0 to 100, rounded
    var paidShare: Int {
        guard invoiced > 0 else { return 0 }
        return Int((NSDecimalNumber(decimal: paid / invoiced).doubleValue * 100).rounded())
    }
}
