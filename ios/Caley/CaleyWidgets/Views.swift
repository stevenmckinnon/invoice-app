import SwiftUI
import WidgetKit

// The widgets in the design's terms: Instrument Sans, money through `MoneyText` (always ink,
// narrowed tabular figures, dots under the Face ID lock), status as a dot and a word, and the
// surface colour behind the home screen families. The lock screen draws its own backdrop and
// renders in its own vibrant style, so there only the type changes.

private extension WidgetFamily {
    var isAccessory: Bool {
        switch self {
        case .accessoryCircular, .accessoryRectangular, .accessoryInline: true
        default: false
        }
    }
}

private extension View {
    /// The surface on the home screen; the lock screen draws its own backdrop
    func caleyBackground(_ family: WidgetFamily, tint: Color = .surface) -> some View {
        containerBackground(for: .widget) { family.isAccessory ? Color.clear : tint }
    }
}

private func link(_ path: String) -> URL { URL(string: "caley://\(path)")! }

/// A widget's small label: meta size, medium, secondary ink
private struct WidgetLabel: View {
    let text: String
    var dot: Color?
    init(_ text: String, dot: Color? = nil) {
        self.text = text
        self.dot = dot
    }

    var body: some View {
        HStack(spacing: 6) {
            if let dot { Circle().fill(dot).frame(width: 6, height: 6).accessibilityHidden(true) }
            Text(text).caleyFont(.caption, weight: .medium).foregroundStyle(.ink2).lineLimit(1)
        }
    }
}

// MARK: Outstanding

struct OutstandingView: View {
    let entry: CaleyEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        content
            .widgetURL(url)
            .caleyBackground(family)
    }

    private var url: URL {
        if case .data(let snapshot, _) = entry.state, snapshot.overdueCount > 0 { return link("invoices?filter=overdue") }
        return link("invoices")
    }

    @ViewBuilder
    private var content: some View {
        switch entry.state {
        case .signedOut: StateMessage(title: "Sign in", detail: "Open Caley to sign in.", symbol: "person.crop.circle", family: family)
        case .unavailable: StateMessage(title: "Can't load", detail: "Open Caley to try again.", symbol: "wifi.slash", family: family)
        case .data(let snapshot, let stale):
            switch family {
            case .accessoryCircular: circular(snapshot)
            case .accessoryRectangular: rectangular(snapshot)
            case .accessoryInline: inline(snapshot)
            default: small(snapshot, stale: stale)
            }
        }
    }

    private func small(_ snapshot: WidgetSnapshot, stale: Bool) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            WidgetLabel("Outstanding")
            MoneyText(snapshot.outstanding, currency: snapshot.currency, size: .figure, hidden: entry.hideAmounts)
            Spacer(minLength: 4)
            OverdueLine(count: snapshot.overdueCount)
            FootLine(snapshot: snapshot, stale: stale)
                .padding(.top, 2)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func rectangular(_ snapshot: WidgetSnapshot) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text("Outstanding").caleyFont(.micro, weight: .medium).foregroundStyle(.secondary)
            MoneyText(snapshot.outstanding, currency: snapshot.currency, size: .compact, hidden: entry.hideAmounts)
            Text(snapshot.overdueCount > 0 ? "\(snapshot.overdueCount) overdue" : "Nothing overdue")
                .caleyFont(.micro)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func circular(_ snapshot: WidgetSnapshot) -> some View {
        ZStack {
            AccessoryWidgetBackground()
            if snapshot.overdueCount > 0 {
                VStack(spacing: 0) {
                    Text("\(snapshot.overdueCount)").caleyFont(.figure, figures: true)
                    Text("overdue").font(.custom(CaleyWeight.medium.instanceName, fixedSize: 9))
                }
            } else {
                Image(systemName: "checkmark").font(.title2.weight(.bold))
            }
        }
    }

    private func inline(_ snapshot: WidgetSnapshot) -> some View {
        // The system sets inline text in its own font
        Text("Owed \(snapshot.amount(snapshot.outstanding, hidden: entry.hideAmounts))" +
             (snapshot.overdueCount > 0 ? " · \(snapshot.overdueCount) overdue" : ""))
    }
}

// MARK: Paid and owed

struct PaidOwedView: View {
    let entry: CaleyEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        content
            .widgetURL(link("dashboard"))
            .caleyBackground(family)
    }

    @ViewBuilder
    private var content: some View {
        switch entry.state {
        case .signedOut: StateMessage(title: "Sign in", detail: "Open Caley to sign in.", symbol: "person.crop.circle", family: family)
        case .unavailable: StateMessage(title: "Can't load", detail: "Open Caley to try again.", symbol: "wifi.slash", family: family)
        case .data(let snapshot, let stale):
            switch family {
            case .accessoryCircular: circular(snapshot)
            case .accessoryRectangular: rectangular(snapshot)
            case .systemMedium: medium(snapshot, stale: stale)
            default: small(snapshot, stale: stale)
            }
        }
    }

    private func paid(_ snapshot: WidgetSnapshot) -> String { snapshot.amount(snapshot.paid, hidden: entry.hideAmounts) }
    private func owed(_ snapshot: WidgetSnapshot) -> String { snapshot.amount(snapshot.outstanding, hidden: entry.hideAmounts) }
    private func percent(_ snapshot: WidgetSnapshot) -> String { "\(Int((snapshot.paidShare * 100).rounded()))% paid" }

    private func small(_ snapshot: WidgetSnapshot, stale: Bool) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            WidgetLabel("Paid · \(snapshot.fyLabel)", dot: .success)
            MoneyText(snapshot.paid, currency: snapshot.currency, size: .figure, hidden: entry.hideAmounts)
            Spacer(minLength: 4)
            if !entry.hideAmounts { ShareBar(share: snapshot.paidShare).padding(.bottom, 6) }
            WidgetLabel("Outstanding", dot: .brand)
            MoneyText(snapshot.outstanding, currency: snapshot.currency, size: .compact, hidden: entry.hideAmounts)
            if stale { OfflineTag(savedAt: snapshot.savedAt) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func medium(_ snapshot: WidgetSnapshot, stale: Bool) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top, spacing: 0) {
                column("Paid", snapshot.paid, snapshot: snapshot, dot: .success)
                Rectangle().fill(Color.hairline).frame(width: Theme.hairline).padding(.horizontal, 12)
                    .accessibilityHidden(true)
                column("Outstanding", snapshot.outstanding, snapshot: snapshot, dot: .brand)
            }
            .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
            if !entry.hideAmounts {
                ShareBar(share: snapshot.paidShare)
                HStack {
                    Text(percent(snapshot)).caleyFont(.caption, weight: .medium, figures: true).foregroundStyle(.ink)
                    Spacer(minLength: 8)
                    Text(snapshot.fyLabel).caleyFont(.caption).foregroundStyle(.ink3)
                }
            } else {
                Text(snapshot.fyLabel).caleyFont(.caption).foregroundStyle(.ink3)
            }
            HStack(spacing: 8) {
                OverdueLine(count: snapshot.overdueCount)
                Spacer(minLength: 0)
                if stale { OfflineTag(savedAt: snapshot.savedAt) }
            }
        }
    }

    private func column(_ title: String, _ value: Decimal, snapshot: WidgetSnapshot, dot: Color) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            WidgetLabel(title, dot: dot)
            MoneyText(value, currency: snapshot.currency, size: .figure, hidden: entry.hideAmounts)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func rectangular(_ snapshot: WidgetSnapshot) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("Paid \(paid(snapshot))").caleyFont(.heading, figures: true).minimumScaleFactor(0.6).lineLimit(1)
            Text("Owed \(owed(snapshot))").caleyFont(.caption, figures: true).minimumScaleFactor(0.6).lineLimit(1)
            if !entry.hideAmounts { Gauge(value: snapshot.paidShare) { EmptyView() }.gaugeStyle(.accessoryLinearCapacity) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func circular(_ snapshot: WidgetSnapshot) -> some View {
        Group {
            if entry.hideAmounts {
                ZStack { AccessoryWidgetBackground(); Image(systemName: "lock.fill").font(.title3) }
            } else {
                Gauge(value: snapshot.paidShare) {
                    Text("Paid").caleyFont(.micro)
                } currentValueLabel: {
                    Text("\(Int((snapshot.paidShare * 100).rounded()))").caleyFont(.label, weight: .semibold, figures: true)
                }
                .gaugeStyle(.accessoryCircularCapacity)
            }
        }
    }
}

/// Paid against outstanding as one bar: the green part is what has been paid, on a quiet track
private struct ShareBar: View {
    let share: Double

    var body: some View {
        GeometryReader { proxy in
            ZStack(alignment: .leading) {
                Capsule().fill(Color.muted)
                Capsule().fill(Color.success).frame(width: max(proxy.size.width * share, share > 0 ? 6 : 0))
            }
        }
        .frame(height: 6)
        .accessibilityLabel("\(Int((share * 100).rounded())) percent paid")
    }
}

// MARK: Summary

struct SummaryView: View {
    let entry: CaleyEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        content
            .widgetURL(link("invoices"))
            .caleyBackground(family)
    }

    @ViewBuilder
    private var content: some View {
        switch entry.state {
        case .signedOut: StateMessage(title: "Sign in", detail: "Open Caley to sign in.", symbol: "person.crop.circle", family: family)
        case .unavailable: StateMessage(title: "Can't load", detail: "Open Caley to try again.", symbol: "wifi.slash", family: family)
        case .data(let snapshot, let stale): summary(snapshot, stale: stale)
        }
    }

    private func summary(_ snapshot: WidgetSnapshot, stale: Bool) -> some View {
        HStack(alignment: .top, spacing: 0) {
            VStack(alignment: .leading, spacing: 7) {
                Text(snapshot.fyLabel).caleyFont(.caption, weight: .semibold).foregroundStyle(.ink)
                Stat(title: "Invoiced", value: snapshot.invoiced, snapshot: snapshot, hidden: entry.hideAmounts)
                Stat(title: "Paid", value: snapshot.paid, snapshot: snapshot, hidden: entry.hideAmounts, dot: .success)
                Stat(title: "Outstanding", value: snapshot.outstanding, snapshot: snapshot, hidden: entry.hideAmounts, dot: .brand)
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, alignment: .leading)

            Rectangle().fill(Color.hairline).frame(width: Theme.hairline).padding(.horizontal, 12)
                .accessibilityHidden(true)

            VStack(alignment: .leading, spacing: 7) {
                ForEach(snapshot.recent) { invoice in
                    Link(destination: link("invoice/\(invoice.id)")) {
                        RecentRow(invoice: invoice, snapshot: snapshot, hidden: entry.hideAmounts)
                    }
                }
                Spacer(minLength: 0)
                if stale || snapshot.overdueCount > 0 {
                    HStack(spacing: 6) {
                        if snapshot.overdueCount > 0 { OverdueLine(count: snapshot.overdueCount) }
                        Spacer(minLength: 0)
                        if stale { OfflineTag(savedAt: snapshot.savedAt) }
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

private struct Stat: View {
    let title: String
    let value: Decimal
    let snapshot: WidgetSnapshot
    let hidden: Bool
    var dot: Color?

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            WidgetLabel(title, dot: dot)
            MoneyText(value, currency: snapshot.currency, size: .body, style: .body, hidden: hidden)
        }
    }
}

private struct RecentRow: View {
    let invoice: WidgetSnapshot.Recent
    let snapshot: WidgetSnapshot
    let hidden: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            HStack(spacing: 5) {
                Circle().fill(invoice.status.tint).frame(width: 6, height: 6).accessibilityHidden(true)
                Text(invoice.number).font(.caption2.monospaced().weight(.medium)).foregroundStyle(.ink).lineLimit(1)
                Spacer(minLength: 4)
                MoneyText(invoice.total, currency: snapshot.currency, size: .body, style: .caption, hidden: hidden)
            }
            Text(invoice.showName).caleyFont(.micro).foregroundStyle(.ink2).lineLimit(1)
                .padding(.leading, 11)
        }
    }
}

// MARK: New invoice

struct NewInvoiceView: View {
    @Environment(\.widgetFamily) private var family

    var body: some View {
        Group {
            if family == .accessoryCircular {
                ZStack {
                    AccessoryWidgetBackground()
                    Image(systemName: "plus").font(.title2.weight(.bold))
                }
            } else {
                VStack(alignment: .leading, spacing: 0) {
                    Image(systemName: "plus")
                        .font(.title3.weight(.semibold))
                        .frame(width: 36, height: 36)
                        .background(Color.onBrand.opacity(0.16), in: RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous))
                    Spacer(minLength: 0)
                    Text("New invoice").caleyFont(.heading)
                    Text("Paint the days").caleyFont(.caption).opacity(0.8)
                }
                .foregroundStyle(.onBrand)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .widgetURL(link("new"))
        .caleyBackground(family, tint: .brand)
    }
}

// MARK: Pieces

/// Overdue is red, as the status word is; nothing overdue is a quiet line with the paid dot
private struct OverdueLine: View {
    let count: Int

    var body: some View {
        HStack(spacing: 6) {
            if count > 0 {
                Circle().fill(Color.destructive).frame(width: 6, height: 6)
                    .background(Circle().fill(Color.destructiveTint).padding(-2.5))
                Text("\(count) overdue").caleyFont(.caption, weight: .medium).foregroundStyle(.destructive)
            } else {
                Circle().fill(Color.success).frame(width: 6, height: 6)
                Text("Nothing overdue").caleyFont(.caption).foregroundStyle(.ink2)
            }
        }
        .lineLimit(1)
        .accessibilityElement(children: .combine)
    }
}

/// The tax year, or how old the numbers are when the server couldn't be reached
private struct FootLine: View {
    let snapshot: WidgetSnapshot
    let stale: Bool

    var body: some View {
        if stale {
            OfflineTag(savedAt: snapshot.savedAt)
        } else {
            Text(snapshot.fyLabel).caleyFont(.micro).foregroundStyle(.ink3)
        }
    }
}

private struct OfflineTag: View {
    let savedAt: Date

    var body: some View {
        Label {
            Text(savedAt, format: .relative(presentation: .numeric, unitsStyle: .abbreviated))
        } icon: {
            Image(systemName: "wifi.slash")
        }
        .caleyFont(.micro)
        .foregroundStyle(.ink3)
    }
}

private struct StateMessage: View {
    let title: String
    let detail: String
    let symbol: String
    let family: WidgetFamily

    var body: some View {
        if family == .accessoryInline {
            Text("Caley: \(detail)")
        } else {
            VStack(alignment: .leading, spacing: 4) {
                Image(systemName: symbol)
                    .font(family == .accessoryCircular ? .title3 : .title2)
                    .foregroundStyle(family.isAccessory ? Color.secondary : Color.ink3)
                if family != .accessoryCircular {
                    Text(title).caleyFont(.heading).foregroundStyle(family.isAccessory ? Color.primary : Color.ink)
                    Text(detail).caleyFont(.caption).foregroundStyle(family.isAccessory ? Color.secondary : Color.ink2)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: family == .accessoryCircular ? .center : .leading)
        }
    }
}

// MARK: Previews

#Preview("Outstanding", as: .systemSmall) {
    OutstandingWidget()
} timeline: {
    CaleyEntry.sample
    CaleyEntry(date: .now, state: CaleyEntry.sample.state, hideAmounts: true)
}

#Preview("Paid and owed", as: .systemMedium) {
    PaidOwedWidget()
} timeline: {
    CaleyEntry.sample
    CaleyEntry(date: .now, state: CaleyEntry.sample.state, hideAmounts: true)
}

#Preview("This tax year", as: .systemMedium) {
    SummaryWidget()
} timeline: {
    CaleyEntry.sample
}

#Preview("Lock screen", as: .accessoryRectangular) {
    OutstandingWidget()
} timeline: {
    CaleyEntry.sample
}
