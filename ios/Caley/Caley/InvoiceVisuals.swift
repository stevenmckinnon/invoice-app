import SwiftUI

// The invoice screens' shared pieces, built on the foundation (`Theme`, `Surface`, `MoneyText`,
// `DayMarkPainter`): day fills for tiles and strips, the bill's strip, the invoice page's job
// strip and legend, a notice, and a stepper control. Presentation only.

// MARK: Day fills

/// One day's fill at any size, the web's `day-fills.ts`: work the accent, travel the accent as a
/// wash with an edge (hatched where no words sit on it), dark warm graphite, a day off a dashed
/// outline. Decoration: the caller says what it is in words.
struct DayFill: View {
    let kind: StripDay.Kind
    var radius: CGFloat = Theme.Radius.tile
    /// Travel hatched (true) or as a flat wash, for a fill that carries text
    var hatched = true

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        Group {
            switch kind {
            case .work:
                shape.fill(Color.dayWork)
            case .dark:
                shape.fill(Color.dayDark)
            case .travel:
                if hatched {
                    let radius = radius
                    Canvas { context, size in
                        DayMarkPainter.draw(StripDay(date: "", kind: .travel, direction: nil, alsoTravel: nil, overtimeHours: 0),
                                            in: CGRect(origin: .zero, size: size), radius: radius, context: &context)
                    }
                } else {
                    shape.fill(Color.brandTint).overlay(shape.strokeBorder(Color.brandLine, lineWidth: 1))
                }
            case .off:
                shape.strokeBorder(Color.rule, style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
            }
        }
        .accessibilityHidden(true)
    }
}

/// The small swatch beside a legend's or a brush's label
struct DaySwatch: View {
    let kind: StripDay.Kind
    var body: some View {
        DayFill(kind: kind, radius: Theme.Radius.mark).frame(width: 10, height: 12)
    }
}

/// The plane beside a travel day, flipped for the journey home
struct TravelPlane: View {
    let home: Bool
    var size: CGFloat = 10
    var body: some View {
        Image(systemName: "airplane")
            .font(.system(size: size, weight: .semibold))
            .scaleEffect(x: home ? -1 : 1)
            .accessibilityHidden(true)
    }
}

// MARK: Notice

/// A short message above a form: a pencil being confirmed, details still missing, what stands
/// between here and Save. A surface with its meaning in the icon (and, for problems, the title).
struct Notice<Content: View>: View {
    enum Tone { case info, warning, problem }
    let tone: Tone
    let title: String
    let symbol: String
    @ViewBuilder let content: Content

    init(_ title: String, symbol: String, tone: Tone = .info, @ViewBuilder content: () -> Content = { EmptyView() }) {
        self.title = title
        self.symbol = symbol
        self.tone = tone
        self.content = content()
    }

    private var colour: Color {
        switch tone {
        case .info: .brand
        case .warning: .warning
        case .problem: .destructive
        }
    }

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            Image(systemName: symbol)
                .font(.body.weight(.semibold))
                .foregroundStyle(colour)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 6) {
                Text(title)
                    .caleyFont(.label, weight: .semibold)
                    .foregroundStyle(tone == .problem ? Color.destructive : Color.ink)
                    .fixedSize(horizontal: false, vertical: true)
                content
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .surfaceStyle(radius: Theme.Radius.panel)
    }
}

// MARK: Stepper

/// − value + in one bordered control, the web editor's overtime field: 44pt to tap, and one
/// adjustable element for VoiceOver (swipe up and down to change it), as a system Stepper is.
struct StepperControl: View {
    let label: String
    @Binding var value: Double
    let range: ClosedRange<Double>
    var step: Double = 1
    let format: (Double) -> String

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous)
        HStack(spacing: 0) {
            button("minus", enabled: value > range.lowerBound) { value = max(range.lowerBound, value - step) }
            SurfaceDivider(axis: .vertical)
            Text(format(value))
                .caleyFont(.body, weight: .semibold, figures: true)
                .foregroundStyle(.ink)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .frame(minWidth: 52)
                .padding(.horizontal, 6)
            SurfaceDivider(axis: .vertical)
            button("plus", enabled: value < range.upperBound) { value = min(range.upperBound, value + step) }
        }
        .frame(height: 44)
        .fixedSize()
        .background(Color.surface, in: shape)
        .clipShape(shape)
        .overlay(shape.strokeBorder(Color.rule, lineWidth: 1))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
        .accessibilityValue(format(value))
        .accessibilityAdjustableAction { direction in
            switch direction {
            case .increment: value = min(range.upperBound, value + step)
            case .decrement: value = max(range.lowerBound, value - step)
            @unknown default: break
            }
        }
    }

    private func button(_ symbol: String, enabled: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol)
                .font(.body.weight(.medium))
                .foregroundStyle(enabled ? Color.ink : Color.ink3.opacity(0.5))
                .frame(width: 44, height: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(RowPressStyle())
        .disabled(!enabled)
    }
}

// MARK: Bill strip

/// The job's days across the bill, the web's `BillStrip`: a cell a day with the date beneath while
/// the job is short enough to label, the compact marks beyond two weeks
struct BillStrip: View {
    let days: [StripDay]

    var body: some View {
        if days.count > 14 {
            DayMarksView(strip: days)
        } else {
            VStack(spacing: 6) {
                HStack(spacing: 3) {
                    ForEach(Array(days.enumerated()), id: \.element.id) { index, day in
                        cell(day, first: index == 0, last: index == days.count - 1)
                    }
                }
                .frame(height: 26)
                HStack(spacing: 3) {
                    ForEach(days) { day in
                        Text(label(day))
                            .caleyFont(.caption, figures: true)
                            .foregroundStyle(.ink3)
                            .lineLimit(1)
                            .minimumScaleFactor(0.7)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
                .accessibilityHidden(true)
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(StripDay.describe(days))
            .accessibilityAddTraits(.isImage)
        }
    }

    private func cell(_ day: StripDay, first: Bool, last: Bool) -> some View {
        DayFill(kind: day.kind, radius: first || last ? Theme.Radius.tile : 3)
            .overlay(alignment: .trailing) {
                if day.overtimeHours > 0 && days.count <= 7 {
                    Text("+\(DayRun.shortHours(day.overtimeHours))h")
                        .font(.system(size: 10, weight: .semibold))
                        .foregroundStyle(day.kind == .work ? Color.onBrand : Color.ink)
                        .padding(.trailing, 5)
                }
            }
            .frame(maxWidth: .infinity)
    }

    private func label(_ day: StripDay) -> String {
        guard let date = DateOnly.parse(day.date) else { return "" }
        let number = DateOnly.format(date, .dateTime.day())
        return days.count <= 7 ? "\(DateOnly.format(date, .dateTime.weekday(.abbreviated))) \(number)" : number
    }
}

// MARK: Job strip and legend (the invoice page)

/// The job drawn as its dates, the web's `DayStrip`: weekday and date over each day, overtime
/// rising out of the day it was worked (outlined ink at 1.5×, solid ink at 2×), a plane on travel
/// and a travel sliver on a work day that had some. A long job scrolls sideways. VoiceOver reads
/// the same days as runs, in words.
struct JobStrip: View {
    let days: [StripDay]
    /// Stored overtime per date (yyyy-mm-dd), split by rate
    let overtime: [String: (at15: Decimal, at2: Decimal)]
    let spoken: [String]

    private static let perHour: CGFloat = 6
    @ScaledMetric(relativeTo: .caption) private var columnMin: CGFloat = 40

    private var headroom: CGFloat {
        let longest = overtime.values.map { NSDecimalNumber(decimal: $0.at15 + $0.at2).doubleValue }.max() ?? 0
        return longest > 0 ? CGFloat(longest) * Self.perHour + 18 : 0
    }

    var body: some View {
        Group {
            if days.count > 7 {
                ScrollView(.horizontal, showsIndicators: false) {
                    grid.frame(minWidth: CGFloat(days.count) * columnMin)
                }
            } else {
                grid
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Schedule")
        .accessibilityValue(spoken.joined(separator: ". "))
    }

    private var grid: some View {
        HStack(alignment: .bottom, spacing: 3) {
            ForEach(days) { day in column(day) }
        }
    }

    private func column(_ day: StripDay) -> some View {
        let date = DateOnly.parse(day.date)
        let ot = overtime[day.date]
        return VStack(spacing: 0) {
            Text(date.map { DateOnly.format($0, .dateTime.weekday(.abbreviated)) } ?? "")
                .caleyFont(.micro)
                .foregroundStyle(.ink3)
                // At accessibility sizes a column is narrower than "Wed"; shrink it rather than cut it
                .lineLimit(1)
                .minimumScaleFactor(0.5)
            Text(date.map { DateOnly.format($0, .dateTime.day()) } ?? "")
                .caleyFont(.label, weight: day.kind == .off ? .regular : .semibold, figures: true)
                .foregroundStyle(day.kind == .off ? Color.ink3 : Color.ink)
            VStack(spacing: 2) {
                Spacer(minLength: 0)
                if let ot, ot.at15 + ot.at2 > 0 {
                    Text("+\(DayRun.shortHours(ot.at15 + ot.at2))h")
                        .font(.system(size: 10, weight: .semibold))
                        .foregroundStyle(.ink)
                        .lineLimit(1)
                        .fixedSize()
                    cap(ot)
                }
            }
            .frame(height: headroom + 6)
            cell(day, capped: ot != nil)
        }
        .lineLimit(1)
        .frame(maxWidth: .infinity)
    }

    private func cap(_ ot: (at15: Decimal, at2: Decimal)) -> some View {
        let h = { (d: Decimal) in CGFloat(NSDecimalNumber(decimal: d).doubleValue) * Self.perHour }
        return VStack(spacing: 0) {
            if ot.at2 > 0 { Rectangle().fill(Color.ink).frame(height: max(3, h(ot.at2))) }
            if ot.at15 > 0 {
                Rectangle().fill(Color.ink.opacity(0.1))
                    .overlay(Rectangle().strokeBorder(Color.ink, lineWidth: 1))
                    .frame(height: max(3, h(ot.at15)))
            }
        }
        .clipShape(UnevenRoundedRectangle(topLeadingRadius: 3, topTrailingRadius: 3, style: .continuous))
        .padding(.horizontal, 3)
        .padding(.bottom, -2)
    }

    private func cell(_ day: StripDay, capped: Bool) -> some View {
        DayFill(kind: day.kind)
            .overlay {
                if day.kind == .travel {
                    TravelPlane(home: day.direction == "home", size: 11)
                        .foregroundStyle(.brand)
                        .padding(3)
                        .background(Color.tile, in: RoundedRectangle(cornerRadius: 3, style: .continuous))
                }
            }
            .overlay(alignment: day.alsoTravel == "home" ? .trailing : .leading) {
                if day.kind == .work, let also = day.alsoTravel {
                    GeometryReader { proxy in
                        DayFill(kind: .travel, radius: 3, hatched: false)
                            .background(Color.surface, in: RoundedRectangle(cornerRadius: 3, style: .continuous))
                            .overlay { TravelPlane(home: also == "home", size: 8).foregroundStyle(.brand) }
                            .frame(width: max(12, proxy.size.width * 0.36))
                            .frame(maxWidth: .infinity, alignment: also == "home" ? .trailing : .leading)
                    }
                }
            }
            .frame(height: 40)
    }
}

/// The strip's legend, which is the job's summary: one item for each kind that has something,
/// each with its amount and what it was, then the stored total on the quiet band
struct JobLegend: View {
    let summary: JobSummary
    let total: Decimal
    let currency: String
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let columns = Array(repeating: GridItem(.flexible(), spacing: 16, alignment: .topLeading),
                            count: typeSize.isAccessibilitySize ? 1 : 2)
        VStack(spacing: 0) {
            SurfaceSection {
                LazyVGrid(columns: columns, alignment: .leading, spacing: 14) {
                    ForEach(summary.items) { item in
                        VStack(alignment: .leading, spacing: 2) {
                            HStack(spacing: 8) {
                                swatch(item.kind)
                                Text(item.kind.label).caleyFont(.label, weight: .medium).foregroundStyle(.ink2)
                            }
                            Group {
                                if item.amount > 0 {
                                    MoneyText(item.amount, currency: currency)
                                } else {
                                    Text("–").caleyFont(.label, weight: .semibold).foregroundStyle(.ink3)
                                }
                            }
                            .padding(.leading, 18)
                            Text(item.detail).caleyFont(.caption).foregroundStyle(.ink3)
                                .fixedSize(horizontal: false, vertical: true)
                                .padding(.leading, 18)
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
            }
            SurfaceDivider()
            SurfaceSection(tone: .sub) {
                HStack(alignment: .firstTextBaseline) {
                    Text("Total").caleyFont(.label, weight: .medium).foregroundStyle(.ink2)
                    Spacer(minLength: 8)
                    MoneyText(total, currency: currency)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }

    @ViewBuilder private func swatch(_ kind: JobSummary.Kind) -> some View {
        switch kind {
        case .work: DaySwatch(kind: .work)
        case .travel: DaySwatch(kind: .travel)
        case .dark: DaySwatch(kind: .dark)
        case .overtime:
            VStack(spacing: 0) {
                Rectangle().fill(Color.ink)
                Rectangle().fill(Color.ink.opacity(0.1)).overlay(Rectangle().strokeBorder(Color.ink, lineWidth: 1))
            }
            .frame(width: 10, height: 12)
            .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.mark, style: .continuous))
            .accessibilityHidden(true)
        case .perDiems:
            RoundedRectangle(cornerRadius: Theme.Radius.mark, style: .continuous)
                .strokeBorder(Color.ink3, lineWidth: 1).frame(width: 10, height: 12).accessibilityHidden(true)
        case .expenses:
            RoundedRectangle(cornerRadius: Theme.Radius.mark, style: .continuous)
                .fill(Color.ink3.opacity(0.6)).frame(width: 10, height: 12).accessibilityHidden(true)
        }
    }
}
