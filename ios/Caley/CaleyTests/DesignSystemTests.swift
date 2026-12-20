import SwiftUI
import XCTest
@testable import Caley

/// The design system's pure parts: the invoice list's new `days`, the strip of day marks and how
/// it reads aloud, money split for its lighter pence, the dashboard's average and year-to-date
/// figures, and the typeface actually loading.
final class DesignSystemTests: XCTestCase {
    private func item(days: String?) throws -> InvoiceListItem {
        let field = days.map { ",\"days\":\($0)" } ?? ""
        let json = """
        {"id":"a","invoiceNumber":"INV-1","invoiceDate":"2026-09-14T00:00:00.000Z","showName":"Job","clientName":null,
         "totalAmount":"100.00","currency":"GBP","status":"sent","paidAt":null\(field)}
        """
        return try JSONDecoder().decode(InvoiceListItem.self, from: Data(json.utf8))
    }

    // MARK: Days on the invoice list

    func testDaysDecodeWhenPresent() throws {
        let invoice = try item(days: """
        [{"date":"2026-09-13T00:00:00.000Z","type":"travel","alsoTravel":null,"direction":"out","overtimeHours":null},
         {"date":"2026-09-14T00:00:00.000Z","type":"work","alsoTravel":"home","direction":null,"overtimeHours":"2.5"}]
        """)
        let days = try XCTUnwrap(invoice.days)
        XCTAssertEqual(days.count, 2)
        XCTAssertEqual(days[0].type, "travel")
        XCTAssertEqual(days[0].direction, "out")
        XCTAssertNil(days[0].overtimeHours)
        XCTAssertEqual(days[1].alsoTravel, "home")
        XCTAssertEqual(days[1].overtimeHours?.value, Decimal(string: "2.5"))
        // No id from the list: the date stands in
        XCTAssertEqual(days[1].id, "2026-09-14T00:00:00.000Z")
    }

    func testDaysAreNilWhenAbsentAndEmptyForCountBased() throws {
        XCTAssertNil(try item(days: nil).days)
        XCTAssertEqual(try item(days: "[]").days, [])
        XCTAssertNil(try item(days: "null").days)
    }

    func testInvoiceDetailDaysStillDecodeWithTheirIds() throws {
        let day = try JSONDecoder().decode(InvoiceDay.self, from: Data("""
        {"id":"d1","date":"2026-09-14T00:00:00.000Z","type":"dark","alsoTravel":null,"direction":null,"overtimeHours":"0"}
        """.utf8))
        XCTAssertEqual(day.id, "d1")
        XCTAssertEqual(day.overtimeHours?.value, 0)
    }

    // MARK: The strip

    private func days(_ json: String) throws -> [InvoiceDay] {
        try JSONDecoder().decode([InvoiceDay].self, from: Data(json.utf8))
    }

    func testTheStripFillsDaysOffAndInfersTravelDirection() throws {
        let strip = StripDay.strip(try days("""
        [{"date":"2026-09-10T00:00:00.000Z","type":"travel"},
         {"date":"2026-09-11T00:00:00.000Z","type":"work","overtimeHours":"2"},
         {"date":"2026-09-13T00:00:00.000Z","type":"dark"},
         {"date":"2026-09-14T00:00:00.000Z","type":"travel"}]
        """))
        XCTAssertEqual(strip.map(\.kind), [.travel, .work, .off, .dark, .travel])
        XCTAssertEqual(strip.map(\.date), ["2026-09-10", "2026-09-11", "2026-09-12", "2026-09-13", "2026-09-14"])
        XCTAssertEqual(strip[0].direction, "out")
        XCTAssertEqual(strip[4].direction, "home")
        XCTAssertEqual(StripDay.strip([]), [])
    }

    func testTheStripReadsInWords() throws {
        let strip = StripDay.strip(try days("""
        [{"date":"2026-09-10T00:00:00.000Z","type":"travel"},
         {"date":"2026-09-11T00:00:00.000Z","type":"work","overtimeHours":"2"},
         {"date":"2026-09-12T00:00:00.000Z","type":"work","alsoTravel":"home"},
         {"date":"2026-09-13T00:00:00.000Z","type":"work"}]
        """))
        XCTAssertEqual(StripDay.describe(strip), "3 work days, 1 with travel, 1 travel day, 2 hours overtime")
        XCTAssertEqual(StripDay.describe(StripDay.strip(try days("[{\"date\":\"2026-09-10\",\"type\":\"dark\",\"overtimeHours\":\"1\"}]"))),
                       "1 dark day, 1 hour overtime")
    }

    // MARK: Money

    func testMoneySplitsOffItsPence() {
        XCTAssertEqual(MoneyText.split("£14,778.13").whole, "£14,778")
        XCTAssertEqual(MoneyText.split("£14,778.13").pence, ".13")
        XCTAssertEqual(MoneyText.split("¥1,000").pence, "")
        XCTAssertEqual(MoneyText.split("-£5.00").whole, "-£5")
    }

    // MARK: Dashboard figures

    private func invoice(_ date: String, _ amount: String, _ status: String = "sent") throws -> InvoiceListItem {
        let json = """
        {"id":"\(UUID().uuidString)","invoiceNumber":"INV","invoiceDate":"\(date)T00:00:00.000Z","showName":"Job",
         "clientName":null,"totalAmount":"\(amount)","currency":"GBP","status":"\(status)","paidAt":null}
        """
        return try JSONDecoder().decode(InvoiceListItem.self, from: Data(json.utf8))
    }

    func testAverageAndYearToDateCompareLikeForLike() throws {
        let now = try XCTUnwrap(ISO8601DateFormatter().date(from: "2026-12-20T12:00:00Z"))
        let summary = DashboardSummary(invoices: [
            try invoice("2026-05-01", "1000"),
            try invoice("2026-11-01", "3000", "paid"),
            try invoice("2026-12-01", "9999", "draft"),
            // Last year: before this point, and after it (not compared)
            try invoice("2025-06-01", "1000"),
            try invoice("2026-02-01", "5000"),
        ], now: now)
        XCTAssertEqual(summary.averageInvoice, 2000)
        // 2000 now against 1000 at this point last year
        XCTAssertEqual(summary.averageChange, 1000)
        XCTAssertEqual(try XCTUnwrap(summary.toDateChange), 300, accuracy: 1e-9)
        XCTAssertEqual(summary.paidShare, 75)
        XCTAssertEqual(summary.changeAgainst, "this point last year")
    }

    func testNoComparisonWithoutALastYear() throws {
        let summary = DashboardSummary(invoices: [try invoice("2026-05-01", "1000")],
                                       now: try XCTUnwrap(ISO8601DateFormatter().date(from: "2026-12-20T12:00:00Z")))
        XCTAssertNil(summary.averageChange)
        XCTAssertNil(summary.toDateChange)
    }

    func testSameDayLastYear() {
        XCTAssertEqual(DashboardSummary.sameDayLastYear("2026-12-20"), "2025-12-20")
        XCTAssertEqual(DashboardSummary.sameDayLastYear("2028-02-29"), "2027-02-29")
    }

    // MARK: Typeface

    func testInstrumentSansLoadsWithItsWidthAxis() {
        let regular = CaleyFont.uiFont(size: 20)
        XCTAssertTrue(regular.fontName.hasPrefix("InstrumentSans"), "Instrument Sans isn't registered: got \(regular.fontName)")
        let narrow = CaleyFont.uiFont(size: 20, weight: .semibold, width: 85, tabular: true)
        let wide = CaleyFont.uiFont(size: 20, weight: .semibold, width: 100, tabular: true)
        let digits = NSAttributedString(string: "0123456789", attributes: [.font: narrow]).size().width
        let wideDigits = NSAttributedString(string: "0123456789", attributes: [.font: wide]).size().width
        XCTAssertLessThan(digits, wideDigits * 0.95, "the width axis had no effect")
    }

    func testTypeScalesWithDynamicType() {
        let normal = CaleyFont.uiFont(.body, sizeCategory: .large)
        let largest = CaleyFont.uiFont(.body, sizeCategory: .accessibilityExtraExtraExtraLarge)
        XCTAssertEqual(normal.pointSize, 16, accuracy: 0.01)
        XCTAssertGreaterThan(largest.pointSize, normal.pointSize * 2)
    }
}
