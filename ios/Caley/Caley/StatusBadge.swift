import SwiftUI

/// An invoice's status as a small mark and a word, not a tinted capsule: draft hollow, sent the
/// accent, paid green, overdue red with a halo (and its word red), void a dash, unknown neutral.
/// The word is what VoiceOver reads; the mark is decoration. The web's `InvoiceStatusBadge`.
///
///     StatusMark(invoice.status)
///     StatusMark(invoice.status, style: .caption)
struct StatusMark: View {
    let status: InvoiceStatus
    var style: CaleyTextStyle = .label

    init(_ status: InvoiceStatus, style: CaleyTextStyle = .label) {
        self.status = status
        self.style = style
    }

    @ScaledMetric(relativeTo: .subheadline) private var dot: CGFloat = 7

    var body: some View {
        HStack(spacing: 7) {
            mark.accessibilityHidden(true)
            Text(status.label)
                .caleyFont(style, weight: .medium)
                .foregroundStyle(wordColor)
        }
        .lineLimit(1)
        .fixedSize()
    }

    private var wordColor: Color {
        switch status {
        case .overdue: .destructive
        case .void, .unknown: .ink3
        default: .ink2
        }
    }

    @ViewBuilder private var mark: some View {
        switch status {
        case .draft:
            Circle().strokeBorder(Color.ink3, lineWidth: 1.5).frame(width: dot, height: dot)
        case .sent:
            Circle().fill(Color.brand).frame(width: dot, height: dot)
        case .paid:
            Circle().fill(Color.success).frame(width: dot, height: dot)
        case .overdue:
            Circle().fill(Color.destructive).frame(width: dot, height: dot)
                .background(Circle().fill(Color.destructiveTint).padding(-3))
        case .void:
            RoundedRectangle(cornerRadius: 1).fill(Color.ink3).frame(width: dot, height: 1.5)
        case .unknown:
            Circle().strokeBorder(Color.ink3, lineWidth: 1.5).frame(width: dot, height: dot)
        }
    }
}

/// The old name, kept so existing callers compile: it draws a `StatusMark`.
struct StatusBadge: View {
    let status: InvoiceStatus

    var body: some View { StatusMark(status, style: .caption) }
}

struct EmptyState: View {
    let title: String
    let message: String
    let symbol: String

    var body: some View {
        ContentUnavailableView {
            Label(title, systemImage: symbol).caleyFont(.heading)
        } description: {
            Text(message).caleyFont(.label).foregroundStyle(.ink2)
        }
    }
}
