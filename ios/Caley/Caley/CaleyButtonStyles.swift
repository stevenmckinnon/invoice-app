import SwiftUI

/// The design's buttons: primary (the accent), secondary (surface with a control edge), quiet (no
/// fill until pressed), destructive (red), and a text link. Radius 8, at least 44pt tall, a darker
/// fill when pressed and half strength when disabled. The web's `Button` variants.
///
///     Button("Create invoice", action: save).buttonStyle(.caleyPrimary)
///     Button("Cancel") { dismiss() }.buttonStyle(.caleySecondary)
///     Button("Delete", role: .destructive) { … }.buttonStyle(.caleyDestructive)
///     Button("All invoices") { … }.buttonStyle(.caleyLink)
///     Button("New invoice", systemImage: "plus") { … }.buttonStyle(CaleyButtonStyle(.primary, size: .large, fullWidth: true))
struct CaleyButtonStyle: ButtonStyle {
    enum Kind { case primary, secondary, quiet, destructive }
    enum Size {
        /// 44pt, label size
        case regular
        /// 50pt, body size: the one main action of a screen
        case large
    }

    let kind: Kind
    var size: Size = .regular
    var fullWidth = false

    init(_ kind: Kind, size: Size = .regular, fullWidth: Bool = false) {
        self.kind = kind
        self.size = size
        self.fullWidth = fullWidth
    }

    func makeBody(configuration: Configuration) -> some View {
        CaleyButton(configuration: configuration, kind: kind, size: size, fullWidth: fullWidth)
    }

    private struct CaleyButton: View {
        let configuration: Configuration
        let kind: Kind
        let size: Size
        let fullWidth: Bool
        @Environment(\.isEnabled) private var isEnabled
        @Environment(\.colorScheme) private var scheme

        var body: some View {
            let pressed = configuration.isPressed
            let shape = RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous)
            configuration.label
                .caleyFont(size == .large ? .body : .label, weight: .semibold)
                .lineLimit(2)
                .multilineTextAlignment(.center)
                .foregroundStyle(foreground)
                .padding(.horizontal, size == .large ? 20 : 14)
                .padding(.vertical, 8)
                .frame(maxWidth: fullWidth ? .infinity : nil, minHeight: size == .large ? 50 : 44)
                .background {
                    switch kind {
                    case .primary:
                        shape.fill(pressed ? Color.brandPress : Color.brand)
                            .overlay(shape.strokeBorder(.white.opacity(scheme == .dark ? 0.18 : 0.12), lineWidth: 1).blendMode(.plusLighter))
                            .shadow(color: .black.opacity(scheme == .dark ? 0.4 : 0.14), radius: 1, y: 1)
                    case .destructive:
                        shape.fill(pressed ? Color.destructivePress : Color.destructive)
                            .shadow(color: .black.opacity(scheme == .dark ? 0.4 : 0.14), radius: 1, y: 1)
                    case .secondary:
                        shape.fill(pressed ? Color.hover : Color.surface)
                            .overlay(shape.strokeBorder(Color.rule, lineWidth: 1))
                    case .quiet:
                        shape.fill(pressed ? Color.muted : Color.clear)
                    }
                }
                .contentShape(shape)
                .opacity(isEnabled ? 1 : 0.5)
                .scaleEffect(pressed ? 0.98 : 1)
                .animation(.easeOut(duration: 0.12), value: pressed)
        }

        private var foreground: Color {
            switch kind {
            case .primary: .onBrand
            case .destructive: .onDestructive
            case .secondary, .quiet: .ink
            }
        }
    }
}

/// Accent text, for "All invoices" and the like: no fill, dims when pressed, 44pt to tap
struct CaleyLinkButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .caleyFont(.label, weight: .medium)
            .foregroundStyle(.brand)
            .frame(minHeight: 44)
            .contentShape(Rectangle())
            .opacity(configuration.isPressed ? 0.55 : 1)
    }
}

extension ButtonStyle where Self == CaleyButtonStyle {
    static var caleyPrimary: CaleyButtonStyle { CaleyButtonStyle(.primary) }
    static var caleySecondary: CaleyButtonStyle { CaleyButtonStyle(.secondary) }
    static var caleyQuiet: CaleyButtonStyle { CaleyButtonStyle(.quiet) }
    static var caleyDestructive: CaleyButtonStyle { CaleyButtonStyle(.destructive) }
}

extension ButtonStyle where Self == CaleyLinkButtonStyle {
    static var caleyLink: CaleyLinkButtonStyle { CaleyLinkButtonStyle() }
}

// MARK: Text fields

/// A text field to match the buttons: muted fill, a control edge, radius 8, at least 44pt tall,
/// red edge while `error` is set.
///
///     TextField("Job name", text: $job).textFieldStyle(.caley)
///     TextField("Day rate", text: $rate).caleyField(error: rateError)
struct CaleyTextFieldStyle: TextFieldStyle {
    var error = false

    // swiftlint:disable:next identifier_name
    func _body(configuration: TextField<Self._Label>) -> some View {
        configuration.caleyField(error: error)
    }
}

extension TextFieldStyle where Self == CaleyTextFieldStyle {
    static var caley: CaleyTextFieldStyle { CaleyTextFieldStyle() }
}

extension View {
    /// The field look on any input (a TextField, a SecureField, a TextEditor's frame)
    func caleyField(error: Bool = false) -> some View {
        let shape = RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous)
        return self
            .caleyFont(.body)
            .foregroundStyle(.ink)
            .padding(.horizontal, 12)
            .padding(.vertical, 10)
            .frame(minHeight: 44)
            .background(Color.surface, in: shape)
            .overlay(shape.strokeBorder(error ? Color.destructive : Color.rule, lineWidth: error ? 1.5 : 1))
    }
}
