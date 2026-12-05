import XCTest
@testable import Caley

final class ReminderTests: XCTestCase {
    private var calendar: Calendar {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(identifier: "Europe/London")!
        return c
    }

    private func at(_ iso: String, _ hour: Int = 12) -> Date {
        let p = iso.split(separator: "-").map { Int($0)! }
        return calendar.date(from: DateComponents(year: p[0], month: p[1], day: p[2], hour: hour))!
    }

    private func invoice(_ id: String, date: String, status: String, amount: String = "1851.00") throws -> InvoiceListItem {
        let json = """
        {"id":"\(id)","invoiceNumber":"INV-\(id)","invoiceDate":"\(date)T00:00:00.000Z","showName":"Show","clientName":"Brightwater Live",
         "totalAmount":"\(amount)","currency":"GBP","status":"\(status)"}
        """
        return try JSONDecoder().decode(InvoiceListItem.self, from: Data(json.utf8))
    }

    private func plan(_ items: [InvoiceListItem], now: Date, hide: Bool = false) -> [PlannedReminder] {
        ReminderPlanner.plan(items, now: now, hideAmounts: hide, calendar: calendar)
    }

    func testSentInvoiceGetsFirstReminderThirtyDaysOnThenWeekly() throws {
        let result = plan([try invoice("1", date: "2026-10-01", status: "sent")], now: at("2026-10-05"))
        XCTAssertEqual(result.count, 4)
        XCTAssertEqual(result[0].fireAt, at("2026-10-31", 9))
        XCTAssertEqual(result[1].fireAt, at("2026-11-07", 9))
        XCTAssertTrue(result[0].body.contains("30 days"))
        XCTAssertTrue(result[0].body.contains("£1,851.00"))
        XCTAssertEqual(result[0].title, "INV-1 · Brightwater Live")
    }

    func testDraftAndPaidGetNothing() throws {
        let items = [try invoice("1", date: "2026-10-01", status: "draft"), try invoice("2", date: "2026-10-01", status: "paid")]
        XCTAssertTrue(plan(items, now: at("2026-10-05")).isEmpty)
    }

    func testOverdueGetsMondayNudgesNotAFirstThirtyDayOne() throws {
        // 28 Oct 2026 is a Wednesday, so the next Monday is 2 Nov
        let result = plan([try invoice("1", date: "2026-10-20", status: "overdue")], now: at("2026-10-28"))
        XCTAssertEqual(result.map(\.fireAt), [at("2026-11-02", 9), at("2026-11-09", 9), at("2026-11-16", 9)])
    }

    func testSentInvoiceAlreadyOlderThanThirtyDaysNudgesOnMondays() throws {
        let result = plan([try invoice("1", date: "2026-08-01", status: "sent")], now: at("2026-10-28"))
        XCTAssertEqual(result.first?.fireAt, at("2026-11-02", 9))
        XCTAssertTrue(result.first?.body.contains("93 days") == true)
    }

    func testHiddenAmountsNeverAppearInTheText() throws {
        let result = plan([try invoice("1", date: "2026-10-01", status: "sent")], now: at("2026-10-05"), hide: true)
        XCTAssertFalse(result.contains { $0.body.contains("£") })
        XCTAssertTrue(result[0].body.contains("30 days"))
    }

    func testNothingInThePastAndCappedAtTheSystemLimit() throws {
        let items = try (0..<40).map { try invoice("\($0)", date: "2026-10-01", status: "sent") }
        let result = plan(items, now: at("2026-10-05"))
        XCTAssertEqual(result.count, ReminderPlanner.limit)
        XCTAssertTrue(result.allSatisfy { $0.fireAt > at("2026-10-05") })
    }

    func testEachReminderKnowsItsInvoice() throws {
        let result = plan([try invoice("abc", date: "2026-10-01", status: "sent")], now: at("2026-10-05"))
        XCTAssertTrue(result.allSatisfy { $0.link == "caley://invoice/abc" && $0.id.hasPrefix("chase-abc-") })
    }

    // MARK: Finished jobs

    private func hold(_ id: String, _ dates: [String], invoice: (id: String, status: String)? = nil) throws -> Hold {
        let ref = invoice.map { #"{"id":"\#($0.id)","invoiceNumber":"INV-9","status":"\#($0.status)"}"# } ?? "null"
        let json = """
        {"id":"\(id)","showName":"Harbour Lights","dates":\(dates),"rank":1,
         "invoiceId":\(invoice.map { "\"\($0.id)\"" } ?? "null"),
         "client":{"id":"c","name":"Mallard"},"invoice":\(ref)}
        """
        return try JSONDecoder().decode(Hold.self, from: Data(json.utf8))
    }

    private func wrapUps(_ holds: [Hold], invoices: [InvoiceListItem] = [], now: Date) -> [PlannedReminder] {
        WrapUpPlanner.plan(holds, invoices: invoices, now: now, calendar: calendar)
    }

    func testConfirmedJobAsksForItsInvoiceTheMorningAfterItsLastDate() throws {
        let job = try hold("h", ["2026-12-10", "2026-12-12", "2026-12-11"], invoice: ("inv", "draft"))
        let result = wrapUps([job], now: at("2026-12-05"))
        XCTAssertEqual(result.count, 1)
        XCTAssertEqual(result[0].fireAt, at("2026-12-13", 9))
        XCTAssertEqual(result[0].id, "wrapup-h")
        XCTAssertEqual(result[0].link, "caley://invoice/inv")
        XCTAssertEqual(result[0].title, "Harbour Lights · Mallard")
        XCTAssertTrue(result[0].body.contains("Finished yesterday"))
        XCTAssertTrue(result[0].body.contains("INV-9"))
    }

    func testPassedPencilAsksToBeSettledAndOpensTheDiary() throws {
        let result = wrapUps([try hold("p", ["2026-12-10", "2026-12-11"])], now: at("2026-12-05"))
        XCTAssertEqual(result.map(\.fireAt), [at("2026-12-12", 9)])
        XCTAssertEqual(result[0].link, "caley://diary")
        XCTAssertTrue(result[0].body.contains("10–11 Dec"))
        XCTAssertTrue(result[0].body.contains("never confirmed"))
    }

    func testAJobWhoseInvoiceHasGoneOutAsksNothing() throws {
        for status in ["sent", "overdue", "paid", "void"] {
            XCTAssertTrue(wrapUps([try hold("h", ["2026-12-10"], invoice: ("inv", status))], now: at("2026-12-05")).isEmpty)
        }
    }

    func testTheInvoiceListOutranksTheHoldsOwnCopyOfTheStatus() throws {
        // Marked sent in the app a moment ago; the Diary hasn't been fetched again
        let job = try hold("h", ["2026-12-10"], invoice: ("inv", "draft"))
        let sent = try invoice("inv", date: "2026-12-11", status: "sent")
        XCTAssertTrue(wrapUps([job], invoices: [sent], now: at("2026-12-05")).isEmpty)
    }

    func testALateOneNudgesOnTheNextMondayNotInThePast() throws {
        // The job ended on 1 Dec; it's Saturday 5 Dec, so the next Monday is 7 Dec
        let job = try hold("h", ["2026-12-01"], invoice: ("inv", "draft"))
        let result = wrapUps([job], now: at("2026-12-05"))
        XCTAssertEqual(result.map(\.fireAt), [at("2026-12-07", 9)])
        XCTAssertFalse(result[0].body.contains("yesterday"))
        XCTAssertTrue(result[0].body.contains("still a draft"))
    }

    func testTheMorningAfterIsStillOnTimeBeforeNine() throws {
        let job = try hold("h", ["2026-12-04"], invoice: ("inv", "draft"))
        XCTAssertEqual(wrapUps([job], now: at("2026-12-05", 8)).map(\.fireAt), [at("2026-12-05", 9)])
    }
}
