import Foundation

/// The dashboard's year schedule: a tax year as twelve month columns, April to March, with each
/// job drawn at its real dates and the month's revenue beside it. Pure, so the layout rules are
/// tested apart from the screen (`YearScheduleTests`); a port of the web's `src/lib/year-schedule.ts`,
/// which its `year-schedule.test.ts` holds. Change one, change both.
///
/// Columns follow the tax year's month slots: April is 6 to 30 April, March runs on to 5 April,
/// because 1 to 5 April belongs to the year that's ending. Dates are calendar days (yyyy-mm-dd),
/// read in UTC. Nothing here reads money or the clock.
enum YearSchedule {
    struct Column: Equatable {
        /// 0 = April … 11 = March
        let index: Int
        /// First and last calendar day in the column, inclusive
        let start: String
        let end: String
        let days: Int
        /// "Apr"
        let label: String
        /// The calendar year and 0-based month the column is named after
        let year: Int
        let month: Int
    }

    enum ColumnState: Equatable { case past, current, future }

    /// One unbroken stretch of a job's days, drawn as one run of marks
    struct Run: Equatable {
        /// Every date from first to last, days off filled; empty if undated
        let days: [StripDay]
        let first: String
        let last: String
        /// Left and right edges across the year, 0 to 1
        let start: Double
        let end: Double
        /// The column the run starts in
        let column: Int
    }

    struct Job: Equatable, Identifiable {
        let id: String
        let invoiceNumber: String
        /// The short tag drawn under the marks: "2607" for "INV-2607"
        let tag: String
        let job: String
        let client: String
        let status: InvoiceStatus
        /// Not sent yet: drawn outlined, never counted as money
        var draft: Bool { status == .draft }
        /// False for a count-based invoice: one neutral mark at its invoice date
        let dated: Bool
        let runs: [Run]
        /// Dated days in the year (stored rows, not days off)
        let dayCount: Int
        let first: String
        let last: String
    }

    struct Lane: Equatable {
        let client: String
        let jobs: [Job]
        let dayCount: Int
    }

    /// A gap longer than this many days off splits a job into two runs
    static let maxGapDays = 2
    static let noClient = "No client"

    // MARK: Days

    static func fyStart(_ day: String) -> Int? { DateOnly.parse(day).map(DateOnly.fyStart(of:)) }

    static func daysBetween(_ a: String, _ b: String) -> Int {
        guard let x = DateOnly.parse(a), let y = DateOnly.parse(b) else { return 0 }
        return DateOnly.calendar.dateComponents([.day], from: x, to: y).day ?? 0
    }

    /// The twelve columns of tax year `fy` (the year it starts in)
    static func columns(_ fy: Int) -> [Column] {
        let symbols = DateFormatter()
        symbols.locale = Locale(identifier: "en_GB")
        return (0..<12).map { index in
            let month = (index + 3) % 12
            let year = month < 3 ? fy + 1 : fy
            let first = DateOnly.calendar.date(from: DateComponents(year: year, month: month + 1, day: 1))!
            let lastOfMonth = DateOnly.calendar.range(of: .day, in: .month, for: first)!.count
            let start = index == 0 ? "\(fy)-04-06" : String(format: "%04d-%02d-01", year, month + 1)
            let end = index == 11 ? "\(fy + 1)-04-05" : String(format: "%04d-%02d-%02d", year, month + 1, lastOfMonth)
            return Column(index: index, start: start, end: end, days: daysBetween(start, end) + 1,
                          label: symbols.shortMonthSymbols[month], year: year, month: month)
        }
    }

    /// The column a day falls in, or nil outside tax year `fy`
    static func column(of day: String, fy: Int) -> Int? {
        guard let date = DateOnly.parse(day), DateOnly.fyStart(of: date) == fy else { return nil }
        return DashboardSummary.fyMonthIndex(of: date)
    }

    /// Where a day sits across the year, as fractions from 0 (6 April) to 1 (the end of 5 April)
    static func dayFraction(_ day: String, fy: Int) -> (start: Double, end: Double)? {
        guard let index = column(of: day, fy: fy) else { return nil }
        let column = columns(fy)[index]
        let offset = Double(daysBetween(column.start, day))
        let days = Double(column.days)
        return ((Double(index) + offset / days) / 12, (Double(index) + (offset + 1) / days) / 12)
    }

    /// Today on the schedule, when it's in the year shown: the middle of today, its column, and
    /// where months still to come begin
    static func todayMark(_ today: String, fy: Int) -> (at: Double, column: Int, futureFrom: Double)? {
        guard let at = dayFraction(today, fy: fy), let index = column(of: today, fy: fy) else { return nil }
        return ((at.start + at.end) / 2, index, Double(index + 1) / 12)
    }

    /// Each column against today: a past month, the month in progress, or one still to come
    static func columnStates(fy: Int, today: String) -> [ColumnState] {
        guard let todayFy = fyStart(today) else { return Array(repeating: .past, count: 12) }
        let current = todayFy == fy ? column(of: today, fy: fy) : nil
        return (0..<12).map { i in
            guard let current else { return fy < todayFy ? .past : .future }
            return i < current ? .past : i == current ? .current : .future
        }
    }

    // MARK: Jobs

    /// "INV-2607" → "2607"; a number with no digits at its end keeps its first 8 characters
    static func shortTag(_ invoiceNumber: String) -> String {
        let trimmed = invoiceNumber.replacingOccurrences(of: "\\s+$", with: "", options: .regularExpression)
        let digits = trimmed.reversed().prefix { $0.isASCII && $0.isNumber }
        return digits.isEmpty ? String(invoiceNumber.prefix(8)) : String(digits.reversed())
    }

    /// Splits a job's days (gaps filled as off) at stretches of more than `maxGapDays` days off
    static func splitRuns(_ days: [StripDay]) -> [[StripDay]] {
        var runs: [[StripDay]] = []
        var current: [StripDay] = []
        var off: [StripDay] = []
        for day in days {
            if day.kind == .off {
                off.append(day)
                continue
            }
            if !current.isEmpty && off.count > maxGapDays {
                runs.append(current)
                current = []
            } else if !current.isEmpty {
                current += off
            }
            off = []
            current.append(day)
        }
        if !current.isEmpty { runs.append(current) }
        return runs
    }

    private static func run(_ days: [StripDay], fy: Int) -> Run {
        let first = days[0].date
        let last = days[days.count - 1].date
        return Run(days: days, first: first, last: last, start: dayFraction(first, fy: fy)!.start,
                   end: dayFraction(last, fy: fy)!.end, column: column(of: first, fy: fy)!)
    }

    /// The year's jobs, one lane per client, busiest first. An invoice belongs to the year of its
    /// invoice date, as every figure on the dashboard does; days outside the year are left off.
    /// Void invoices aren't drawn (they were replaced); drafts are, marked as drafts. Callers pass
    /// one currency.
    static func lanes(_ invoices: [InvoiceListItem], fy: Int) -> [Lane] {
        var byClient: [String: [Job]] = [:]
        for invoice in invoices {
            if invoice.status == .void { continue }
            let date = String(invoice.invoiceDate.prefix(10))
            guard fyStart(date) == fy else { continue }
            let inYear = (invoice.days ?? []).filter { fyStart(String($0.date.prefix(10))) == fy }
            let runs: [Run]
            if inYear.isEmpty {
                let at = dayFraction(date, fy: fy)!
                runs = [Run(days: [], first: date, last: date, start: at.start, end: at.end, column: column(of: date, fy: fy)!)]
            } else {
                runs = splitRuns(StripDay.strip(inYear)).map { run($0, fy: fy) }
            }
            let client = invoice.clientName?.trimmingCharacters(in: .whitespaces).nonEmpty ?? noClient
            let job = Job(id: invoice.id, invoiceNumber: invoice.invoiceNumber, tag: shortTag(invoice.invoiceNumber),
                          job: invoice.showName, client: client, status: invoice.status, dated: !inYear.isEmpty, runs: runs,
                          dayCount: inYear.count, first: runs[0].first, last: runs[runs.count - 1].last)
            byClient[client, default: []].append(job)
        }
        return byClient.map { client, jobs in
            Lane(client: client,
                 jobs: jobs.sorted { ($0.first, $0.invoiceNumber) < ($1.first, $1.invoiceNumber) },
                 dayCount: jobs.reduce(0) { $0 + $1.dayCount })
        }
        .sorted {
            if $0.jobs.count != $1.jobs.count { return $0.jobs.count > $1.jobs.count }
            if $0.dayCount != $1.dayCount { return $0.dayCount > $1.dayCount }
            return $0.client < $1.client
        }
    }

    /// "6 jobs, 23 days"; days left out when none are dated
    static func laneSummary(_ lane: Lane) -> String {
        let jobs = "\(lane.jobs.count) \(lane.jobs.count == 1 ? "job" : "jobs")"
        return lane.dayCount > 0 ? "\(jobs), \(lane.dayCount) \(lane.dayCount == 1 ? "day" : "days")" : jobs
    }

    /// The phone's month rows: each column's runs, in order across the month, with their job
    static func byColumn(_ lanes: [Lane], fy: Int) -> [[(job: Job, run: Run)]] {
        let all = lanes.flatMap(\.jobs).flatMap { job in job.runs.map { (job: job, run: $0) } }
        return (0..<12).map { index in
            all.filter { $0.run.column == index }.sorted { $0.run.start < $1.run.start }
        }
    }

    /// A run's place inside one month, 0 to 1 across that month. A run that carries on into the
    /// next month is cut at the end of this one.
    static func runInColumn(_ run: Run, fy: Int) -> (start: Double, end: Double, days: [StripDay]) {
        let left = Double(run.column) / 12
        return ((run.start - left) * 12, min(1, (run.end - left) * 12),
                run.days.filter { column(of: $0.date, fy: fy) == run.column })
    }

    // MARK: Placing runs in points

    struct RunBox {
        let key: String
        /// Natural left and right edges, 0 to 1 across the track
        let start: Double
        let end: Double
        /// Slots drawn in the run (days off included)
        let slots: Int
        /// The run would rather stay inside this span (its month), 0 to 1
        var bound: (Double, Double)?
    }

    struct PlacedRun: Equatable {
        let key: String
        var x: Double
        let w: Double
    }

    struct PlaceOptions {
        /// The narrowest a day may be drawn
        let minDay: Double
        /// The narrowest any run may be, so a single day still reads
        let minRun: Double
        /// Space kept between neighbouring runs
        let gap: Double

        static let phone = PlaceOptions(minDay: 5, minRun: 8, gap: 2)
        static let wide = PlaceOptions(minDay: 5, minRun: 8, gap: 3)
    }

    /// Lays one track's runs out without overlaps: each at least `minDay` a day and `minRun`
    /// overall, widening inside its own month where it can, pushed along rather than drawn on its
    /// neighbour, then pulled back from the end of the track. The web's `placeRuns`.
    static func placeRuns(_ runs: [RunBox], width: Double, options: PlaceOptions) -> [PlacedRun] {
        var placed = runs
            .sorted { $0.start != $1.start ? $0.start < $1.start : $0.key < $1.key }
            .map { run -> PlacedRun in
                let natural = (run.end - run.start) * width
                let w = max(natural, Double(run.slots) * options.minDay, options.minRun)
                var x = run.start * width
                if let bound = run.bound {
                    let left = bound.0 * width
                    let right = bound.1 * width
                    if x + w > right { x = max(left, right - w) }
                }
                return PlacedRun(key: run.key, x: x, w: w)
            }
        for i in placed.indices.dropFirst() {
            placed[i].x = max(placed[i].x, placed[i - 1].x + placed[i - 1].w + options.gap)
        }
        var limit = width
        for i in placed.indices.reversed() {
            if placed[i].x + placed[i].w > limit { placed[i].x = limit - placed[i].w }
            limit = placed[i].x - options.gap
        }
        for i in placed.indices { placed[i].x = max(0, placed[i].x) }
        return placed
    }

    struct LabelBox {
        let key: String
        /// Where the label would like to centre
        let center: Double
        let width: Double
    }

    /// Places tags on up to `rows` lines: each takes the first line where it clears the tag before
    /// it, centred under its run but kept on the track. A tag with no room is nil and isn't drawn.
    static func placeLabels(_ labels: [LabelBox], trackWidth: Double, rows: Int = 2, gap: Double = 4)
        -> [String: (x: Double, row: Int)?] {
        var ends = [Double](repeating: -.infinity, count: rows)
        var result: [String: (x: Double, row: Int)?] = [:]
        for label in labels.sorted(by: { $0.center < $1.center }) {
            let x = min(max(0, label.center - label.width / 2), max(0, trackWidth - label.width))
            if let row = ends.firstIndex(where: { x >= $0 + gap }) {
                ends[row] = x + label.width
                result[label.key] = .some((x, row))
            } else {
                result[label.key] = .some(nil)
            }
        }
        return result
    }
}

private extension String {
    var nonEmpty: String? { isEmpty ? nil : self }
}
