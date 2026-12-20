import XCTest
@testable import Caley

/// The legend under the invoice page's day strip must add up to the stored total, as the web's
/// `summaryTotals` test holds it.
final class JobSummaryTests: XCTestCase {
    private func line(_ description: String, _ quantity: Int, _ unit: Decimal) -> LineItem {
        LineItem(description: description, quantity: quantity, unitPrice: Amount(unit), cost: Amount(unit * Decimal(quantity)))
    }

    private func day(_ date: String, _ type: String, alsoTravel: String? = nil) -> InvoiceDay {
        InvoiceDay(id: date, date: date, type: type, alsoTravel: alsoTravel, direction: nil, overtimeHours: nil)
    }

    func testTheLegendAddsUpToTheStoredTotal() {
        let items = [
            line("Work Days", 3, 525), line("Travel Days", 3, 525), line("Dark days", 1, 525),
            line("Per Diems Travel Days", 4, 70), line("Per Diems Work Days", 2, 50), line("Parking", 1, 12.5),
        ]
        let overtime = [OvertimeEntry(date: "2026-09-11", hours: Amount(2), rateType: "1.5x"),
                        OvertimeEntry(date: "2026-09-11", hours: Amount(1), rateType: "2x")]
        let expenses = [line("Taxi", 1, 48.13)]
        let days = [day("2026-09-08", "travel"), day("2026-09-09", "travel"), day("2026-09-10", "work"),
                    day("2026-09-11", "work"), day("2026-09-12", "dark"), day("2026-09-13", "work", alsoTravel: "home")]

        let summary = JobSummary.make(items: items, overtime: overtime, expenses: expenses, days: days)
        // 1,575 + 1,575 + 525 + 262.50 overtime + 380 per diems + 60.63 expenses
        XCTAssertEqual(summary.total, Decimal(string: "4378.13"))
        XCTAssertEqual(summary.items.map(\.kind), [.work, .travel, .dark, .overtime, .perDiems, .expenses])
        XCTAssertEqual(summary.items.first?.detail, "3 days · 1 with travel")
        XCTAssertEqual(summary.items.first { $0.kind == .overtime }?.detail, "2h at 1.5× · 1h at 2×")
        XCTAssertEqual(summary.items.first { $0.kind == .overtime }?.amount, Decimal(string: "262.5"))
    }

    func testAPerDiemWithNoRateAndEmptyKindsAreLeftOut() {
        let items = [line("Work Days", 2, 400), line("Per Diems Work Days", 2, 0)]
        let summary = JobSummary.make(items: items, overtime: [], expenses: [], days: [day("2026-07-01", "work"), day("2026-07-02", "work")])
        XCTAssertEqual(summary.items.map(\.kind), [.work])
        XCTAssertEqual(summary.total, 800)
    }

    func testTheSpanReadsAsTheWebEditorsDoes() {
        let strip = StripDay.strip(billable: [
            BillableDay(date: "2026-07-08", type: "work"), BillableDay(date: "2026-07-10", type: "work"),
        ])
        XCTAssertEqual(strip.map(\.kind), [.work, .off, .work])
        XCTAssertEqual(StripDay.span(strip), "2 days, 8 to 10 Jul")
    }
}
