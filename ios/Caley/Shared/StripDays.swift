import Foundation

/// One date of a job, days off included, as the day marks draw it. The web's `StripDay`
/// (`src/lib/day-strip.ts`).
///
///     let strip = StripDay.strip(invoice.days ?? [])
struct StripDay: Hashable, Identifiable {
    enum Kind: String { case work, travel, dark, off }

    /// yyyy-mm-dd
    let date: String
    let kind: Kind
    /// Travel days: out or home (inferred when it wasn't stored)
    let direction: String?
    /// A work day that also had travel: out or home
    let alsoTravel: String?
    let overtimeHours: Decimal

    var id: String { date }

    /// Every date from the first stored day to the last, gaps filled as `off`. A travel day without
    /// a stored direction is "out" when the next day that isn't travel is work or dark, else
    /// "home", as `toStripDays` does. Empty for count-based invoices.
    static func strip(_ stored: [InvoiceDay]) -> [StripDay] {
        let byDate = Dictionary(stored.map { (String($0.date.prefix(10)), $0) }, uniquingKeysWith: { a, _ in a })
        guard let first = byDate.keys.min(), let last = byDate.keys.max() else { return [] }
        var days: [StripDay] = []
        var date = first
        while date <= last {
            if let day = byDate[date] {
                days.append(StripDay(date: date, kind: Kind(rawValue: day.type) ?? .work, direction: day.direction,
                                     alsoTravel: day.alsoTravel, overtimeHours: day.overtimeHours?.value ?? 0))
            } else {
                days.append(StripDay(date: date, kind: .off, direction: nil, alsoTravel: nil, overtimeHours: 0))
            }
            let next = DateOnly.addDays(date, 1)
            guard next > date else { break }
            date = next
        }
        return days.enumerated().map { i, day in
            guard day.kind == .travel, day.direction == nil else { return day }
            let next = days[(i + 1)...].first { $0.kind != .travel }
            let intoWork = next?.kind == .work || next?.kind == .dark
            return StripDay(date: day.date, kind: day.kind, direction: intoWork ? "out" : "home",
                            alsoTravel: day.alsoTravel, overtimeHours: day.overtimeHours)
        }
    }

    /// The strip in words, for VoiceOver: "3 work days, 1 with travel, 1 travel day, 2 hours overtime".
    /// The web's `describeDays`.
    static func describe(_ days: [StripDay]) -> String {
        func plural(_ n: Int, _ one: String) -> String { "\(n) \(one)\(n == 1 ? "" : "s")" }
        let work = days.filter { $0.kind == .work }.count
        let withTravel = days.filter { $0.kind == .work && $0.alsoTravel != nil }.count
        let travel = days.filter { $0.kind == .travel }.count
        let dark = days.filter { $0.kind == .dark }.count
        let overtime = days.reduce(Decimal(0)) { $0 + $1.overtimeHours }
        var parts: [String] = []
        if work > 0 { parts.append(plural(work, "work day")) }
        if withTravel > 0 { parts.append("\(withTravel) with travel") }
        if travel > 0 { parts.append(plural(travel, "travel day")) }
        if dark > 0 { parts.append(plural(dark, "dark day")) }
        if overtime > 0 {
            let hours = overtime.formatted(.number.locale(Locale(identifier: "en_GB")).precision(.fractionLength(0...2)))
            parts.append("\(hours) hour\(overtime == 1 ? "" : "s") overtime")
        }
        return parts.joined(separator: ", ")
    }
}
