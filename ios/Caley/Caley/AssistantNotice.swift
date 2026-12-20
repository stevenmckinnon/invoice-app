import SwiftUI

/// The Assistant answers by sending your details to Anthropic's Claude, so before the first message
/// from this device it says so and asks. The answer is kept on the device and forgotten on sign-out.
enum AssistantNotice {
    private static let key = "assistantNoticeAccepted"

    static var accepted: Bool { UserDefaults.standard.bool(forKey: key) }

    static func accept() { UserDefaults.standard.set(true, forKey: key) }

    static func forget() { UserDefaults.standard.removeObject(forKey: key) }

    /// Every word the notice shows, together so it can be reviewed in one place.
    /// What is sent matches what `/api/chat` puts in front of the model.
    enum Copy {
        static let title = "Before you use the Assistant"
        static let body = "To answer you, the Assistant sends what you type, your name and email, your clients and their rates, your invoices and their totals, and the jobs in your Diary to Claude, an AI service run by Anthropic."
        static let scope = "Nothing is sent until you send a message."
        static let privacyLink = "Privacy policy"
        static let accept = "Continue"
        static let decline = "Not now"
    }
}

/// The one-time sheet. Continue records the answer and sends what you wrote; Not now (or swiping it
/// away) sends nothing and leaves what you wrote in the box.
struct AssistantNoticeSheet: View {
    let onContinue: () -> Void
    let onNotNow: () -> Void
    @State private var showingPrivacy = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    Text(AssistantNotice.Copy.title)
                        .caleyFont(.title)
                        .foregroundStyle(.ink)
                        .accessibilityAddTraits(.isHeader)
                    Text(AssistantNotice.Copy.body)
                        .caleyFont(.body)
                        .foregroundStyle(.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    Text(AssistantNotice.Copy.scope)
                        .caleyFont(.body)
                        .foregroundStyle(.ink2)
                    Button(AssistantNotice.Copy.privacyLink) { showingPrivacy = true }
                        .buttonStyle(.caleyLink)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(20)
            }
            .background(Color.canvas)
            .safeAreaInset(edge: .bottom, spacing: 0) {
                VStack(spacing: 4) {
                    Button(AssistantNotice.Copy.accept, action: onContinue)
                        .buttonStyle(CaleyButtonStyle(.primary, size: .large, fullWidth: true))
                    Button(AssistantNotice.Copy.decline, action: onNotNow)
                        .buttonStyle(CaleyButtonStyle(.quiet, fullWidth: true))
                }
                .padding(.horizontal, 16).padding(.vertical, 10)
                .background(Color.canvas)
                .overlay(alignment: .top) { SurfaceDivider() }
            }
        }
        .legalPage(isPresented: $showingPrivacy)
        .presentationDetents([.medium, .large])
    }
}
