import SwiftUI
import TipKit

/// A Monday-first month grid you paint with a brush. Tap a date to paint it; tapping a date the brush
/// already matches only selects it, so you can set its overtime (the panel below removes it). Touch
/// and hold, then drag, to paint a run, or to clear one when it starts on a matching date. A plain
/// swipe still scrolls the page.
struct DayCalendarView: View {
    @Binding var painted: Painted
    @Binding var selected: String?
    let brush: Brush

    @State private var year: Int
    @State private var month: Int // 0-based
    @State private var erasing: Bool?
    @State private var lastStroked: String?
    /// Whether this drag painted anything, which is what the editor's tips listen for
    @State private var strokePainted = false

    @ScaledMetric(relativeTo: .subheadline) private var cellHeight: CGFloat = 46
    private let spacing: CGFloat = 4
    private let weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

    init(painted: Binding<Painted>, selected: Binding<String?>, brush: Brush, initialMonth: String) {
        _painted = painted
        _selected = selected
        self.brush = brush
        let parts = initialMonth.prefix(10).split(separator: "-").compactMap { Int($0) }
        _year = State(initialValue: parts.first ?? 2026)
        _month = State(initialValue: parts.count > 1 ? parts[1] - 1 : 0)
    }

    private var cells: [String] { DateOnly.monthGrid(year: year, month: month) }
    private var rows: Int { cells.count / 7 }
    private var gridHeight: CGFloat { CGFloat(rows) * cellHeight + CGFloat(max(rows - 1, 0)) * spacing }
    private var monthTitle: String {
        DateOnly.parse(String(format: "%04d-%02d-01", year, month + 1))
            .map { DateOnly.format($0, .dateTime.month(.wide).year()) } ?? ""
    }

    var body: some View {
        VStack(spacing: 8) {
            HStack {
                Button { step(-1) } label: {
                    Image(systemName: "chevron.left").font(.body.weight(.semibold)).foregroundStyle(.ink2)
                        .frame(width: 44, height: 44).contentShape(Rectangle())
                }
                .buttonStyle(RowPressStyle())
                .accessibilityLabel("Previous month")
                Spacer()
                Text(monthTitle).caleyFont(.heading).foregroundStyle(.ink)
                Spacer()
                Button { step(1) } label: {
                    Image(systemName: "chevron.right").font(.body.weight(.semibold)).foregroundStyle(.ink2)
                        .frame(width: 44, height: 44).contentShape(Rectangle())
                }
                .buttonStyle(RowPressStyle())
                .accessibilityLabel("Next month")
            }

            // The tiles sit in a recessed well, so the raised days read as things to press
            VStack(spacing: 6) {
                HStack(spacing: spacing) {
                    ForEach(Array(weekdays.enumerated()), id: \.offset) { _, d in
                        Text(d).caleyFont(.caption, weight: .medium).foregroundStyle(.ink3).frame(maxWidth: .infinity)
                            .lineLimit(1).minimumScaleFactor(0.7)
                    }
                }
                .padding(.top, 2)
                // Short names read badly, and every date's label already says its weekday
                .accessibilityHidden(true)

                GeometryReader { proxy in
                    let cellWidth = (proxy.size.width - spacing * 6) / 7
                    VStack(spacing: spacing) {
                        ForEach(0..<rows, id: \.self) { row in
                            HStack(spacing: spacing) {
                                ForEach(0..<7, id: \.self) { col in
                                    let date = cells[row * 7 + col]
                                    DayCell(
                                        date: date, day: painted[date],
                                        inMonth: Int(date.dropFirst(5).prefix(2)) == month + 1,
                                        isSelected: selected == date,
                                        brush: brush
                                    )
                                    .frame(width: cellWidth, height: cellHeight)
                                    .onTapGesture { tap(date) }
                                }
                            }
                        }
                    }
                    .contentShape(Rectangle())
                    .gesture(
                        LongPressGesture(minimumDuration: 0.25)
                            .sequenced(before: DragGesture(minimumDistance: 0))
                            .onChanged { value in
                                guard case .second(true, let drag?) = value else { return }
                                stroke(at: drag.location, cellWidth: cellWidth)
                            }
                            .onEnded { _ in
                                if strokePainted {
                                    // They've found runs, so that tip is done, and overtime is next
                                    PaintRunTip().invalidate(reason: .actionPerformed)
                                    Task { await OvertimeTip.paintedRun.donate() }
                                }
                                erasing = nil
                                lastStroked = nil
                                strokePainted = false
                            }
                    )
                }
                .frame(height: gridHeight)
            }
            .padding(4)
            .background(Color.inset, in: RoundedRectangle(cornerRadius: Theme.Radius.panel, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: Theme.Radius.panel, style: .continuous).strokeBorder(Color.hairline, lineWidth: Theme.hairline))
        }
        // Seven columns have a fixed width, so the grid stops growing before dates stop fitting
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
    }

    private func step(_ delta: Int) {
        var m = month + delta, y = year
        if m < 0 { m = 11; y -= 1 } else if m > 11 { m = 0; y += 1 }
        month = m
        year = y
    }

    /// A tap never erases: you tap a painted day to open it for overtime, and erasing it there meant
    /// tapping twice more to get it back
    private func tap(_ date: String) {
        if !DayEditor.matches(painted[date], brush) {
            painted = DayEditor.applyStroke(painted, date: date, brush: brush, erasing: false)
            Task { await PaintRunTip.tappedDate.donate() }
        }
        selected = date
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
    }

    private func stroke(at point: CGPoint, cellWidth: CGFloat) {
        let col = Int(point.x / (cellWidth + spacing))
        let row = Int(point.y / (cellHeight + spacing))
        guard (0..<7).contains(col), (0..<rows).contains(row) else { return }
        let date = cells[row * 7 + col]
        guard date != lastStroked else { return }
        lastStroked = date
        // The first date decides whether this stroke paints or erases
        let isErasing = erasing ?? DayEditor.matches(painted[date], brush)
        erasing = isErasing
        let next = DayEditor.applyStroke(painted, date: date, brush: brush, erasing: isErasing)
        if next != painted {
            painted = next
            if !isErasing { strokePainted = true }
            UISelectionFeedbackGenerator().selectionChanged()
        }
        selected = date
    }
}

private struct DayCell: View {
    let date: String
    let day: PaintedDay?
    let inMonth: Bool
    let isSelected: Bool
    let brush: Brush

    // The marks grow with the text, within the calendar's own cap
    @ScaledMetric(relativeTo: .caption2) private var planeSize: CGFloat = 9
    @ScaledMetric(relativeTo: .caption2) private var overtimeSize: CGFloat = 9
    @Environment(\.colorScheme) private var scheme

    private var isToday: Bool { date == DateOnly.isoLocal(.now) }
    private var shape: RoundedRectangle { RoundedRectangle(cornerRadius: Theme.Radius.tile, style: .continuous) }

    var body: some View {
        ZStack(alignment: .topLeading) {
            tile
            HStack(spacing: 2) {
                Text(String(Int(date.suffix(2)) ?? 0))
                    .caleyFont(.label, weight: day == nil && !inMonth ? .regular : .medium, figures: true)
                    .underline(isToday, color: textColor)
                if let plane {
                    TravelPlane(home: plane == .home, size: planeSize)
                }
            }
            .foregroundStyle(textColor)
            .lineLimit(1)
            // Words never sit on the hatch: they get a plain chip
            .padding(.horizontal, day?.kind == .travel ? 3 : 0)
            .padding(.vertical, day?.kind == .travel ? 1 : 0)
            .background {
                if day?.kind == .travel { RoundedRectangle(cornerRadius: 3, style: .continuous).fill(Color.tile) }
            }
            .padding(.horizontal, day?.kind == .travel ? 3 : 6)
            .padding(.top, 5)
            if let hours = day?.overtimeHours, hours > 0 {
                // A chip in the tile's own ink, so it reads on any fill
                Text("+\(hours.formatted())h")
                    .font(.system(size: overtimeSize, weight: .bold).monospacedDigit())
                    .lineLimit(1)
                    .foregroundStyle(day?.kind == .work ? Color.brand : Color.canvas)
                    .padding(.horizontal, 3)
                    .background(day?.kind == .work ? Color.onBrand : Color.ink,
                                in: RoundedRectangle(cornerRadius: 4, style: .continuous))
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottomTrailing)
                    .padding(3)
            }
        }
        .overlay {
            if isSelected {
                // An ink ring outside the tile, so a selected day never looks like a painted one
                RoundedRectangle(cornerRadius: Theme.Radius.tile + 3, style: .continuous)
                    .strokeBorder(Color.ink, lineWidth: 2)
                    .padding(-3)
            }
        }
        .contentShape(Rectangle())
        .accessibilityElement()
        .accessibilityLabel(accessibilityLabel)
        .accessibilityHint(accessibilityHint)
        .accessibilityAddTraits(isSelected ? [.isButton, .isSelected] : .isButton)
    }

    @ViewBuilder private var tile: some View {
        switch day?.kind {
        case nil:
            if inMonth {
                shape.fill(Color.tile)
                    .shadow(color: Color(red: 0.24, green: 0.16, blue: 0.08).opacity(scheme == .dark ? 0 : 0.08), radius: 1, y: 1)
                    .overlay(shape.strokeBorder(Color.edge, lineWidth: Theme.hairline))
            } else {
                Color.clear
            }
        case .work?:
            shape.fill(Color.dayWork).overlay(shape.strokeBorder(Color.brandPress, lineWidth: Theme.hairline))
        case .travel?:
            DayFill(kind: .travel)
        case .dark?:
            shape.fill(Color.dayDark)
        case .off?:
            DayFill(kind: .off)
        }
    }

    /// Which way the plane points: a travel day's direction, or that a work day also had travel
    private var plane: TravelSide? {
        switch day?.kind {
        case .travel?: day?.direction ?? .out
        case .work?:
            switch day?.alsoTravel {
            case .set(let side)?: side
            case .auto?: .out
            case nil: nil
            }
        default: nil
        }
    }

    private var textColor: Color {
        switch day?.kind {
        case nil: inMonth ? .ink : .ink3
        case .work?: .onBrand
        case .travel?: .brand
        case .dark?: .onDayDark
        case .off?: .ink3
        }
    }

    private var accessibilityLabel: String {
        let when = DateOnly.parse(date).map { DateOnly.format($0, .dateTime.weekday(.wide).day().month(.wide)) } ?? date
        guard let day else { return "\(when), no day" }
        var parts = [when]
        switch day.kind {
        case .work:
            switch day.alsoTravel {
            case .set(.out): parts.append("work and travel, flew in")
            case .set(.home): parts.append("work and travel, flew home")
            case .auto: parts.append("work and travel")
            case nil: parts.append("work")
            }
        case .travel:
            switch day.direction {
            case .out: parts.append("travel, flew in")
            case .home: parts.append("travel, flew home")
            case nil: parts.append("travel")
            }
        case .dark: parts.append("dark day")
        case .off: parts.append("off")
        }
        if let hours = day.overtimeHours, hours > 0 {
            parts.append("\(hours.formatted()) \(hours == 1 ? "hour" : "hours") overtime")
        }
        return parts.joined(separator: ", ")
    }

    /// What a tap will do with the brush in hand: paint, or only select a day it already matches
    private var accessibilityHint: String {
        if DayEditor.matches(day, brush) { return "Selects it" }
        let what: String = switch brush {
        case .work: "a work day"
        case .worktravel: "a work and travel day"
        case .travel: "a travel day"
        case .dark: "a dark day"
        case .off: "a day off"
        }
        return "Paints it as \(what)"
    }
}
