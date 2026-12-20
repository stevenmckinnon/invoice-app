import SwiftUI

/// The design's container: one white surface with a hairline edge and a tight warm shadow (radius
/// 14), divided inside by hairlines rather than stacked as separate cards. The web's `Card` with
/// `CardSection`s.
///
///     Surface {
///         SurfaceSection { Text("Invoiced this year").caleyFont(.label) }
///         SurfaceDivider()
///         SurfaceSection(tone: .sub) { Text("In drafts, not counted above") }
///     }
///
/// `Surface` doesn't pad its content; `SurfaceSection` pads by 16 (pass `padding:` to change it).
/// `.cardStyle()` is the shorthand for one padded surface, kept for the screens that use it.
struct Surface<Content: View>: View {
    var tone: SurfaceTone = .raised
    @ViewBuilder let content: Content

    init(tone: SurfaceTone = .raised, @ViewBuilder content: () -> Content) {
        self.tone = tone
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) { content }
            .frame(maxWidth: .infinity, alignment: .leading)
            .surfaceStyle(fill: tone.fill)
    }
}

enum SurfaceTone {
    /// The surface itself
    case raised
    /// A quieter band inside a surface: totals, the drafts row, a table head
    case sub
    /// No fill of its own
    case clear

    var fill: Color {
        switch self {
        case .raised: .surface
        case .sub: .surfaceSub
        case .clear: .clear
        }
    }
}

/// One section of a `Surface`, padded, optionally on the `sub` band
struct SurfaceSection<Content: View>: View {
    var tone: SurfaceTone = .clear
    var padding: EdgeInsets = EdgeInsets(top: 16, leading: 16, bottom: 16, trailing: 16)
    @ViewBuilder let content: Content

    init(tone: SurfaceTone = .clear, padding: EdgeInsets = EdgeInsets(top: 16, leading: 16, bottom: 16, trailing: 16),
         @ViewBuilder content: () -> Content) {
        self.tone = tone
        self.padding = padding
        self.content = content()
    }

    init(tone: SurfaceTone = .clear, padding: CGFloat, @ViewBuilder content: () -> Content) {
        self.init(tone: tone, padding: EdgeInsets(top: padding, leading: padding, bottom: padding, trailing: padding),
                  content: content)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) { content }
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(tone.fill)
    }
}

/// A hairline between sections, or between rows (`inset` leaves the leading edge clear, as a
/// list's separator does). Vertical with `axis: .vertical`, for columns side by side.
struct SurfaceDivider: View {
    var axis: Axis = .horizontal
    var inset: CGFloat = 0

    var body: some View {
        switch axis {
        case .horizontal:
            Rectangle().fill(Color.hairline).frame(height: Theme.hairline).padding(.leading, inset)
                .accessibilityHidden(true)
        case .vertical:
            Rectangle().fill(Color.hairline).frame(width: Theme.hairline)
                .accessibilityHidden(true)
        }
    }
}

/// A section's heading, in the heading style, marked as a header for VoiceOver.
///
///     SectionHeading("Recent invoices") { Button("All invoices") { … }.buttonStyle(.caleyLink) }
struct SectionHeading<Trailing: View>: View {
    let title: String
    @ViewBuilder var trailing: Trailing

    init(_ title: String, @ViewBuilder trailing: () -> Trailing = { EmptyView() }) {
        self.title = title
        self.trailing = trailing()
    }

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
            Text(title).caleyFont(.heading).foregroundStyle(.ink).accessibilityAddTraits(.isHeader)
            Spacer(minLength: 8)
            trailing
        }
    }
}

extension View {
    /// One padded surface. The old card, re-pointed at the design.
    func cardStyle() -> some View {
        padding(16).frame(maxWidth: .infinity, alignment: .leading).surfaceStyle()
    }
}

/// A small coloured dot before a label, as the stat band's "Paid" and "Outstanding"
struct DotLabelStyle: LabelStyle {
    let tint: Color
    func makeBody(configuration: Configuration) -> some View {
        HStack(spacing: 7) {
            Circle().fill(tint).frame(width: 7, height: 7).accessibilityHidden(true)
            configuration.title.foregroundStyle(.ink2)
        }
    }
}
