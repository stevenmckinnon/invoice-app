import SwiftUI

struct ClientsView: View {
    @Environment(AuthStore.self) private var auth
    @Environment(ClientStore.self) private var store
    @State private var editing: Client?
    @State private var creating = false
    @State private var pendingDelete: Client?
    /// Why the last delete failed. Kept here rather than read from `store.error`, which a failed
    /// refresh sets too, so this alert only ever speaks for a delete.
    @State private var deleteError: String?
    /// The Diary, read for the delete confirmation: a client's pencils are deleted with it. Nil until
    /// read, or when it couldn't be, and then the warning says so without a count.
    @State private var holds: [Hold]?

    var body: some View {
        Group {
            if !store.loaded && store.error == nil {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            } else if let error = store.error, !store.loaded {
                EmptyState(title: "Couldn't load clients", message: error, symbol: "wifi.exclamationmark")
            } else if store.clients.isEmpty {
                EmptyState(
                    title: "No clients yet",
                    message: "A client's rates price every invoice you make for them. Add one to get started.",
                    symbol: "person.2")
            } else {
                List {
                    ForEach(Array(store.clients.enumerated()), id: \.element.id) { index, client in
                        Button { editing = client } label: { ClientRow(client: client, currency: store.currency) }
                            .buttonStyle(RowPressStyle())
                            .surfaceRow(.at(index, of: store.clients.count))
                            .swipeActions(edge: .trailing) {
                                // The app's tint would otherwise turn the destructive action blue
                                Button("Delete", systemImage: "trash", role: .destructive) { pendingDelete = client }
                                    .tint(.destructive)
                            }
                    }
                }
                .listStyle(.plain)
                .scrollContentBackground(.hidden)
                .contentMargins(.vertical, 12, for: .scrollContent)
                .readableScroll()
            }
        }
        .background(Color.canvas)
        .navigationTitle("Clients")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { creating = true } label: { Image(systemName: "plus") }
                    .accessibilityLabel("New client")
            }
        }
        .refreshable { await store.load(auth: auth) }
        .task {
            if !store.loaded { await store.load(auth: auth) }
            // Ready before a delete is asked for, so the warning opens with its count
            if holds == nil { holds = try? await auth.api.holds() }
        }
        // Read again each time a delete is asked for, so the count is current
        .task(id: pendingDelete?.id) {
            guard pendingDelete != nil else { return }
            if let fresh = try? await auth.api.holds() { holds = fresh }
        }
        .sheet(isPresented: $creating) {
            ClientEditorView(editing: nil, currency: store.currency) { Task { await store.load(auth: auth) } }
        }
        .sheet(item: $editing) { client in
            ClientEditorView(editing: client, currency: store.currency) { Task { await store.load(auth: auth) } }
        }
        .confirmationDialog(
            pendingDelete.map { "Delete \($0.name)?" } ?? "",
            isPresented: Binding(get: { pendingDelete != nil }, set: { if !$0 { pendingDelete = nil } }),
            titleVisibility: .visible
        ) {
            Button("Delete client", role: .destructive) {
                if let client = pendingDelete { Task { await delete(client) } }
                pendingDelete = nil
            }
        } message: {
            if let client = pendingDelete {
                Text(Self.deleteWarning(pencils: holds.map { all in all.filter { $0.client.id == client.id }.count }))
            }
        }
        .alert("Couldn't delete", isPresented: Binding(
            get: { deleteError != nil }, set: { if !$0 { deleteError = nil } }
        )) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(deleteError ?? "")
        }
    }

    /// What deleting a client takes with it. Pencils cascade with the client (`onDelete: Cascade`);
    /// invoices keep their own copy. Mirrors the web's `clientDeleteWarning`.
    static func deleteWarning(pencils: Int?) -> String {
        let kept = "Invoices you've already made keep their own copy of the client's details and prices."
        guard let pencils else { return "Any pencils for this client will be deleted too. \(kept)" }
        if pencils == 0 { return kept }
        return "Its \(pencils) pencil\(pencils == 1 ? "" : "s") will be deleted too. \(kept)"
    }

    /// `ClientStore.delete` reports a failure through `error`, so it's cleared first and whatever is
    /// there afterwards came from this delete
    private func delete(_ client: Client) async {
        store.error = nil
        await store.delete(client, auth: auth)
        // Its pencils are gone too; the next count reads the Diary again
        holds = nil
        if store.loaded, let error = store.error {
            deleteError = error
            store.error = nil
        }
    }
}

private struct ClientRow: View {
    let client: Client
    let currency: String
    @Environment(\.dynamicTypeSize) private var typeSize

    /// What else prices this client's days, beside the day rate
    private var extras: Text? {
        var parts: [Text] = []
        if let work = client.perDiemWork?.value, work > 0 {
            parts.append(Text("\(Text(work.money(currency)).font(figures)) per diem"))
        }
        if client.overtimeTierHours != nil, client.overtimeAfterRate != nil { parts.append(Text("tiered overtime")) }
        guard let first = parts.first else { return nil }
        return parts.dropFirst().reduce(first) { Text("\($0) · \($1)") }
    }

    private var figures: Font { CaleyFont.font(.caption, figures: true, dynamicTypeSize: typeSize) }

    var body: some View {
        let layout = typeSize.isAccessibilitySize
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6))
            : AnyLayout(HStackLayout(alignment: .center, spacing: 12))
        layout {
            VStack(alignment: .leading, spacing: 3) {
                Text(client.name).caleyFont(.body, weight: .medium).foregroundStyle(.ink)
                if !client.canBill || client.dayRate == nil {
                    Text("No day rate: can't bill days yet")
                        .caleyFont(.caption, weight: .medium)
                        .foregroundStyle(.warning)
                } else if let extras {
                    extras.caleyFont(.caption).foregroundStyle(.ink2)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if client.canBill, let day = client.dayRate {
                VStack(alignment: typeSize.isAccessibilitySize ? .leading : .trailing, spacing: 1) {
                    MoneyText(day.value, currency: currency)
                    Text("a day").caleyFont(.caption).foregroundStyle(.ink3)
                }
                .accessibilityElement(children: .combine)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .frame(minHeight: 60)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}
