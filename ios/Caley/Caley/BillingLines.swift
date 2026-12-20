import SwiftUI

private enum Names {
    static let travel = "Travel Days", work = "Work Days", dark = "Dark days"
    static let perDiemTravel = "Per Diems Travel Days", perDiemWork = "Per Diems Work Days"
    static let standard: Set<String> = [travel, work, dark, perDiemTravel, perDiemWork]
}

struct BillingLine: Identifiable {
    let id: String
    let title: String
    let detail: String
    let amount: Decimal
}

struct BillingGroup: Identifiable {
    var id: String { title }
    let title: String
    let lines: [BillingLine]
}

enum BillingLines {
    /// Reads stored (or server-previewed) rows into the groups an invoice shows. It never bills:
    /// overtime is the only derived line, as hourly = Work Days rate ÷ 10, exactly as
    /// `summariseInvoice` does on the web.
    static func groups(items: [LineItem], overtime: [OvertimeEntry], expenses: [LineItem], currency: String) -> [BillingGroup] {
        func line(_ item: LineItem, _ title: String, _ index: Int) -> BillingLine {
            BillingLine(
                id: "\(title)-\(index)", title: title,
                detail: "\(item.quantity) × \(item.unitPrice.money(currency))", amount: item.cost.value)
        }
        func named(_ name: String) -> LineItem? { items.first { $0.description == name && $0.quantity > 0 } }
        /// A per diem with days but no rate (a client paid a travel per diem only) is left out rather than
        /// shown as £0.00, as on the web
        func perDiem(_ name: String) -> LineItem? {
            named(name).flatMap { $0.unitPrice.value > 0 || $0.cost.value > 0 ? $0 : nil }
        }

        var labour = [Names.travel, Names.work, Names.dark].enumerated().compactMap { index, name in
            named(name).map { line($0, name.replacingOccurrences(of: "Days", with: "days"), index) }
        }

        let hourly = (items.first { $0.description == Names.work }?.unitPrice.value ?? 0) / 10
        struct Key: Hashable { let date: String; let rate: String }
        var hours: [Key: Decimal] = [:]
        for entry in overtime {
            hours[Key(date: String(entry.date.prefix(10)), rate: entry.rateType == "1.5x" ? "1.5x" : "2x"), default: 0] += entry.hours.value
        }
        for (key, total) in hours.sorted(by: { ($0.key.date, $0.key.rate) < ($1.key.date, $1.key.rate) }) where total > 0 {
            let multiplier: Decimal = key.rate == "1.5x" ? 1.5 : 2
            let date = DateOnly.parse(key.date).map { DateOnly.format($0, .dateTime.day().month(.abbreviated)) } ?? key.date
            labour.append(BillingLine(
                id: "ot-\(key.date)-\(key.rate)",
                title: "Overtime at \(key.rate.replacingOccurrences(of: "x", with: "×")) · \(date)",
                detail: "\(total) h × \((hourly * multiplier).money(currency))",
                amount: total * hourly * multiplier))
        }

        let perDiems = [
            perDiem(Names.perDiemTravel).map { line($0, "Travel days", 0) },
            perDiem(Names.perDiemWork).map { line($0, "Work days", 1) },
        ].compactMap { $0 }
        let other = items.filter { !Names.standard.contains($0.description) && $0.quantity > 0 }
            .enumerated().map { line($1, $1.description, $0) }
        let expenseLines = expenses.enumerated().map { line($1, $1.description, $0) }

        return [("Labour", labour), ("Per diems", perDiems), ("Other", other), ("Expenses", expenseLines)]
            .filter { !$0.1.isEmpty }
            .map { BillingGroup(title: $0.0, lines: $0.1) }
    }
}

/// The grouped lines as hairline rows, then the total on the quiet band: the web's `EditorBill`.
/// Sections of a `Surface`; the caller supplies the surface (and anything above the lines).
struct BillingBreakdown: View {
    let groups: [BillingGroup]
    let total: Decimal
    let currency: String
    /// Said beside "Total" on the band, e.g. "5 days"
    var totalNote: String?

    var body: some View {
        VStack(spacing: 0) {
            SurfaceSection(padding: EdgeInsets(top: 4, leading: 16, bottom: 4, trailing: 16)) {
                ForEach(Array(groups.enumerated()), id: \.element.id) { index, group in
                    if index > 0 { Rectangle().fill(Color.rule).frame(height: Theme.hairline).accessibilityHidden(true) }
                    Text(group.title)
                        .caleyFont(.caption, weight: .medium)
                        .foregroundStyle(.ink3)
                        .padding(.top, 12)
                        .padding(.bottom, 2)
                        .accessibilityAddTraits(.isHeader)
                    ForEach(Array(group.lines.enumerated()), id: \.element.id) { lineIndex, line in
                        if lineIndex > 0 { SurfaceDivider() }
                        BillLineRow(line: line, currency: currency)
                    }
                }
            }
            SurfaceDivider()
            SurfaceSection(tone: .sub) {
                HStack(alignment: .lastTextBaseline, spacing: 12) {
                    VStack(alignment: .leading, spacing: 0) {
                        Text("Total").caleyFont(.label, weight: .medium).foregroundStyle(.ink2)
                        if let totalNote { Text(totalNote).caleyFont(.caption).foregroundStyle(.ink3) }
                    }
                    Spacer(minLength: 8)
                    MoneyText(total, currency: currency, size: .figure)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }
}

/// One billed line: what it is and how it was reached, its amount on the right
private struct BillLineRow: View {
    let line: BillingLine
    let currency: String
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4)) : AnyLayout(HStackLayout(alignment: .center, spacing: 12))
        layout {
            VStack(alignment: .leading, spacing: 2) {
                Text(line.title).caleyFont(.label, weight: .medium).foregroundStyle(.ink)
                    .fixedSize(horizontal: false, vertical: true)
                Text(line.detail).caleyFont(.caption, figures: true).foregroundStyle(.ink3)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if !typeSize.isAccessibilitySize { Spacer(minLength: 8) }
            MoneyText(line.amount, currency: currency)
        }
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}
