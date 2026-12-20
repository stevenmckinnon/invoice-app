import SwiftUI

// Pieces the settings-like screens share (Account, the forms, Clients, the Diary, the chats list),
// built on the foundation in `Surface.swift`, `CaleyButtonStyles.swift` and `Theme.swift`.

/// One group of a form as a section of a surface: a heading, one short line under it, then the
/// fields. Sections sit in one `Surface`, divided by `SurfaceDivider`s, never stacked as cards.
/// The web's `FormSection` in its stacked layout.
///
///     Surface {
///         FormSurfaceSection("Address") { LabeledField(…) }
///         SurfaceDivider()
///         FormSurfaceSection("Bank details", description: "…") { … }
///     }
struct FormSurfaceSection<Content: View>: View {
    let title: String
    var description: String?
    @ViewBuilder let content: Content

    init(_ title: String, description: String? = nil, @ViewBuilder content: () -> Content) {
        self.title = title
        self.description = description
        self.content = content()
    }

    var body: some View {
        SurfaceSection {
            VStack(alignment: .leading, spacing: 4) {
                Text(title).caleyFont(.heading).foregroundStyle(.ink).accessibilityAddTraits(.isHeader)
                if let description {
                    Text(description)
                        .caleyFont(.label)
                        .foregroundStyle(.ink2)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
            .padding(.bottom, 14)
            VStack(alignment: .leading, spacing: 14) { content }
        }
    }
}

/// A row of a surface that opens something: a title, an optional value and a chevron, 44pt and up.
/// Put it in a `NavigationLink` or a `Button` with `.buttonStyle(SurfaceRowButtonStyle())`.
struct SurfaceRowLabel: View {
    let title: String
    var value: String?
    var systemImage: String?
    var tint: Color = .ink
    /// "chevron.right" for a push, "arrow.up.forward" for something that leaves, nil for none
    var accessory: String? = "chevron.right"
    @ScaledMetric(relativeTo: .body) private var iconWidth: CGFloat = 22

    var body: some View {
        HStack(spacing: 12) {
            if let systemImage {
                Image(systemName: systemImage)
                    .font(.body)
                    .foregroundStyle(tint == .ink ? Color.ink2 : tint)
                    .frame(width: iconWidth)
                    .accessibilityHidden(true)
            }
            Text(title).caleyFont(.body).foregroundStyle(tint).multilineTextAlignment(.leading)
            Spacer(minLength: 8)
            if let value {
                Text(value).caleyFont(.label).foregroundStyle(.ink2).lineLimit(1)
            }
            if let accessory {
                Image(systemName: accessory)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.ink3)
                    .accessibilityHidden(true)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
        .contentShape(Rectangle())
    }
}

/// A full-width row pressed: the hover fill, as a native row highlights, without moving anything
struct SurfaceRowButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .background(configuration.isPressed ? Color.hover : Color.clear)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }
}

/// A native toggle with its explanation under it, as one section of a surface
struct ToggleSurfaceSection: View {
    let title: String
    @Binding var isOn: Bool
    var footnote: String?
    var disabled = false

    var body: some View {
        SurfaceSection(padding: EdgeInsets(top: 12, leading: 16, bottom: 14, trailing: 16)) {
            Toggle(isOn: $isOn) {
                Text(title).caleyFont(.body).foregroundStyle(.ink)
            }
            .frame(minHeight: 44)
            .disabled(disabled)
            if let footnote {
                Text(footnote)
                    .caleyFont(.caption)
                    .foregroundStyle(.ink2)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

/// A note under a surface, in the meta colour: what a group of rows above it does
struct SurfaceFootnote: View {
    let text: String
    init(_ text: String) { self.text = text }

    var body: some View {
        Text(text)
            .caleyFont(.caption)
            .foregroundStyle(.ink2)
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 16)
    }
}

/// News inside a form, neither an error nor a success: the quiet band with a hairline edge. A
/// `warning` notice carries an amber mark (something still needed). The web's `AuthNotice`.
struct ThemeNotice: View {
    let title: String
    var detail: String?
    var warning = false

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            if warning {
                Circle().fill(Color.warning).frame(width: 7, height: 7)
                    .alignmentGuide(.firstTextBaseline) { $0[.bottom] - 1 }
                    .accessibilityHidden(true)
            }
            VStack(alignment: .leading, spacing: 3) {
                Text(title).caleyFont(.label, weight: .medium).foregroundStyle(.ink)
                if let detail {
                    Text(detail).caleyFont(.label).foregroundStyle(.ink2)
                }
            }
            .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 14)
        .padding(.vertical, 12)
        .background(Color.surfaceSub, in: RoundedRectangle(cornerRadius: Theme.Radius.panel, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.panel, style: .continuous).strokeBorder(Color.hairline))
        .accessibilityElement(children: .combine)
    }
}

/// An error said under the form it belongs to
struct FormError: View {
    let message: String
    init(_ message: String) { self.message = message }

    var body: some View {
        Text(message)
            .caleyFont(.label)
            .foregroundStyle(.destructive)
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// A menu's label drawn as a field: the choice in ink (or the prompt in the meta colour) and the
/// up-down chevron. Matches `caleyField`.
struct MenuFieldLabel: View {
    let text: String
    var placeholder = false
    var error = false

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous)
        HStack(spacing: 8) {
            Text(text).caleyFont(.body).foregroundStyle(placeholder ? Color.ink3 : Color.ink)
            Spacer(minLength: 4)
            Image(systemName: "chevron.up.chevron.down").font(.caption.weight(.semibold)).foregroundStyle(.ink3)
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity, minHeight: 44)
        .background(Color.surface, in: shape)
        .overlay(shape.strokeBorder(error ? Color.destructive : Color.rule, lineWidth: error ? 1.5 : 1))
        .contentShape(shape)
    }
}

/// A field's small label above it, as `LabeledField` draws its own
struct FieldLabel: View {
    let text: String
    init(_ text: String) { self.text = text }
    var body: some View { Text(text).caleyFont(.caption, weight: .medium).foregroundStyle(.ink2) }
}

// MARK: Surfaces made of list rows

/// Where a row sits in a surface built from `List` rows, which keeps the list's own swipe actions
enum SurfaceRowPosition {
    case only, first, middle, last

    static func at(_ index: Int, of count: Int) -> SurfaceRowPosition {
        if count <= 1 { return .only }
        if index == 0 { return .first }
        return index == count - 1 ? .last : .middle
    }

    var isTop: Bool { self == .only || self == .first }
    var isBottom: Bool { self == .only || self == .last }
}

extension View {
    /// Makes this `List` row one piece of a surface: the rows of a section together draw one
    /// rounded surface with its edge and shadow, divided by hairlines, inset from the screen's edge
    /// like the rest of the design. Use in a `.plain` list; the system separators are hidden.
    func surfaceRow(_ position: SurfaceRowPosition, divider: Bool = true, dividerInset: CGFloat = 16,
                    selected: Bool = false, horizontalInset: CGFloat = 16) -> some View {
        listRowBackground(SurfaceRowBackground(position: position, divider: divider && !position.isTop,
                                               dividerInset: dividerInset, selected: selected,
                                               horizontalInset: horizontalInset))
            .listRowSeparator(.hidden)
            .listRowInsets(EdgeInsets(top: 0, leading: horizontalInset, bottom: 0, trailing: horizontalInset))
    }

    /// A clear row of a `.plain` list: space between surfaces, or a heading over one
    func clearListRow(top: CGFloat = 0, bottom: CGFloat = 0, horizontalInset: CGFloat = 16) -> some View {
        listRowBackground(Color.clear)
            .listRowSeparator(.hidden)
            .listRowInsets(EdgeInsets(top: top, leading: horizontalInset, bottom: bottom, trailing: horizontalInset))
    }
}

/// One row's share of a surface. The full surface shape is drawn taller than the row (past the
/// edges it shares with its neighbours) and masked to the row, so the rows join without seams.
struct SurfaceRowBackground: View {
    let position: SurfaceRowPosition
    var divider = true
    var dividerInset: CGFloat = 16
    var selected = false
    var horizontalInset: CGFloat = 16

    var body: some View {
        let overhang: CGFloat = 40
        ZStack(alignment: .top) {
            Color.clear
                .surfaceStyle(fill: selected ? .hover : .surface)
                .padding(.top, position.isTop ? 0 : -overhang)
                .padding(.bottom, position.isBottom ? 0 : -overhang)
            if divider {
                Rectangle().fill(Color.hairline).frame(height: Theme.hairline).padding(.leading, dividerInset)
            }
        }
        .padding(.horizontal, horizontalInset)
        // Room for the shadow past the row's own edges where the surface really ends
        .mask(Rectangle().padding(.horizontal, -12)
            .padding(.top, position.isTop ? -12 : 0)
            .padding(.bottom, position.isBottom ? -20 : 0))
        .accessibilityHidden(true)
    }
}
