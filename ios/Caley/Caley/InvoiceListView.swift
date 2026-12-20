import SwiftUI

struct InvoiceListView: View {
    @Environment(AuthStore.self) private var auth
    @Environment(InvoiceStore.self) private var store
    @State private var search = ""
    @Environment(AppNavigation.self) private var navigation
    @State private var startingInvoice = false
    @State private var showingDiary = false
    @State private var selection: String?
    @Environment(\.horizontalSizeClass) private var sizeClass

    /// Lives in the navigation state so a `caley://invoices?filter=overdue` link can set it
    private var filter: InvoiceStatus? {
        get { navigation.invoiceFilter }
        nonmutating set { navigation.invoiceFilter = newValue }
    }

    private var rows: [InvoiceListItem] {
        store.invoices
            .filter { filter == nil || $0.status == filter }
            .filter {
                search.isEmpty
                    || $0.invoiceNumber.localizedCaseInsensitiveContains(search)
                    || $0.showName.localizedCaseInsensitiveContains(search)
                    || ($0.clientName ?? "").localizedCaseInsensitiveContains(search)
            }
            .sorted { ($0.date ?? .distantPast) > ($1.date ?? .distantPast) }
    }

    private var wide: Bool { sizeClass == .regular }

    var body: some View {
        if wide {
            // A wide screen has room for the list and the invoice side by side
            NavigationSplitView {
                listColumn
            } detail: {
                detailColumn
            }
            // The columns and the strip under the tab bar share the app's canvas, not the system white
            .modifier(CanvasSplitBackground())
        } else {
            NavigationStack(path: Bindable(navigation).invoicesPath) {
                listColumn
                    .navigationDestination(for: String.self) { InvoiceDetailView(id: $0) }
            }
        }
    }

    /// A `caley://invoice/<id>` link: select it beside the list, or push it on a phone. Runs when the
    /// link arrives and when this tab first appears, since a cold launch from a widget gets here first.
    private func openPendingInvoice() {
        guard let id = navigation.pendingInvoiceID else { return }
        navigation.pendingInvoiceID = nil
        if wide { selection = id } else { navigation.invoicesPath = [id] }
    }

    @ViewBuilder
    private var detailColumn: some View {
        // An invoice that was deleted drops out of the store, which empties this on its own
        if let id = selection, store.invoices.contains(where: { $0.id == id }) {
            InvoiceDetailView(id: id).id(id)
        } else {
            EmptyState(title: "Select an invoice", message: "Pick one from the list to see its billing.", symbol: "doc.text")
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Color.canvas)
        }
    }

    private var listColumn: some View {
        Group {
            if !store.loaded && store.error == nil {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            } else if let error = store.error, !store.loaded {
                EmptyState(title: "Couldn't load invoices", message: error, symbol: "wifi.exclamationmark")
            } else if store.invoices.isEmpty {
                ContentUnavailableView {
                    Label("No invoices yet", systemImage: "doc.text").caleyFont(.heading)
                } description: {
                    Text("An invoice is built from the days you worked for a client.").caleyFont(.label).foregroundStyle(.ink2)
                } actions: {
                    Button("New invoice", systemImage: "plus") { startingInvoice = true }
                        .buttonStyle(CaleyButtonStyle(.primary, size: .large))
                }
            } else if rows.isEmpty {
                EmptyState(title: "No matches", message: "Try a different search or status.", symbol: "doc.text")
            } else {
                // Only the wide layout tracks a selection: on a phone a selection binding would
                // take the tap before the row's link could push the invoice
                Group {
                    if wide {
                        List(rows, selection: $selection) { invoice in row(invoice) }
                    } else {
                        List(rows) { invoice in row(invoice) }
                    }
                }
                .listStyle(.plain)
                .scrollContentBackground(.hidden)
                .contentMargins(.vertical, 8, for: .scrollContent)
            }
        }
        .safeAreaInset(edge: .top, spacing: 0) {
            if let message = store.visibleRefreshError {
                RefreshNotice(message: message) { store.refreshError = nil }
                    .padding(.horizontal, 16)
                    .padding(.vertical, 8)
            }
        }
        .background(Color.canvas)
        .task(id: navigation.pendingInvoiceID) { openPendingInvoice() }
        .navigationTitle("Invoices")
        .searchable(text: $search, prompt: "Invoice, job or client")
        // The same check as the dashboard's New invoice: no client that can price days, no editor
        .newInvoiceFlow(starting: $startingInvoice)
        // Pencils live beside the invoices they become, not in a tab of their own
        .sheet(isPresented: $showingDiary) { DiaryView() }
        .task(id: navigation.pendingDiary) {
            guard navigation.pendingDiary else { return }
            navigation.pendingDiary = false
            showingDiary = true
        }
        .toolbar {
            ToolbarItem(placement: .topBarLeading) {
                Button { startingInvoice = true } label: { Image(systemName: "plus") }
                    .accessibilityLabel("New invoice")
            }
            ToolbarItem(placement: .topBarTrailing) {
                Button { showingDiary = true } label: { Image(systemName: "calendar") }
                    .accessibilityLabel("Diary")
            }
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    Picker("Status", selection: Bindable(navigation).invoiceFilter) {
                        Text("All").tag(InvoiceStatus?.none)
                        ForEach(InvoiceStatus.allCases) { Text($0.label).tag(InvoiceStatus?.some($0)) }
                    }
                } label: {
                    Image(systemName: filter == nil
                          ? "line.3.horizontal.decrease.circle"
                          : "line.3.horizontal.decrease.circle.fill")
                }
                .accessibilityLabel("Filter by status")
                .accessibilityValue(filter?.label ?? "All")
            }
        }
        .refreshable { await store.load(auth: auth) }
        .task { if !store.loaded { await store.load(auth: auth) } }

    }

    private func row(_ invoice: InvoiceListItem) -> some View {
        // The link sits behind the row, invisible, so the row opens the invoice without the
        // system's disclosure chevron
        InvoiceRow(invoice: invoice)
            .background { NavigationLink(value: invoice.id) { EmptyView() }.opacity(0) }
            .accessibilityAddTraits(.isButton)
            // The rows together draw one surface on the canvas, divided by hairlines; the open
            // invoice stays marked, as it would in Mail
            .listRowBackground(RowSurface(first: invoice.id == rows.first?.id, last: invoice.id == rows.last?.id,
                                          selected: wide && selection == invoice.id))
            .listRowSeparator(.hidden)
            .listRowInsets(EdgeInsets(top: 0, leading: 32, bottom: 0, trailing: 32))
            .swipeActions(edge: .trailing) { swipe(for: invoice) }
    }

    @ViewBuilder
    private func swipe(for invoice: InvoiceListItem) -> some View {
        // Only what the status menu would offer: nothing on a void invoice, or one whose status this
        // build doesn't know
        if invoice.status != .paid && invoice.status.choices.contains(.paid) {
            Button("Paid", systemImage: "checkmark.circle") {
                Task { _ = await store.setStatus(.paid, for: invoice.id, auth: auth) }
            }
            .tint(.success)
        }
        if invoice.status == .draft {
            Button("Sent", systemImage: "paperplane") {
                Task { _ = await store.setStatus(.sent, for: invoice.id, auth: auth) }
            }
            .tint(.brand)
        }
    }
}

/// An invoice in the list: job and amount, client and status, then its days as marks, its number
/// and date. A void one is struck through and faded. The web's phone row.
struct InvoiceRow: View {
    let invoice: InvoiceListItem
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let isVoid = invoice.status == .void
        let stacked = typeSize.isAccessibilitySize
        VStack(alignment: .leading, spacing: 4) {
            line(stacked) {
                Text(invoice.showName)
                    .caleyFont(.body, weight: .medium)
                    .foregroundStyle(isVoid ? Color.ink3 : Color.ink)
                    .strikethrough(isVoid, color: .ink3)
                    .lineLimit(stacked ? 3 : 1)
            } trailing: {
                MoneyText(invoice.totalAmount.value, currency: invoice.currencyCode, style: .body, struck: isVoid)
            }
            line(stacked) {
                Text(invoice.clientName ?? "No client")
                    .caleyFont(.label)
                    .foregroundStyle(.ink2)
                    .lineLimit(stacked ? 2 : 1)
            } trailing: {
                StatusMark(invoice.status, style: .caption)
            }
            // At accessibility sizes the number and date get a line each, so neither is cut off
            let meta = stacked
                ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2))
                : AnyLayout(HStackLayout(spacing: 8))
            meta {
                DayMarksView(days: invoice.days ?? [], size: .small, faded: isVoid)
                Text(invoice.invoiceNumber)
                    .font(.system(.caption, design: .monospaced))
                    .foregroundStyle(.ink3)
                    .lineLimit(1)
                    .layoutPriority(1)
                // The date is what you scan for, so it sits beside the number where nothing can cut it off
                if let date = invoice.date {
                    Text(DateOnly.format(date)).caleyFont(.caption).foregroundStyle(.ink3).lineLimit(1)
                        .layoutPriority(1)
                }
            }
        }
        .padding(.vertical, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    /// Two things on one line while they fit; stacked at the largest text sizes
    @ViewBuilder
    private func line<Leading: View, Trailing: View>(_ stacked: Bool, @ViewBuilder _ leading: () -> Leading,
                                                     @ViewBuilder trailing: () -> Trailing) -> some View {
        if stacked {
            VStack(alignment: .leading, spacing: 2) { leading(); trailing() }
        } else {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                leading()
                Spacer(minLength: 8)
                trailing()
            }
        }
    }
}

/// One row's share of the list's surface: the first rounds the top, the last the bottom, and every
/// row after the first draws the hairline above it, inset as the rows' content is. The edge runs
/// down the sides so the rows read as one container.
private struct RowSurface: View {
    let first: Bool
    let last: Bool
    let selected: Bool

    var body: some View {
        let r = Theme.Radius.surface
        let shape = UnevenRoundedRectangle(topLeadingRadius: first ? r : 0, bottomLeadingRadius: last ? r : 0,
                                           bottomTrailingRadius: last ? r : 0, topTrailingRadius: first ? r : 0,
                                           style: .continuous)
        ZStack {
            shape.fill(Color.surface)
            if selected { shape.fill(Color.brandTint) }
            // The open ends are pushed past the row and clipped, so neighbouring rows don't draw
            // their edges across each other
            shape.stroke(Color.edge, lineWidth: Theme.hairline * 2)
                .padding(.top, first ? 0 : -4)
                .padding(.bottom, last ? 0 : -4)
                .clipShape(Rectangle())
                .mask(shape.padding(.top, first ? 0 : -4).padding(.bottom, last ? 0 : -4))
        }
        .overlay(alignment: .top) {
            if !first { Rectangle().fill(Color.hairline).frame(height: Theme.hairline).padding(.horizontal, 16) }
        }
        .padding(.horizontal, 16)
    }
}

private struct CanvasSplitBackground: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 18, *) {
            content
                .containerBackground(Color.canvas, for: .navigationSplitView)
                .background(Color.canvas.ignoresSafeArea())
        } else {
            content.background(Color.canvas.ignoresSafeArea())
        }
    }
}
