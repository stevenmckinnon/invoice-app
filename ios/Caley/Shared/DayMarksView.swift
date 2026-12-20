import SwiftUI

/// A job's days as a compact strip of marks, for list rows and the top of an invoice: work solid
/// accent, travel hatched accent, dark warm graphite, and an ink dot above a day with overtime. A
/// day off inside the job is a small gap. VoiceOver reads it in words ("3 work days, 1 travel day,
/// 2 hours overtime"). The web's `DayMarks.tsx`.
///
///     DayMarksView(days: invoice.days ?? [], size: .small)      // takes the days as the API sends them
///     DayMarksView(days: detail.days)                            // .medium, 7 by 16
///     DayMarksView(days: invoice.days ?? [], faded: true)        // a void invoice
///
/// Count-based invoices have no days: it draws nothing for them (an empty view).
struct DayMarksView: View {
    enum Size {
        /// Phone rows: marks 5 by 12
        case small
        /// 7 by 16
        case medium

        var mark: CGSize { self == .small ? CGSize(width: 5, height: 12) : CGSize(width: 7, height: 16) }
        var off: CGFloat { self == .small ? 2 : 4 }
        var gap: CGFloat { 2 }
        /// Room above the marks for the overtime dot
        var top: CGFloat { self == .small ? 4 : 6 }
    }

    let strip: [StripDay]
    var size: Size = .medium
    /// Drawn at 30%, for void invoices
    var faded = false

    init(days: [InvoiceDay], size: Size = .medium, faded: Bool = false) {
        self.strip = StripDay.strip(days)
        self.size = size
        self.faded = faded
    }

    init(strip: [StripDay], size: Size = .medium, faded: Bool = false) {
        self.strip = strip
        self.size = size
        self.faded = faded
    }

    private var width: CGFloat {
        guard !strip.isEmpty else { return 0 }
        let widths = strip.map { $0.kind == .off ? size.off : size.mark.width }
        return widths.reduce(0, +) + size.gap * CGFloat(strip.count - 1)
    }

    var body: some View {
        if !strip.isEmpty {
            let size = self.size
            let strip = self.strip
            Canvas { context, canvas in
                var x: CGFloat = 0
                for day in strip {
                    if day.kind == .off {
                        x += size.off + size.gap
                        continue
                    }
                    let rect = CGRect(x: x, y: size.top, width: size.mark.width, height: size.mark.height)
                    DayMarkPainter.draw(day, in: rect, context: &context)
                    if day.overtimeHours > 0 {
                        DayMarkPainter.overtimeDot(above: rect, context: &context)
                    }
                    x += size.mark.width + size.gap
                }
            }
            .frame(width: width, height: size.mark.height + size.top)
            .opacity(faded ? 0.3 : 1)
            .accessibilityElement()
            .accessibilityLabel(StripDay.describe(strip))
            .accessibilityAddTraits(.isImage)
        }
    }
}

/// How one day is drawn, shared by the strip and the dashboard's schedule so they always agree.
enum DayMarkPainter {
    /// A day's mark in `rect`. `draft` outlines it instead of filling: a draft isn't money yet.
    static func draw(_ day: StripDay, in rect: CGRect, draft: Bool = false, radius: CGFloat = Theme.Radius.mark,
                     context: inout GraphicsContext) {
        let shape = Path(roundedRect: rect, cornerRadius: min(radius, rect.width / 2), style: .continuous)
        let line: CGFloat = 1.5
        let inner = Path(roundedRect: rect.insetBy(dx: line / 2, dy: line / 2),
                         cornerRadius: max(0, min(radius, rect.width / 2) - line / 2), style: .continuous)
        switch day.kind {
        case .work:
            if draft { context.stroke(inner, with: .color(.brand), lineWidth: line) } else { context.fill(shape, with: .color(.brand)) }
        case .travel:
            if draft {
                context.stroke(inner, with: .color(.brandLine), lineWidth: line)
            } else {
                context.fill(shape, with: .color(.brandTint))
                var hatch = context
                hatch.clip(to: shape)
                // 135° stripes, 1.5 wide every 4, as the web's `day-travel`
                var stripes = Path()
                var offset: CGFloat = -rect.height
                while offset < rect.width + rect.height {
                    stripes.move(to: CGPoint(x: rect.minX + offset, y: rect.maxY))
                    stripes.addLine(to: CGPoint(x: rect.minX + offset + rect.height, y: rect.minY))
                    offset += 4
                }
                hatch.stroke(stripes, with: .color(.brandLine), lineWidth: 1.5)
                context.stroke(inner, with: .color(.brandLine), lineWidth: 1)
            }
        case .dark:
            if draft { context.stroke(inner, with: .color(.dayDark), lineWidth: line) } else { context.fill(shape, with: .color(.dayDark)) }
        case .off:
            break
        }
    }

    /// The 3pt ink dot above a day with overtime
    static func overtimeDot(above rect: CGRect, context: inout GraphicsContext) {
        let dot = CGRect(x: rect.midX - 1.5, y: rect.minY - 4.5, width: 3, height: 3)
        context.fill(Path(ellipseIn: dot), with: .color(.ink))
    }

    /// A count-based job (no dated days): one neutral outlined mark
    static func undated(in rect: CGRect, context: inout GraphicsContext) {
        let shape = Path(roundedRect: rect, cornerRadius: Theme.Radius.mark, style: .continuous)
        context.fill(shape, with: .color(.muted))
        context.stroke(Path(roundedRect: rect.insetBy(dx: 0.75, dy: 0.75), cornerRadius: Theme.Radius.mark, style: .continuous),
                       with: .color(.ink3), lineWidth: 1.5)
    }
}
