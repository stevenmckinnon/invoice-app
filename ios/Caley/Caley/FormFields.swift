import SwiftUI

/// A labelled text field in the design's field style (`caleyField`), shared by the client and
/// profile forms.
struct LabeledField: View {
    let label: String
    @Binding var text: String
    var prompt = ""
    var keyboard: UIKeyboardType = .default
    var capitalization: TextInputAutocapitalization = .sentences
    var monospaced = false
    /// Said under the field, which is outlined in red, while it holds something that can't be saved
    var error: String?

    private var hasDoneKey: Bool { keyboard == .decimalPad || keyboard == .numberPad }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label).caleyFont(.caption, weight: .medium).foregroundStyle(.ink2)
            TextField(prompt, text: $text)
                .keyboardType(keyboard)
                .textInputAutocapitalization(capitalization)
                .autocorrectionDisabled(keyboard != .default || monospaced)
                .font(monospaced ? .body.monospaced() : .caley(.body))
                .caleyField(error: error != nil)
                .modifier(KeyboardDone(enabled: hasDoneKey))
            if let error { Text(error).caleyFont(.caption).foregroundStyle(.destructive) }
        }
    }
}

extension View {
    /// A Done key above the keyboard while this field has focus. Number and decimal pads have no
    /// return key, so without it the keyboard can only be put away by scrolling.
    func keyboardDone() -> some View { modifier(KeyboardDone(enabled: true)) }
}

private struct KeyboardDone: ViewModifier {
    let enabled: Bool
    @FocusState private var focused: Bool

    func body(content: Content) -> some View {
        if enabled {
            content
                .focused($focused)
                .toolbar {
                    ToolbarItemGroup(placement: .keyboard) {
                        if focused {
                            Spacer()
                            Button("Done") { focused = false }.fontWeight(.semibold)
                        }
                    }
                }
        } else {
            content
        }
    }
}

struct CardSection<Content: View>: View {
    let title: String
    var footnote: String?
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(title).caleyFont(.heading).foregroundStyle(.ink).accessibilityAddTraits(.isHeader)
            content
            if let footnote {
                Text(footnote).caleyFont(.caption).foregroundStyle(.ink2)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardStyle()
    }
}

/// A saving bar pinned to the bottom of a form sheet
struct SaveBar: View {
    let title: String
    let busy: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                if busy { ProgressView().tint(.onBrand) }
                Text(title)
            }
        }
        .buttonStyle(CaleyButtonStyle(.primary, size: .large, fullWidth: true))
        .disabled(busy)
        .padding(.horizontal, 16).padding(.vertical, 10)
        .background(.bar)
    }
}

/// Fields side by side while they fit, stacked once text is large enough that two columns would
/// squeeze each one to a few characters.
struct AdaptiveRow<Content: View>: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    var alignment: VerticalAlignment = .top
    @ViewBuilder let content: Content

    var body: some View {
        if typeSize >= .xxLarge {
            VStack(alignment: .leading, spacing: 12) { content }
        } else {
            HStack(alignment: alignment, spacing: 12) { content }
        }
    }
}

extension View {
    /// A whole screen (its title, toolbar and content) as one centred column on an iPad, so the
    /// title and the buttons line up with the content instead of sitting at the screen's far edges.
    /// The background still runs edge to edge. A no-op on a phone.
    func readableColumn(_ width: CGFloat = 760) -> some View {
        frame(maxWidth: width).frame(maxWidth: .infinity).background(Color.canvas.ignoresSafeArea())
    }

    /// On an iPad a full-width card is a long way from its own edge. Cap the content at a width that
    /// reads well and centre it, leaving the background to run edge to edge. A no-op on a phone.
    func readableWidth(_ width: CGFloat = 720) -> some View {
        frame(maxWidth: width).frame(maxWidth: .infinity)
    }
}

extension View {
    /// On the iPhone Duo the tab bar sits at the side, outside the region the system gives a tab, yet
    /// the page inside still keeps a wide trailing inset of its own, so content stopped well short of
    /// the tab bar. When the region ends clear of the window's edge (a side tab bar), this drops that
    /// inset. Phones and iPads, whose tab bar is at the bottom or top, are untouched.
    func reclaimTrailingStrip() -> some View { modifier(ReclaimTrailingStrip()) }
}

private struct ReclaimTrailingStrip: ViewModifier {
    @State private var sideTabBar = false

    func body(content: Content) -> some View {
        content
            .ignoresSafeArea(.container, edges: sideTabBar ? .trailing : [])
            .background {
                GeometryReader { proxy in
                    Color.clear
                        .onAppear { update(proxy) }
                        .onChange(of: proxy.frame(in: .global).maxX) { _, _ in update(proxy) }
                }
            }
    }

    private func update(_ proxy: GeometryProxy) {
        let window = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }.first?.keyWindow?.bounds.width ?? 0
        let next = window - proxy.frame(in: .global).maxX > 40
        if next != sideTabBar { sideTabBar = next }
    }
}

extension View {
    /// Centres a scroll view's content in a readable column while the scroll view itself stays full
    /// width, so its scroll bar sits at the screen's edge instead of riding on the column's. Content
    /// margins do the centring. Only on a wide screen; a phone's own margins are left alone.
    /// Apply it to the ScrollView or List itself.
    func readableScroll(_ width: CGFloat = 760) -> some View { modifier(ReadableScroll(width: width)) }
}

private struct ReadableScroll: ViewModifier {
    let width: CGFloat
    @Environment(\.horizontalSizeClass) private var sizeClass

    func body(content: Content) -> some View {
        if sizeClass == .regular {
            GeometryReader { proxy in
                content.contentMargins(.horizontal, max(0, (proxy.size.width - width) / 2), for: .scrollContent)
            }
        } else {
            content
        }
    }
}
