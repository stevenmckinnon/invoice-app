import SwiftUI

/// The stored days of a day-based invoice, as rows to read: consecutive dates of one kind (and, for
/// travel, one direction) are one range, the way the web's day strip makes legs (`toLegs` in
/// `src/lib/day-strip.ts`). Display only: money always comes from the stored lines and total.
struct DayRun: Equatable, Identifiable {
    struct Overtime: Equatable {
        let date: Date
        let hours: Decimal
    }

    let first: Date
    let last: Date
    let count: Int
    /// work | travel | dark
    let type: String
    /// Travel days: out or home, when it was stored
    let direction: String?
    /// A work day that also had travel: out (flew in that morning) or home (flew home after wrap).
    /// Such a day is a row of its own, so the travel is pinned to its date.
    let alsoTravel: String?
    let overtime: [Overtime]

    var id: Date { first }

    var kind: String {
        switch type {
        case "travel":
            switch direction {
            case "out": "Travel out"
            case "home": "Travel home"
            default: "Travel"
            }
        case "work": "Work"
        case "dark": "Dark"
        default: type.capitalized
        }
    }

    /// "flew in that morning", as the web invoice page says it to a screen reader
    var travelNote: String? {
        switch alsoTravel {
        case "out": "flew in that morning"
        case "home": "flew home after wrap"
        default: nil
        }
    }

    var totalOvertime: Decimal { overtime.reduce(0) { $0 + $1.hours } }

    /// "9 Jun 2026", "8–12 Jun 2026", "29 Jun – 3 Jul 2026", "30 Dec 2026 – 2 Jan 2027"
    var dates: String {
        guard count > 1 else { return DateOnly.format(first) }
        let c = DateOnly.calendar
        let a = c.dateComponents([.year, .month], from: first)
        let b = c.dateComponents([.year, .month], from: last)
        if a.year != b.year { return "\(DateOnly.format(first)) – \(DateOnly.format(last))" }
        if a.month != b.month {
            return "\(DateOnly.format(first, .dateTime.day().month(.abbreviated))) – \(DateOnly.format(last))"
        }
        return "\(DateOnly.format(first, .dateTime.day()))–\(DateOnly.format(last))"
    }

    /// What VoiceOver reads: the dates in full, then what they were
    var spoken: String {
        let long = Date.FormatStyle.dateTime.day().month(.wide).year()
        var parts = [count > 1
            ? "\(DateOnly.format(first, long)) to \(DateOnly.format(last, long)), \(count) days"
            : DateOnly.format(first, long)]
        parts.append(kind)
        if let travelNote { parts.append(travelNote) }
        if !overtime.isEmpty {
            parts.append(count > 1
                ? overtime.map { "\(Self.hours($0.hours)) overtime on \(DateOnly.format($0.date, .dateTime.day().month(.wide)))" }
                    .joined(separator: ", ")
                : "\(Self.hours(overtime[0].hours)) overtime")
        }
        return parts.joined(separator: ", ")
    }

    /// "2 hours", "1 hour", "2.5 hours"
    static func hours(_ value: Decimal) -> String {
        "\(shortHours(value)) hour\(value == 1 ? "" : "s")"
    }

    /// "2", "2.5"
    static func shortHours(_ value: Decimal) -> String {
        value.formatted(.number.locale(Locale(identifier: "en_GB")).precision(.fractionLength(0...2)))
    }

    /// Sorted by date; a gap, a change of kind or direction, or a work day with travel starts a new row
    static func runs(_ days: [InvoiceDay]) -> [DayRun] {
        let parsed = days
            .compactMap { day in DateOnly.parse(day.date).map { (date: $0, day: day) } }
            .sorted { $0.date < $1.date }
        var runs: [DayRun] = []
        for (date, day) in parsed {
            let hours = day.overtimeHours?.value ?? 0
            let overtime = hours > 0 ? [Overtime(date: date, hours: hours)] : []
            if let last = runs.last,
               last.alsoTravel == nil, day.alsoTravel == nil,
               last.type == day.type, last.direction == day.direction,
               DateOnly.calendar.date(byAdding: .day, value: 1, to: last.last) == date {
                runs[runs.count - 1] = DayRun(first: last.first, last: date, count: last.count + 1, type: last.type,
                                             direction: last.direction, alsoTravel: nil,
                                             overtime: last.overtime + overtime)
            } else {
                runs.append(DayRun(first: date, last: date, count: 1, type: day.type, direction: day.direction,
                                   alsoTravel: day.alsoTravel, overtime: overtime))
            }
        }
        return runs
    }
}

/// The days an invoice bills, above its billing on the invoice page
struct InvoiceDaysList: View {
    let runs: [DayRun]

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            ForEach(runs) { run in
                VStack(alignment: .leading, spacing: 2) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(run.dates).monospacedDigit()
                        Spacer(minLength: 8)
                        Text(run.count > 1 ? "\(run.kind) · \(run.count) days" : run.kind)
                            .foregroundStyle(.secondary)
                            .multilineTextAlignment(.trailing)
                    }
                    .font(.subheadline)
                    if let note = run.travelNote {
                        Text(note.prefix(1).uppercased() + note.dropFirst())
                            .font(.caption).foregroundStyle(.secondary)
                    }
                    if !run.overtime.isEmpty {
                        Text(overtimeLine(run)).font(.caption).foregroundStyle(.secondary).monospacedDigit()
                    }
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(run.spoken)
                if run.id != runs.last?.id { Divider() }
            }
        }
    }

    /// One day: "+2h overtime". A range says which days: "Overtime: 9 Jun 2h, 11 Jun 1.5h"
    private func overtimeLine(_ run: DayRun) -> String {
        guard run.count > 1 else { return "+\(DayRun.shortHours(run.totalOvertime))h overtime" }
        let days = run.overtime.map {
            "\(DateOnly.format($0.date, .dateTime.day().month(.abbreviated))) \(DayRun.shortHours($0.hours))h"
        }
        return "Overtime: " + days.joined(separator: ", ")
    }
}
