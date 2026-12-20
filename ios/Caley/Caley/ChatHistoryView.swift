import SwiftUI

/// Past chats, newest first, with New chat at the top. On an iPad it sits beside the conversation,
/// as the web does; on a phone it opens as a sheet (`onPick` puts that away once you've chosen).
/// The list is read each time it appears, so a chat started on the web is here. Deleting asks
/// first: it can't be undone.
struct ChatHistoryList: View {
    @Environment(AuthStore.self) private var auth
    @Environment(ChatStore.self) private var chat

    var onPick: (() -> Void)?

    @State private var pendingDelete: ChatConversationSummary?

    var body: some View {
        List {
            Button {
                chat.newChat()
                onPick?()
            } label: {
                SurfaceRowLabel(title: "New chat", systemImage: "square.and.pencil", tint: .brand, accessory: nil)
            }
            .buttonStyle(RowPressStyle())
            // Nothing to start over from until something has been said, and not mid-reply
            .disabled(chat.messages.isEmpty || chat.sending)
            .opacity(chat.messages.isEmpty || chat.sending ? 0.5 : 1)
            .surfaceRow(.only)

            Text("Chats")
                .caleyFont(.heading)
                .foregroundStyle(.ink)
                .accessibilityAddTraits(.isHeader)
                .padding(.horizontal, 4)
                .clearListRow(top: 20, bottom: 8)

            if chat.conversations.isEmpty {
                Group {
                    if chat.loadingHistory {
                        ProgressView().frame(maxWidth: .infinity)
                    } else if let message = chat.historyError {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(message).caleyFont(.label).foregroundStyle(.ink2)
                            Button("Try again") { Task { await chat.refreshHistory(auth: auth) } }
                                .buttonStyle(.caleyLink)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    } else {
                        Text("Chats you have with the assistant are kept here, on every device.")
                            .caleyFont(.label)
                            .foregroundStyle(.ink2)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
                .padding(16)
                .surfaceRow(.only)
            }
            ForEach(Array(chat.conversations.enumerated()), id: \.element.id) { index, conversation in
                row(conversation)
                    .surfaceRow(.at(index, of: chat.conversations.count), dividerInset: 26,
                                selected: conversation.id == chat.conversationId)
            }

            // A failed refresh keeps showing the list it has, and says so below it
            if let message = chat.historyError, !chat.conversations.isEmpty {
                Text(message)
                    .caleyFont(.caption)
                    .foregroundStyle(.ink2)
                    .padding(.horizontal, 4)
                    .clearListRow(top: 8)
            }
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .environment(\.defaultMinListRowHeight, 0)
        .contentMargins(.vertical, 12, for: .scrollContent)
        .background(Color.canvas)
        .refreshable { await chat.refreshHistory(auth: auth) }
        .task { await chat.refreshHistory(auth: auth) }
        .confirmationDialog(
            "Delete this chat?", isPresented: Binding(get: { pendingDelete != nil }, set: { if !$0 { pendingDelete = nil } }),
            titleVisibility: .visible
        ) {
            Button("Delete", role: .destructive) {
                if let conversation = pendingDelete { Task { await chat.delete(conversation.id, auth: auth) } }
            }
        } message: {
            Text(pendingDelete?.title ?? "")
        }
    }

    private func row(_ conversation: ChatConversationSummary) -> some View {
        let current = conversation.id == chat.conversationId
        return Button {
            Task { if await chat.open(conversation.id, auth: auth) { onPick?() } }
        } label: {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                // The open chat: an accent mark beside it, as well as the quiet fill
                Circle().fill(current ? Color.brand : Color.clear).frame(width: 6, height: 6)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(conversation.title).caleyFont(.body).foregroundStyle(.ink).lineLimit(2)
                        .multilineTextAlignment(.leading)
                    Text(conversation.dateLabel()).caleyFont(.caption).foregroundStyle(.ink3)
                }
            }
            .padding(.leading, 10)
            .padding(.trailing, 16)
            .padding(.vertical, 12)
            .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(RowPressStyle())
        .disabled(chat.sending)
        .accessibilityAddTraits(current ? .isSelected : [])
        .swipeActions(edge: .trailing) {
            Button("Delete", role: .destructive) { pendingDelete = conversation }
                .tint(.destructive)
        }
    }
}
