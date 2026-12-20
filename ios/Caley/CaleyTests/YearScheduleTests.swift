import XCTest
@testable import Caley

/// The year schedule's layout rules, the web's `src/lib/year-schedule.test.ts` case for case where
/// they apply: tax-year columns (1 to 5 April belong to the year ending), a day's place across the
/// year, runs that never overlap, and tags that drop a line or hide.
final class YearScheduleTests: XCTestCase {
    private func work(_ date: String, _ overtime: String? = nil) -> String {
        "{\"date\":\"\(date)T00:00:00.000Z\",\"type\":\"work\",\"alsoTravel\":null,\"direction\":null,\"overtimeHours\":\(overtime.map { "\"\($0)\"" } ?? "null")}"
    }

    private func day(_ date: String, _ type: String) -> String {
        "{\"date\":\"\(date)T00:00:00.000Z\",\"type\":\"\(type)\",\"alsoTravel\":null,\"direction\":null,\"overtimeHours\":null}"
    }

    private func invoice(_ id: String, date: String = "2026-09-14", client: String? = "WWE", status: String = "sent",
                         days: [String] = []) throws -> InvoiceListItem {
        let json = """
        {"id":"\(id)","invoiceNumber":"INV-\(id)","invoiceDate":"\(date)T00:00:00.000Z","showName":"Job",
         "clientName":\(client.map { "\"\($0)\"" } ?? "null"),"totalAmount":"100","currency":"GBP","status":"\(status)",
         "paidAt":null,"days":[\(days.joined(separator: ","))]}
        """
        return try JSONDecoder().decode(InvoiceListItem.self, from: Data(json.utf8))
    }

    private func strip(_ days: [String]) throws -> [StripDay] {
        let decoded = try JSONDecoder().decode([InvoiceDay].self, from: Data("[\(days.joined(separator: ","))]".utf8))
        return StripDay.strip(decoded)
    }

    // MARK: Columns

    func testColumnsRunAprilToMarch() {
        let columns = YearSchedule.columns(2026)
        XCTAssertEqual(columns.count, 12)
        XCTAssertEqual(columns.first?.label, "Apr")
        XCTAssertEqual(columns.last?.label, "Mar")
    }

    func testAprilStartsOnThe6thAndMarchRunsOnTo5April() {
        let columns = YearSchedule.columns(2026)
        XCTAssertEqual(columns[0].start, "2026-04-06")
        XCTAssertEqual(columns[0].days, 25)
        XCTAssertEqual(columns[11].start, "2027-03-01")
        XCTAssertEqual(columns[11].end, "2027-04-05")
        XCTAssertEqual(columns[11].days, 36)
    }

    func testColumnsCoverEveryDayOnce() {
        XCTAssertEqual(YearSchedule.columns(2026).reduce(0) { $0 + $1.days }, 365)
        // A leap February
        XCTAssertEqual(YearSchedule.columns(2027)[10].days, 29)
    }

    func testOneToFiveAprilIsInTheEndingYearsMarch() {
        XCTAssertEqual(YearSchedule.column(of: "2027-04-05", fy: 2026), 11)
        XCTAssertNil(YearSchedule.column(of: "2027-04-05", fy: 2027))
        XCTAssertEqual(YearSchedule.column(of: "2027-04-06", fy: 2027), 0)
        XCTAssertNil(YearSchedule.column(of: "2026-04-05", fy: 2026))
    }

    func testTheYearStartsAt0AndEndsAt1() throws {
        XCTAssertEqual(try XCTUnwrap(YearSchedule.dayFraction("2026-04-06", fy: 2026)).start, 0)
        XCTAssertEqual(try XCTUnwrap(YearSchedule.dayFraction("2027-04-05", fy: 2026)).end, 1, accuracy: 1e-12)
    }

    func testTheFirstOfAMonthIsOnItsColumnsEdge() throws {
        XCTAssertEqual(try XCTUnwrap(YearSchedule.dayFraction("2026-09-01", fy: 2026)).start, 5.0 / 12, accuracy: 1e-12)
        XCTAssertEqual(try XCTUnwrap(YearSchedule.dayFraction("2026-08-31", fy: 2026)).end, 5.0 / 12, accuracy: 1e-12)
        XCTAssertNil(YearSchedule.dayFraction("2026-04-05", fy: 2026))
    }

    // MARK: Today

    func testTodayIsMarkedAndMonthsAfterItAreToCome() throws {
        let mark = try XCTUnwrap(YearSchedule.todayMark("2026-12-20", fy: 2026))
        XCTAssertEqual(mark.column, 8)
        XCTAssertEqual(mark.futureFrom, 9.0 / 12, accuracy: 1e-12)
        XCTAssertTrue(mark.at > 8.0 / 12 && mark.at < 9.0 / 12)
        XCTAssertNil(YearSchedule.todayMark("2026-12-20", fy: 2025))
    }

    func testOn3AprilTodayIsStillInTheEndingYear() {
        XCTAssertEqual(YearSchedule.todayMark("2027-04-03", fy: 2026)?.column, 11)
        XCTAssertNil(YearSchedule.todayMark("2027-04-03", fy: 2027))
    }

    func testPastCurrentAndFutureMonths() {
        let states = YearSchedule.columnStates(fy: 2026, today: "2026-12-20")
        XCTAssertEqual(Array(states[7...9]), [.past, .current, .future])
        XCTAssertTrue(YearSchedule.columnStates(fy: 2025, today: "2026-12-20").allSatisfy { $0 == .past })
        XCTAssertTrue(YearSchedule.columnStates(fy: 2027, today: "2026-12-20").allSatisfy { $0 == .future })
    }

    func testMonthTotalsLineUpWithTheColumns() throws {
        // The revenue column (DashboardSummary.fyMonthIndex) and the schedule column agree
        for date in ["2026-04-06", "2026-09-14", "2027-04-03", "2027-03-31"] {
            XCTAssertEqual(YearSchedule.column(of: date, fy: 2026),
                           DashboardSummary.fyMonthIndex(of: try XCTUnwrap(DateOnly.parse(date))))
        }
    }

    // MARK: Runs

    func testAShortBreakStaysInOneRun() throws {
        let runs = YearSchedule.splitRuns(try strip([work("2026-09-01"), work("2026-09-03")]))
        XCTAssertEqual(runs.count, 1)
        XCTAssertEqual(runs[0].count, 3)
    }

    func testALongBreakSplitsTheRun() throws {
        let gap = YearSchedule.maxGapDays + 2
        let second = String(format: "2026-09-%02d", 1 + gap)
        let runs = YearSchedule.splitRuns(try strip([work("2026-09-01"), work(second)]))
        XCTAssertEqual(runs.count, 2)
        XCTAssertTrue(runs.allSatisfy { $0.allSatisfy { $0.kind != .off } })
    }

    // MARK: Lanes

    private func year() throws -> [YearSchedule.Lane] {
        YearSchedule.lanes([
            try invoice("2607", days: [day("2026-09-13", "travel"), work("2026-09-14"), work("2026-09-15", "2"),
                                       day("2026-09-16", "dark")]),
            try invoice("2601", date: "2026-05-10"),
            try invoice("2609", status: "draft", days: [work("2026-12-01")]),
            try invoice("2608", status: "void", days: [work("2026-12-01")]),
            // Last year's, by invoice date
            try invoice("2501", date: "2026-04-03"),
            try invoice("3001", client: nil),
        ], fy: 2026)
    }

    func testOneLanePerClientBusiestFirst() throws {
        XCTAssertEqual(try year().map(\.client), ["WWE", "No client"])
    }

    func testVoidInvoicesAndOtherYearsAreLeftOff() throws {
        let ids = try year().flatMap { $0.jobs.map(\.id) }
        XCTAssertFalse(ids.contains("2608"))
        XCTAssertFalse(ids.contains("2501"))
    }

    func testDraftsAndCountBasedInvoicesAreMarked() throws {
        let jobs = Dictionary(uniqueKeysWithValues: try year()[0].jobs.map { ($0.id, $0) })
        XCTAssertEqual(jobs["2609"]?.draft, true)
        XCTAssertEqual(jobs["2601"]?.dated, false)
        // A count-based invoice is one mark at its invoice date
        XCTAssertEqual(jobs["2601"]?.runs[0].first, "2026-05-10")
        XCTAssertEqual(jobs["2601"]?.runs[0].days.count, 0)
    }

    func testJobsAreInDateOrderWithTheirDaysCounted() throws {
        let lanes = try year()
        XCTAssertEqual(lanes[0].jobs.map(\.id), ["2601", "2607", "2609"])
        XCTAssertEqual(lanes[0].dayCount, 5)
        XCTAssertEqual(YearSchedule.laneSummary(lanes[0]), "3 jobs, 5 days")
        XCTAssertEqual(YearSchedule.laneSummary(lanes[1]), "1 job")
    }

    func testDaysOutsideTheYearAreClipped() throws {
        let lanes = YearSchedule.lanes([
            try invoice("1", date: "2027-04-05", days: [work("2027-04-04"), work("2027-04-05"), work("2027-04-06")]),
        ], fy: 2026)
        XCTAssertEqual(lanes[0].jobs[0].dayCount, 2)
        XCTAssertEqual(lanes[0].jobs[0].last, "2027-04-05")
    }

    func testAnInvoiceWithoutDaysFromAnOlderResponseIsCountBased() throws {
        let json = """
        {"id":"x","invoiceNumber":"INV-1","invoiceDate":"2026-09-14T00:00:00.000Z","showName":"Job","clientName":"WWE",
         "totalAmount":"1","currency":"GBP","status":"sent","paidAt":null}
        """
        let old = try JSONDecoder().decode(InvoiceListItem.self, from: Data(json.utf8))
        XCTAssertEqual(YearSchedule.lanes([old], fy: 2026)[0].jobs[0].dated, false)
    }

    // MARK: Placing

    private let options = YearSchedule.PlaceOptions(minDay: 4, minRun: 8, gap: 2)

    func testEveryDayGetsAtLeastTheMinimumWidth() {
        let run = YearSchedule.placeRuns([.init(key: "a", start: 0.5, end: 0.5 + 3.0 / 365, slots: 3)], width: 600, options: options)[0]
        XCTAssertGreaterThanOrEqual(run.w, 12)
        XCTAssertEqual(run.x, 300)
    }

    func testNeighboursNeverOverlap() {
        let placed = YearSchedule.placeRuns([
            .init(key: "a", start: 0.4, end: 0.41, slots: 6),
            .init(key: "b", start: 0.405, end: 0.415, slots: 4),
            .init(key: "c", start: 0.406, end: 0.42, slots: 4),
        ], width: 800, options: options)
        for i in 1..<placed.count {
            XCTAssertGreaterThanOrEqual(placed[i].x, placed[i - 1].x + placed[i - 1].w + 2)
        }
    }

    func testARunWidensWithinItsMonthBeforeSpillingOver() {
        let run = YearSchedule.placeRuns([.init(key: "a", start: 0.49, end: 0.5, slots: 10, bound: (5.0 / 12, 6.0 / 12))],
                                         width: 1200, options: options)[0]
        XCTAssertEqual(run.w, 40)
        XCTAssertEqual(run.x + run.w, 600, accuracy: 1e-9)
    }

    func testRunsArePulledBackInsideTheTrack() {
        let placed = YearSchedule.placeRuns([
            .init(key: "a", start: 0.99, end: 0.995, slots: 5),
            .init(key: "b", start: 0.995, end: 1, slots: 5),
        ], width: 400, options: options)
        XCTAssertLessThanOrEqual(placed[1].x + placed[1].w, 400)
        XCTAssertGreaterThanOrEqual(placed[1].x, placed[0].x + placed[0].w + 2)
    }

    func testAClashingTagDropsALineThenHides() {
        let placed = YearSchedule.placeLabels([
            .init(key: "a", center: 100, width: 30),
            .init(key: "b", center: 110, width: 30),
            .init(key: "c", center: 112, width: 30),
        ], trackWidth: 600)
        XCTAssertEqual(placed["a"]??.row, 0)
        XCTAssertEqual(placed["b"]??.row, 1)
        XCTAssertTrue(placed.keys.contains("c"))
        XCTAssertNil(placed["c"]!)
    }

    func testTagsStayOnTheTrack() {
        XCTAssertEqual(YearSchedule.placeLabels([.init(key: "a", center: 595, width: 30)], trackWidth: 600)["a"]??.x, 570)
    }

    func testARunIntoTheNextMonthIsCutAtTheMonthsEnd() throws {
        let lanes = YearSchedule.lanes([try invoice("1", days: [work("2026-09-29"), work("2026-09-30"), work("2026-10-01")])], fy: 2026)
        let part = YearSchedule.runInColumn(lanes[0].jobs[0].runs[0], fy: 2026)
        XCTAssertEqual(part.end, 1)
        XCTAssertEqual(part.days.count, 2)
        XCTAssertEqual(part.start, 28.0 / 30, accuracy: 1e-9)
    }

    func testShortTagKeepsTheNumbersDigits() {
        XCTAssertEqual(YearSchedule.shortTag("INV-2607"), "2607")
        XCTAssertEqual(YearSchedule.shortTag("Caley"), "Caley")
    }
}
