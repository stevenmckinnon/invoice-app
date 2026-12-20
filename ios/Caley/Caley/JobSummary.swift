import Foundation

/// The legend under an invoice's day strip, which doubles as its summary: work, travel, dark,
/// overtime, per diems and expenses, each with what it came to. Read from the stored lines only,
/// never re-billed, the way the web's `DayStrip` legend reads `summariseInvoice`. Travel, dark,
/// overtime, per diems and expenses appear only when there are some; a per diem with days but no
/// rate is left out, as in `BillingLines`.
struct JobSummary: Equatable {
    enum Kind: String, Equatable {
        case work, travel, dark, overtime, perDiems, expenses

        var label: String {
            switch self {
            case .work: "Work"
            case .travel: "Travel"
            case .dark: "Dark"
            case .overtime: "Overtime"
            case .perDiems: "Per diems"
            case .expenses: "Expenses"
            }
        }
    }

    struct Item: Equatable, Identifiable {
        let kind: Kind
        let amount: Decimal
        let detail: String
        var id: Kind { kind }
    }

    let items: [Item]

    /// What the items come to. The screen shows the stored total; this is for the test that holds
    /// the two together.
    var total: Decimal { items.reduce(0) { $0 + $1.amount } }

    private static let standard: Set<String> = [
        "Travel Days", "Work Days", "Dark days", "Per Diems Travel Days", "Per Diems Work Days",
    ]

    static func make(items: [LineItem], overtime: [OvertimeEntry], expenses: [LineItem], days: [InvoiceDay]) -> JobSummary {
        func named(_ name: String) -> LineItem? { items.first { $0.description == name && $0.quantity > 0 } }
        func daysWord(_ n: Int) -> String { "\(n) \(n == 1 ? "day" : "days")" }

        var out: [Item] = []
        let work = named("Work Days")
        let withTravel = days.filter { $0.type == "work" && $0.alsoTravel != nil }.count
        out.append(Item(kind: .work, amount: work?.cost.value ?? 0,
                        detail: daysWord(work?.quantity ?? 0) + (withTravel > 0 ? " · \(withTravel) with travel" : "")))
        if let travel = named("Travel Days") {
            out.append(Item(kind: .travel, amount: travel.cost.value, detail: daysWord(travel.quantity)))
        }
        if let dark = named("Dark days") {
            out.append(Item(kind: .dark, amount: dark.cost.value, detail: daysWord(dark.quantity)))
        }

        // Overtime as `BillingLines` derives it: hourly is the work day rate ÷ 10
        let hourly = (items.first { $0.description == "Work Days" }?.unitPrice.value ?? 0) / 10
        var at15: Decimal = 0, at2: Decimal = 0
        for entry in overtime {
            if entry.rateType == "1.5x" { at15 += entry.hours.value } else { at2 += entry.hours.value }
        }
        if at15 + at2 > 0 {
            let parts = [at15 > 0 ? "\(DayRun.shortHours(at15))h at 1.5×" : nil,
                         at2 > 0 ? "\(DayRun.shortHours(at2))h at 2×" : nil].compactMap { $0 }
            out.append(Item(kind: .overtime, amount: at15 * hourly * 1.5 + at2 * hourly * 2,
                            detail: parts.joined(separator: " · ")))
        }

        let perDiems = ["Per Diems Travel Days", "Per Diems Work Days"].compactMap(named)
            .filter { $0.unitPrice.value > 0 || $0.cost.value > 0 }
        let perDiemTotal = perDiems.reduce(Decimal(0)) { $0 + $1.cost.value }
        if perDiemTotal > 0 {
            out.append(Item(kind: .perDiems, amount: perDiemTotal, detail: daysWord(perDiems.reduce(0) { $0 + $1.quantity })))
        }

        let other = items.filter { !standard.contains($0.description) && $0.quantity > 0 }
        let extras = (other + expenses).reduce(Decimal(0)) { $0 + $1.cost.value }
        if extras > 0 {
            out.append(Item(kind: .expenses, amount: extras, detail: "Receipts and fees"))
        }
        return JobSummary(items: out)
    }
}

extension StripDay {
    /// The editor's painted days as a strip, gaps filled as off: the bill's picture of the job
    static func strip(billable: [BillableDay]) -> [StripDay] {
        let byDate = Dictionary(billable.map { (String($0.date.prefix(10)), $0) }, uniquingKeysWith: { a, _ in a })
        guard let first = byDate.keys.min(), let last = byDate.keys.max() else { return [] }
        var days: [StripDay] = []
        var date = first
        while date <= last {
            if let day = byDate[date] {
                days.append(StripDay(date: date, kind: Kind(rawValue: day.type) ?? .work, direction: day.direction,
                                     alsoTravel: day.alsoTravel, overtimeHours: Decimal(day.overtimeHours ?? 0)))
            } else {
                days.append(StripDay(date: date, kind: .off, direction: nil, alsoTravel: nil, overtimeHours: 0))
            }
            let next = DateOnly.addDays(date, 1)
            guard next > date else { break }
            date = next
        }
        return days
    }

    /// "5 days, 8 to 12 Jul"; "3 days, 30 Jun to 2 Jul"; "1 day, 8 Jul". Empty with nothing billed.
    /// The web editor's `jobSpan`.
    static func span(_ days: [StripDay]) -> String {
        let billed = days.filter { $0.kind != .off }.count
        guard billed > 0, let first = days.first?.date, let last = days.last?.date,
              let a = DateOnly.parse(first), let b = DateOnly.parse(last) else { return "" }
        let count = "\(billed) \(billed == 1 ? "day" : "days")"
        let short = Date.FormatStyle.dateTime.day().month(.abbreviated)
        if first == last { return "\(count), \(DateOnly.format(a, short))" }
        let from = first.prefix(7) == last.prefix(7) ? DateOnly.format(a, .dateTime.day()) : DateOnly.format(a, short)
        return "\(count), \(from) to \(DateOnly.format(b, short))"
    }
}
