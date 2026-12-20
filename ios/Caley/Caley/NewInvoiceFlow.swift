import SwiftUI

/// Why a new invoice can't start yet. A client's day rate prices every invoice, so with no client
/// that has one the editor couldn't save anything.
enum NewInvoiceBlocker: Equatable {
    /// No clients at all
    case noClients
    /// Clients, but none with a day rate
    case noDayRate

    /// Nil when the editor can open. Unknown clients (they haven't loaded) don't block it: the
    /// editor says what it needs itself.
    static func check(clients: [Client], loaded: Bool) -> NewInvoiceBlocker? {
        guard loaded else { return nil }
        if clients.isEmpty { return .noClients }
        return clients.contains(where: \.canBill) ? nil : .noDayRate
    }

    var title: String {
        switch self {
        case .noClients: "Add your first client"
        case .noDayRate: "Add a client first"
        }
    }

    var message: String {
        switch self {
        case .noClients: "A client's day rate prices every invoice you make for them."
        case .noDayRate: "A client's day rate prices every invoice, and none of your clients has one yet."
        }
    }
}

/// Starting a new invoice, the same way from every screen that offers it: set `starting` to true.
/// With no client that can price days, it says so and offers the way forward instead of opening an
/// editor that couldn't save.
private struct NewInvoiceFlow: ViewModifier {
    @Binding var starting: Bool

    @Environment(AuthStore.self) private var auth
    @Environment(InvoiceStore.self) private var store
    @Environment(ClientStore.self) private var clientStore
    @Environment(AppNavigation.self) private var navigation
    @State private var creating = false
    @State private var blocker: NewInvoiceBlocker?
    @State private var addingClient = false

    func body(content: Content) -> some View {
        content
            .onChange(of: starting) { _, start in
                guard start else { return }
                starting = false
                Task { await begin() }
            }
            .sheet(isPresented: $creating) {
                InvoiceEditorView(editing: nil) { Task { await store.load(auth: auth) } }
            }
            .sheet(isPresented: $addingClient) {
                ClientEditorView(editing: nil, currency: clientStore.currency) {
                    Task { await clientStore.load(auth: auth) }
                }
            }
            .alert(
                blocker?.title ?? "",
                isPresented: Binding(get: { blocker != nil }, set: { if !$0 { blocker = nil } }),
                presenting: blocker
            ) { blocker in
                switch blocker {
                case .noClients:
                    Button("Add a client") { addingClient = true }
                case .noDayRate:
                    Button("Go to Clients") {
                        navigation.accountPath = [.clients]
                        navigation.tab = .account
                    }
                }
                Button("Not now", role: .cancel) {}
            } message: { blocker in
                Text(blocker.message)
            }
    }

    private func begin() async {
        // The Invoices tab may be the first to ask, before anything has loaded the clients
        if !clientStore.loaded { await clientStore.load(auth: auth) }
        if let reason = NewInvoiceBlocker.check(clients: clientStore.clients, loaded: clientStore.loaded) {
            blocker = reason
        } else {
            creating = true
        }
    }
}

extension View {
    /// Opens the new invoice editor when `starting` becomes true, or says what's needed first
    func newInvoiceFlow(starting: Binding<Bool>) -> some View {
        modifier(NewInvoiceFlow(starting: starting))
    }
}

/// A refresh that failed while the screen was already showing: the figures stay, and this says
/// they may be out of date. The offline case has its own banner, so it isn't repeated here.
struct RefreshNotice: View {
    let message: String
    let dismiss: () -> Void

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            Image(systemName: "exclamationmark.triangle.fill")
                .foregroundStyle(.warning)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text("Couldn't refresh").caleyFont(.label, weight: .semibold).foregroundStyle(.ink)
                Text(message).caleyFont(.caption).foregroundStyle(.ink2)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Button(action: dismiss) {
                Image(systemName: "xmark")
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(.ink3)
                    .frame(minWidth: 44, minHeight: 44)
                    .contentShape(Rectangle())
            }
            .buttonStyle(RowPressStyle())
            .accessibilityLabel("Dismiss")
        }
        .padding(.leading, 14)
        .padding(.vertical, 4)
        .surfaceStyle(radius: Theme.Radius.panel)
        .accessibilityElement(children: .contain)
    }
}

extension InvoiceStore {
    /// The refresh failure to show, if any: not while the offline banner is already saying so
    var visibleRefreshError: String? {
        guard loaded, !Connectivity.shared.showingSavedCopy else { return nil }
        return refreshError
    }
}
