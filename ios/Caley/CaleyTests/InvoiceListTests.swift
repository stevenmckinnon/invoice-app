import XCTest
@testable import Caley

/// A status this build doesn't know, the status change racing a reload, the invoice page's days and
/// the new invoice check.
@MainActor
final class InvoiceListTests: XCTestCase {
    private struct Refused: LocalizedError { var errorDescription: String? { "Refused" } }

    private func item(_ id: String, _ date: String = "2026-10-01", _ amount: String = "100", _ status: String = "draft") throws -> InvoiceListItem {
        let json = """
        {"id":"\(id)","invoiceNumber":"INV-\(id)","invoiceDate":"\(date)T00:00:00.000Z","showName":"Job \(id)",
         "totalAmount":"\(amount)","currency":"GBP","status":"\(status)"}
        """
        return try JSONDecoder().decode(InvoiceListItem.self, from: Data(json.utf8))
    }

    // MARK: Unknown status

    func testAnUnknownStatusDecodesInsteadOfFailingTheList() throws {
        let json = """
        [{"id":"a","invoiceNumber":"INV-1","invoiceDate":"2026-10-01T00:00:00.000Z","showName":"A","totalAmount":"100","currency":"GBP","status":"sent"},
         {"id":"b","invoiceNumber":"INV-2","invoiceDate":"2026-10-02T00:00:00.000Z","showName":"B","totalAmount":"5000","currency":"GBP","status":"disputed"},
         {"id":"c","invoiceNumber":"INV-3","invoiceDate":"2026-10-03T00:00:00.000Z","showName":"C","totalAmount":"40","currency":"GBP","status":"paid"}]
        """
        let list = try JSONDecoder().decode([InvoiceListItem].self, from: Data(json.utf8))
        XCTAssertEqual(list.count, 3)
        XCTAssertEqual(list[1].status, .unknown("disputed"))
        XCTAssertEqual(list[1].status.label, "Disputed")
        XCTAssertEqual(list[1].status.choices, [])
        XCTAssertFalse(list[1].status.countsAsMoney)

        // Left out of every total, as void is
        let now = DateOnly.parse("2026-10-28")!
        let summary = DashboardSummary(invoices: list, now: now)
        XCTAssertEqual(summary.invoiced, 140)
        XCTAssertEqual(summary.paid, 40)
        XCTAssertEqual(summary.outstanding, 100)
        XCTAssertEqual(summary.inYear.count, 2)
        XCTAssertEqual(summary.monthBars.compactMap(\.value).reduce(0, +), 140)

        let snapshot = WidgetSnapshot(invoices: list, now: now)
        XCTAssertEqual(snapshot.invoiced, 140)
        XCTAssertFalse(snapshot.recent.contains { $0.id == "b" })

        XCTAssertTrue(ReminderPlanner.plan(list, now: now, hideAmounts: false).allSatisfy { !$0.link.hasSuffix("/b") })
        let spotlight = SpotlightPlanner.invoices(list, hideAmounts: false).first { $0.link.hasSuffix("/b") }
        XCTAssertEqual(spotlight?.detail.contains("5,000"), false)
    }

    func testKnownStatusesEncodeAsBefore() throws {
        for status in InvoiceStatus.allCases {
            let data = try JSONEncoder().encode([status])
            XCTAssertEqual(String(decoding: data, as: UTF8.self), "[\"\(status.rawValue)\"]")
            XCTAssertEqual(try JSONDecoder().decode([InvoiceStatus].self, from: data), [status])
        }
        XCTAssertEqual(InvoiceStatus.allCases, [.draft, .sent, .paid, .overdue, .void])
        // A link can't invent one
        XCTAssertNil(InvoiceStatus(rawValue: "disputed"))
        // The widget snapshot keeps an unknown one as the server sent it
        let data = try JSONEncoder().encode([InvoiceStatus.unknown("disputed")])
        XCTAssertEqual(try JSONDecoder().decode([InvoiceStatus].self, from: data), [.unknown("disputed")])
    }

    // MARK: Status changes

    func testARefusedChangeRollsBackTheRightRowAfterTheListChanged() async throws {
        let store = InvoiceStore()
        store.replaceInvoices([try item("a"), try item("b")])
        let reordered = [try item("c"), try item("b"), try item("a")]
        let ok = await store.setStatus(.sent, for: "a", send: { _, _ in
            // A refresh lands while the request is out: the rows move
            store.replaceInvoices(reordered)
            throw Refused()
        }, reload: {}, unauthorized: {})
        XCTAssertFalse(ok)
        XCTAssertEqual(store.invoices.map(\.id), ["c", "b", "a"])
        XCTAssertEqual(store.invoices.map(\.status), [.draft, .draft, .draft])
        XCTAssertEqual(store.error, "Refused")
    }

    func testARefusedChangeAfterTheListWasEmptiedDoesNothing() async throws {
        let store = InvoiceStore()
        store.replaceInvoices([try item("a"), try item("b")])
        let ok = await store.setStatus(.paid, for: "b", send: { _, _ in
            store.replaceInvoices([]) // signed out meanwhile
            throw Refused()
        }, reload: {}, unauthorized: {})
        XCTAssertFalse(ok)
        XCTAssertTrue(store.invoices.isEmpty)
    }

    func testAChangeMovesTheListAtOnce() async throws {
        let store = InvoiceStore()
        store.replaceInvoices([try item("a")])
        var seen: InvoiceStatus?
        _ = await store.setStatus(.paid, for: "a", send: { _, _ in
            seen = store.invoices.first?.status
            throw Refused()
        }, reload: {}, unauthorized: {})
        XCTAssertEqual(seen, .paid)
        XCTAssertEqual(store.invoices.first?.status, .draft)
        XCTAssertNil(store.invoices.first?.paidAt)
    }

    func testAnInvoiceNotInTheListIsStillChangedAndTheListReloaded() async throws {
        let store = InvoiceStore()
        var sent: (InvoiceStatus, String)?
        var reloaded = false
        let ok = await store.setStatus(.paid, for: "z", send: { sent = ($0, $1) }, reload: { reloaded = true }, unauthorized: {})
        XCTAssertTrue(ok)
        XCTAssertEqual(sent?.0, .paid)
        XCTAssertEqual(sent?.1, "z")
        XCTAssertTrue(reloaded)

        let refused = await store.setStatus(.paid, for: "z", send: { _, _ in throw Refused() }, reload: {}, unauthorized: {})
        XCTAssertFalse(refused)
        XCTAssertEqual(store.error, "Refused")
    }

    // MARK: Days on the invoice page

    private func day(_ date: String, _ type: String, direction: String? = nil, also: String? = nil, ot: String? = nil) throws -> InvoiceDay {
        var fields = ["\"id\":\"\(date)\"", "\"date\":\"\(date)\"", "\"type\":\"\(type)\""]
        if let direction { fields.append("\"direction\":\"\(direction)\"") }
        if let also { fields.append("\"alsoTravel\":\"\(also)\"") }
        if let ot { fields.append("\"overtimeHours\":\"\(ot)\"") }
        return try JSONDecoder().decode(InvoiceDay.self, from: Data("{\(fields.joined(separator: ","))}".utf8))
    }

    func testConsecutiveDaysOfOneKindAreOneRange() throws {
        let runs = DayRun.runs([
            try day("2026-06-10", "work", ot: "2"),
            try day("2026-06-08", "travel", direction: "out"),
            try day("2026-06-09", "work"),
            try day("2026-06-11", "work", ot: "1.5"),
            try day("2026-06-12", "travel", direction: "home"),
            try day("2026-06-15", "work", also: "home"),
            try day("2026-06-16", "dark"),
        ])
        XCTAssertEqual(runs.map(\.dates), ["8 Jun 2026", "9–11 Jun 2026", "12 Jun 2026", "15 Jun 2026", "16 Jun 2026"])
        XCTAssertEqual(runs.map(\.kind), ["Travel out", "Work", "Travel home", "Work", "Dark"])
        XCTAssertEqual(runs[1].count, 3)
        XCTAssertEqual(runs[1].totalOvertime, 3.5)
        XCTAssertEqual(runs[1].overtime.count, 2)
        XCTAssertEqual(runs[3].travelNote, "flew home after wrap")
        XCTAssertEqual(runs[1].spoken,
                       "9 June 2026 to 11 June 2026, 3 days, Work, 2 hours overtime on 10 June, 1.5 hours overtime on 11 June")
    }

    func testAGapOrAWorkDayWithTravelBreaksARange() throws {
        let runs = DayRun.runs([
            try day("2026-06-29", "work"), try day("2026-06-30", "work"), try day("2026-07-01", "work"),
            try day("2026-07-03", "work"),
            try day("2026-07-04", "work", also: "out"), try day("2026-07-05", "work"),
        ])
        XCTAssertEqual(runs.map(\.dates), ["29 Jun – 1 Jul 2026", "3 Jul 2026", "4 Jul 2026", "5 Jul 2026"])
        XCTAssertEqual(DayRun.runs([try day("2026-12-31", "dark"), try day("2027-01-01", "dark")]).map(\.dates),
                       ["31 Dec 2026 – 1 Jan 2027"])
    }

    // MARK: New invoice

    private func client(_ id: String, dayRate: String?) throws -> Client {
        let rate = dayRate.map { ",\"dayRate\":\"\($0)\"" } ?? ""
        return try JSONDecoder().decode(Client.self, from: Data("{\"id\":\"\(id)\",\"name\":\"Client \(id)\"\(rate)}".utf8))
    }

    func testNewInvoiceSaysWhatIsMissing() throws {
        XCTAssertEqual(NewInvoiceBlocker.check(clients: [], loaded: true), .noClients)
        XCTAssertEqual(NewInvoiceBlocker.check(clients: [try client("a", dayRate: nil)], loaded: true), .noDayRate)
        XCTAssertNil(NewInvoiceBlocker.check(clients: [try client("a", dayRate: nil), try client("b", dayRate: "450")], loaded: true))
        XCTAssertNil(NewInvoiceBlocker.check(clients: [], loaded: false))
        XCTAssertEqual(NewInvoiceBlocker.noClients.title, "Add your first client")
    }
}
