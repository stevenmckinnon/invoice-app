import SwiftUI

/// Chat with the same assistant as the web app: it answers questions about your invoices and
/// builds drafts from a description of the job. A draft it saves opens in the normal invoice screen.
struct ChatView: View {
    @Environment(AuthStore.self) private var auth
    @Environment(InvoiceStore.self) private var invoices
    @Environment(ChatStore.self) private var chat

    @Environment(\.horizontalSizeClass) private var sizeClass

    @State private var input = ""
    @State private var openDraft: DraftRef?
    /// The chats list: a column beside the conversation on an iPad, a sheet on a phone
    @State private var showingHistory = false
    /// A message held back until the data notice has been answered
    @State private var pendingMessage: String?
    @State private var showingNotice = false
    @State private var showingPrivacy = false
    @ScaledMetric(relativeTo: .title) private var sendSize: CGFloat = 34
    @FocusState private var composerFocused: Bool

    private struct DraftRef: Identifiable { let id: String }

    private var wide: Bool { sizeClass == .regular }

    var body: some View {
        NavigationStack {
            HStack(spacing: 0) {
                if wide && showingHistory {
                    ChatHistoryList()
                        .frame(width: 300)
                    SurfaceDivider(axis: .vertical)
                }
                Group {
                    if chat.messages.isEmpty {
                        welcome
                    } else {
                        conversation
                    }
                }
            }
            .background(Color.canvas)
            .navigationTitle("Assistant")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Chats", systemImage: wide ? "sidebar.left" : "list.bullet") { showingHistory.toggle() }
                        .accessibilityHint(showingHistory ? "Hides your past chats" : "Shows your past chats")
                }
                ToolbarItem(placement: .topBarTrailing) {
                    // No confirmation: the chat you leave stays in your history
                    Button("New chat", systemImage: "square.and.pencil") { chat.newChat() }
                        .disabled(chat.messages.isEmpty || chat.sending)
                }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) { composer }
            .sheet(isPresented: Binding(get: { showingHistory && !wide }, set: { if !$0 { showingHistory = false } })) {
                NavigationStack {
                    ChatHistoryList { showingHistory = false }
                        .navigationTitle("Chats")
                        .navigationBarTitleDisplayMode(.inline)
                        .toolbar {
                            ToolbarItem(placement: .topBarTrailing) {
                                Button("Done") { showingHistory = false }
                            }
                        }
                }
                .presentationDetents([.medium, .large])
            }
            .sheet(isPresented: $showingNotice, onDismiss: { pendingMessage = nil }) {
                AssistantNoticeSheet(onContinue: acceptNotice, onNotNow: { showingNotice = false })
            }
            .sheet(item: $openDraft) { draft in
                NavigationStack {
                    InvoiceDetailView(id: draft.id)
                        .toolbar {
                            ToolbarItem(placement: .topBarLeading) {
                                Button("Done") { openDraft = nil }
                            }
                        }
                }
            }
        }
    }

    // MARK: Empty

    private var welcome: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                VStack(alignment: .leading, spacing: 6) {
                    Image(systemName: "sparkles")
                        .font(.title2)
                        .foregroundStyle(Color.brand)
                        .padding(.bottom, 6)
                        .accessibilityHidden(true)
                    Text("Ask Caley")
                        .caleyFont(.title)
                        .foregroundStyle(.ink)
                        .accessibilityAddTraits(.isHeader)
                    Text("Describe a job and it drafts the invoice, or ask about what you're owed.")
                        .caleyFont(.body)
                        .foregroundStyle(.ink2)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .padding(.top, 32)
                Surface {
                    suggestion("What's outstanding right now?")
                    SurfaceDivider(inset: 16)
                    suggestion("Which invoices are overdue?")
                    SurfaceDivider(inset: 16)
                    suggestion("Draft an invoice for the job I just finished", fill: "Draft an invoice for ")
                }
                // What leaves the device, said before anything is typed; the sheet still asks before
                // the first message is sent
                VStack(alignment: .leading, spacing: 4) {
                    Text(AssistantNotice.Copy.body)
                        .caleyFont(.caption)
                        .foregroundStyle(.ink2)
                        .fixedSize(horizontal: false, vertical: true)
                    Button(AssistantNotice.Copy.privacyLink) { showingPrivacy = true }
                        .buttonStyle(.caleyLink)
                }
                .padding(.horizontal, 4)
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 24)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .scrollDismissesKeyboard(.interactively)
        .readableScroll()
        .legalPage(isPresented: $showingPrivacy)
    }

    /// Questions run at once; a draft needs details, so it fills the field for you to finish
    private func suggestion(_ text: String, fill: String? = nil) -> some View {
        Button {
            if let fill {
                input = fill
                composerFocused = true
            } else {
                send(text)
            }
        } label: {
            HStack(spacing: 12) {
                Text(text)
                    .caleyFont(.body)
                    .foregroundStyle(.ink)
                    .multilineTextAlignment(.leading)
                Spacer(minLength: 8)
                Image(systemName: fill == nil ? "arrow.up.right" : "pencil")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.ink3)
                    .accessibilityHidden(true)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(SurfaceRowButtonStyle())
    }

    // MARK: Conversation

    private var conversation: some View {
        ScrollViewReader { proxy in
            ScrollView {
                // Not lazy: a lazy stack only estimates the height of rows it hasn't drawn, so scrolling to
                // the bottom while a reply grows lands short of it (or overshoots) on a wide screen
                VStack(alignment: .leading, spacing: 14) {
                    ForEach(chat.messages) { message in
                        MessageView(message: message) { openDraft = DraftRef(id: $0) }
                    }
                    if chat.sending, chat.messages.last?.hasVisibleParts == false {
                        ProgressView()
                            .padding(.leading, 4)
                            .accessibilityLabel("Thinking")
                    }
                    if let error = chat.error {
                        Text(error)
                            .caleyFont(.label)
                            .foregroundStyle(.destructive)
                            .fixedSize(horizontal: false, vertical: true)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 12)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Color.surfaceSub, in: RoundedRectangle(cornerRadius: Theme.Radius.panel, style: .continuous))
                            .overlay(RoundedRectangle(cornerRadius: Theme.Radius.panel, style: .continuous).strokeBorder(Color.hairline))
                    }
                    Color.clear.frame(height: 1).id("bottom")
                }
                .padding(16)
            }
            .defaultScrollAnchor(.bottom)
            .modifier(PinnedToBottom())
            .scrollDismissesKeyboard(.interactively)
            .readableScroll()
            .onChange(of: chat.messages) { scrollToBottom(proxy) }
            .onChange(of: chat.error) { scrollToBottom(proxy) }
        }
    }

    /// After the new text has been laid out, and without animation: animating to a target that keeps
    /// moving is what made the view appear to jump
    private func scrollToBottom(_ proxy: ScrollViewProxy) {
        Task { @MainActor in
            await Task.yield()
            proxy.scrollTo("bottom", anchor: .bottom)
        }
    }

    // MARK: Composer

    private var canSend: Bool { !input.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

    private var composer: some View {
        HStack(alignment: .bottom, spacing: 10) {
            TextField("Message", text: $input, axis: .vertical)
                .lineLimit(1...5)
                .focused($composerFocused)
                .submitLabel(.send)
                .onSubmit(submit)
                .caleyFont(.body)
                .foregroundStyle(.ink)
                .padding(.horizontal, 14)
                .padding(.vertical, 11)
                .frame(minHeight: 44)
                .background(Color.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.panel, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: Theme.Radius.panel, style: .continuous)
                    .strokeBorder(composerFocused ? Color.brandLine : Color.rule, lineWidth: 1))
            if chat.sending {
                Button(action: chat.stop) {
                    Image(systemName: "stop.circle.fill").font(.system(size: sendSize)).foregroundStyle(Color.brand)
                        .frame(minWidth: 44, minHeight: 44)
                }
                .accessibilityLabel("Stop")
            } else {
                Button(action: submit) {
                    Image(systemName: "arrow.up.circle.fill").font(.system(size: sendSize)).foregroundStyle(Color.brand)
                        .opacity(canSend ? 1 : 0.35)
                        .frame(minWidth: 44, minHeight: 44)
                }
                .disabled(!canSend)
                .accessibilityLabel("Send")
            }
        }
        .buttonStyle(PressableStyle())
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .readableWidth()
        .background(Color.canvas)
        .overlay(alignment: .top) { if !chat.messages.isEmpty { SurfaceDivider() } }
    }

    private func submit() {
        guard canSend, !chat.sending else { return }
        send(input)
    }

    /// Nothing leaves the device until the data notice has been accepted once; until then the
    /// message waits (and stays in the box) while the notice is up
    private func send(_ text: String) {
        guard AssistantNotice.accepted else {
            pendingMessage = text
            composerFocused = false
            showingNotice = true
            return
        }
        if input == text { input = "" }
        chat.send(text, auth: auth, invoices: invoices)
    }

    private func acceptNotice() {
        AssistantNotice.accept()
        let text = pendingMessage
        pendingMessage = nil
        showingNotice = false
        if let text { send(text) }
    }
}

/// Keeps the conversation pinned to its newest line as it grows (a streamed reply, the keyboard
/// appearing). iOS 18 does this itself; earlier versions rely on `scrollToBottom`.
private struct PinnedToBottom: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 18, *) {
            content.defaultScrollAnchor(.bottom, for: .sizeChanges)
        } else {
            content
        }
    }
}

private struct MessageView: View {
    let message: ChatMessage
    let openDraft: (String) -> Void

    var body: some View {
        switch message.role {
        case .user:
            Text(message.text)
                .caleyFont(.body)
                .foregroundStyle(.ink)
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
                .surfaceStyle(radius: Theme.Radius.panel)
                .frame(maxWidth: .infinity, alignment: .trailing)
                .padding(.leading, 48)
                .accessibilityLabel("You: \(message.text)")
        case .assistant:
            VStack(alignment: .leading, spacing: 10) {
                ForEach(message.parts) { part in
                    switch part {
                    case .text(_, let text) where !text.isEmpty:
                        MarkdownText(text: text)
                    case .tool(let call):
                        ToolCallView(call: call, openDraft: openDraft)
                    default:
                        EmptyView()
                    }
                }
            }
            .padding(.trailing, 24)
        }
    }
}

/// A tool call shows as a status line while it runs, then as a card for a saved draft.
/// A refused or failed call shows nothing: the model explains what went wrong in its own words.
private struct ToolCallView: View {
    let call: ToolCall
    let openDraft: (String) -> Void

    var body: some View {
        if call.isDraftTool {
            switch call.state {
            case .running:
                HStack(spacing: 8) {
                    ProgressView()
                    Text(call.name == ToolCall.createDraft ? "Drafting the invoice…" : "Updating the draft…")
                        .caleyFont(.label)
                        .foregroundStyle(.ink2)
                }
                .accessibilityElement(children: .combine)
            case .done:
                if let id = call.draftInvoiceId { draftCard(id) }
            case .failed:
                EmptyView()
            }
        }
    }

    private func draftCard(_ id: String) -> some View {
        let output = call.output
        let number = output?["invoiceNumber"]?.string
        let detail = [output?["days"]?.string, output?["total"]?.string]
            .compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")
        return Button { openDraft(id) } label: {
            HStack(spacing: 12) {
                Image(systemName: "doc.text")
                    .font(.body)
                    .foregroundStyle(Color.brand)
                    .frame(width: 36, height: 36)
                    .background(Color.brandTint, in: RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous))
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(call.name == ToolCall.createDraft ? "Draft \(number ?? "saved")" : "Draft updated")
                        .caleyFont(.label, weight: .semibold)
                        .foregroundStyle(.ink)
                    if !detail.isEmpty {
                        Text(detail).caleyFont(.caption, figures: true).foregroundStyle(.ink2)
                    }
                }
                Spacer(minLength: 8)
                Image(systemName: "chevron.right").font(.caption.weight(.semibold)).foregroundStyle(.ink3)
                    .accessibilityHidden(true)
            }
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .surfaceStyle()
            .contentShape(Rectangle())
        }
        .buttonStyle(PressableStyle())
        .accessibilityHint("Opens the draft")
    }
}
