import SwiftUI
import QuickLook

struct InvoiceDetailView: View {
    let id: String

    @Environment(AuthStore.self) private var auth
    @Environment(InvoiceStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var invoice: InvoiceDetail?
    @State private var error: String?
    @State private var pdfBusy = false
    @State private var shareURL: URL?
    @State private var previewURL: URL?
    @State private var editing = false
    @State private var duplicating = false
    @State private var confirmingDelete = false
    @State private var correcting = false
    @State private var confirmingVoid = false
    @State private var confirmingDraft = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var pdfError: String?
    /// Shown for a few seconds after sharing a draft marked it sent, so it can be taken back
    @State private var showUndo = false
    @State private var undoTimer: Task<Void, Never>?

    var body: some View {
        Group {
            if let invoice {
                content(invoice)
            } else if let error {
                EmptyState(title: "Couldn't load invoice", message: error, symbol: "wifi.exclamationmark")
            } else {
                ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .background(Color.canvas)
        .navigationTitle(invoice?.invoiceNumber ?? "Invoice")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
        // Back online: replace the saved copy on screen with the live invoice
        .onChange(of: Connectivity.shared.showingSavedCopy) { _, showing in
            if !showing {
                pdfError = nil
                Task { await load() }
            }
        }
        .sheet(item: $shareURL) { url in
            ShareSheet(url: url) { completed in
                guard let inv = invoice, let next = InvoiceStatus.afterSharing(inv.status, completed: completed) else { return }
                Task {
                    await change(to: next, inv)
                    // Only say so if the change held (a failed save rolls back and shows its own error)
                    guard invoice?.status == next else { return }
                    announceSent()
                }
            }
            .presentationDetents([.medium, .large])
        }
        .quickLookPreview($previewURL)
        .sheet(isPresented: $duplicating) {
            if let invoice {
                InvoiceEditorView(editing: nil, copying: invoice) {
                    Task { await store.load(auth: auth) }
                }
            }
        }
        .sheet(isPresented: $correcting) {
            if let invoice {
                InvoiceEditorView(editing: nil, correcting: invoice) {
                    Task {
                        await load()
                        await store.load(auth: auth)
                    }
                }
            }
        }
        .sheet(isPresented: $editing) {
            if let invoice {
                InvoiceEditorView(editing: invoice) {
                    Task {
                        await load()
                        await store.load(auth: auth)
                    }
                }
            }
        }
    }

    private func load() async {
        do {
            invoice = try await auth.api.invoice(id: id)
            error = nil
        } catch APIError.unauthorized {
            auth.sessionExpired()
        } catch {
            self.error = error.localizedDescription
        }
    }

    private func content(_ inv: InvoiceDetail) -> some View {
        ScrollView {
            VStack(spacing: 16) {
                Surface {
                    SurfaceSection { header(inv) }
                    if inv.status == .void || inv.corrects != nil {
                        SurfaceDivider()
                        SurfaceSection(tone: .sub) { correctionNotice(inv) }
                    }
                }
                // Which dates it covers, for a day-based invoice; issued ones have no editor to look in
                if inv.terms != nil, !inv.days.isEmpty { job(inv) }
                billing(inv)
                Surface {
                    SurfaceSection { parties(inv) }
                    SurfaceDivider()
                    SurfaceSection { payment(inv) }
                    if let notes = inv.notes, !notes.isEmpty {
                        SurfaceDivider()
                        SurfaceSection {
                            SectionHeading("Notes")
                            Text(notes).caleyFont(.label).foregroundStyle(.ink)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .textSelection(.enabled)
                                .padding(.top, 8)
                        }
                    }
                }
            }
            .padding(16)
            .padding(.bottom, 8)
            .readableWidth()
        }
        .refreshable { await load() }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if showUndo { undoNotice(inv) }
        }
        .animation(reduceMotion ? nil : .easeOut(duration: 0.2), value: showUndo)
        .toolbar {
            if inv.isEditable {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Edit") { editing = true }
                }
            }
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    // A void invoice isn't owed, so it has no PDF to send by mistake
                    if inv.status != .void {
                        Button("Preview PDF", systemImage: "eye") { Task { previewURL = await fetchPDF(inv) } }
                        // A draft that is shared has gone out, so the label says what will happen
                        Button(inv.status == .draft ? "Share and mark as sent" : "Share PDF",
                               systemImage: "square.and.arrow.up") { Task { shareURL = await fetchPDF(inv) } }
                        Divider()
                    }
                    Button("Duplicate", systemImage: "plus.square.on.square") { duplicating = true }
                    if inv.canCorrect {
                        Button("Issue corrected invoice", systemImage: "doc.badge.gearshape") { correcting = true }
                    }
                    // A draft can be deleted; once it has gone out it can only be voided
                    if inv.status == .draft {
                        Button("Delete", systemImage: "trash", role: .destructive) { confirmingDelete = true }
                    } else if inv.status != .void && !inv.status.isUnknown {
                        Button("Void invoice", systemImage: "xmark.circle", role: .destructive) { confirmingVoid = true }
                    }
                } label: {
                    if pdfBusy { ProgressView() } else { Image(systemName: "ellipsis.circle") }
                }
                .accessibilityLabel("More")
                .disabled(pdfBusy)
                .confirmationDialog(
                    "Delete \(inv.invoiceNumber)?", isPresented: $confirmingDelete, titleVisibility: .visible
                ) {
                    Button("Delete invoice", role: .destructive) {
                        Task {
                            if await store.delete(id: inv.id, auth: auth) { dismiss() } else { pdfError = store.error }
                        }
                    }
                } message: {
                    Text("This can't be undone.")
                }
                .confirmationDialog(
                    "Void \(inv.invoiceNumber)?", isPresented: $confirmingVoid, titleVisibility: .visible
                ) {
                    Button("Void invoice", role: .destructive) { Task { await change(to: .void, inv) } }
                } message: {
                    Text("It stays on record but stops counting towards your totals and exports, and its PDF is no longer available. This can't be undone. To send a replacement, use Issue corrected invoice instead.")
                }
            }
        }
    }

    private func announceSent() {
        showUndo = true
        UIAccessibility.post(notification: .announcement, argument: "Marked as sent. Undo is available.")
        undoTimer?.cancel()
        undoTimer = Task {
            try? await Task.sleep(for: .seconds(7))
            if !Task.isCancelled { showUndo = false }
        }
    }

    private func undoNotice(_ inv: InvoiceDetail) -> some View {
        HStack(spacing: 14) {
            Label("Marked as sent", systemImage: "paperplane")
                .caleyFont(.label, weight: .medium)
                .foregroundStyle(.ink)
            Button("Undo") {
                undoTimer?.cancel()
                showUndo = false
                Task { await change(to: .draft, inv) }
            }
            .buttonStyle(.caleyLink)
        }
        .padding(.leading, 16)
        .padding(.trailing, 12)
        .padding(.vertical, 2)
        .surfaceStyle(radius: Theme.Radius.panel)
        .padding(.bottom, 8)
        .transition(reduceMotion ? .opacity : .move(edge: .bottom).combined(with: .opacity))
    }

    private func fetchPDF(_ inv: InvoiceDetail) async -> URL? {
        pdfBusy = true
        pdfError = nil
        defer { pdfBusy = false }
        do {
            return try await auth.api.pdf(id: inv.id, invoiceNumber: inv.invoiceNumber)
        } catch APIError.unauthorized {
            auth.sessionExpired()
        } catch {
            pdfError = error.localizedDescription
        }
        return nil
    }

    // MARK: Sections

    private func header(_ inv: InvoiceDetail) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(inv.invoiceNumber)
                .font(.system(.caption, design: .monospaced))
                .foregroundStyle(.ink3)
            Text(inv.showName)
                .caleyFont(.title)
                .foregroundStyle(.ink)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.top, 4)
                .accessibilityAddTraits(.isHeader)
            Text([inv.clientName, inv.date.map { DateOnly.format($0, .dateTime.day().month(.wide).year()) }]
                .compactMap { $0 }.joined(separator: " · "))
                .caleyFont(.label)
                .foregroundStyle(.ink2)
                .padding(.top, 2)
            MoneyText(inv.totalAmount.value, currency: inv.currencyCode, size: .hero, struck: inv.status == .void)
                .padding(.top, 14)
            statusMenu(inv).padding(.top, 12)
            if let pdfError {
                Text(pdfError).caleyFont(.caption).foregroundStyle(.destructive).padding(.top, 8)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func statusMenu(_ inv: InvoiceDetail) -> some View {
        Menu {
            // A picker, so iOS draws the tick and keeps every row aligned around it
            Picker("Status", selection: Binding(
                get: { inv.status },
                set: { status in
                    // Back to draft unlocks the billing, so it takes a deliberate yes
                    if status == .draft { confirmingDraft = true } else { Task { await change(to: status, inv) } }
                }
            )) {
                ForEach(inv.status.choices) { status in
                    Label(status.label, systemImage: status.symbol).tag(status)
                }
            }
        } label: {
            let changeable = !inv.status.choices.filter({ $0 != inv.status }).isEmpty
            HStack(spacing: 8) {
                StatusMark(inv.status)
                // A void invoice stays void, so nothing here says it could change; nor can a status
                // this build doesn't know
                if changeable {
                    Image(systemName: "chevron.up.chevron.down").font(.caption2.weight(.semibold)).foregroundStyle(.ink3)
                }
            }
            .padding(.horizontal, changeable ? 12 : 0)
            .frame(minHeight: 44)
            .background {
                if changeable {
                    RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous).fill(Color.surface)
                        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous).strokeBorder(Color.rule))
                }
            }
            .contentShape(Rectangle())
        }
        .disabled(inv.status.choices.filter { $0 != inv.status }.isEmpty)
        .accessibilityLabel(inv.status.choices.filter { $0 != inv.status }.isEmpty
                            ? "Status: \(inv.status.label)" : "Status: \(inv.status.label). Change status")
        .confirmationDialog(
            "Move \(inv.invoiceNumber) back to draft?", isPresented: $confirmingDraft, titleVisibility: .visible
        ) {
            Button("Move to draft", role: .destructive) { Task { await change(to: .draft, inv) } }
        } message: {
            Text("Only do this if it never reached the client. If they have it, issue a corrected invoice instead, so your records match what they were sent.")
        }
    }

    private func change(to status: InvoiceStatus, _ inv: InvoiceDetail) async {
        guard status != inv.status else { return }
        pdfError = nil
        let previous = invoice?.status
        invoice?.status = status
        if await store.setStatus(status, for: inv.id, auth: auth) == false {
            invoice?.status = previous ?? inv.status
            // Offline, say so: the change would otherwise just flip back with no explanation
            pdfError = store.error
        }
    }

    private func correctionNotice(_ inv: InvoiceDetail) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            if inv.status == .void {
                Text("This invoice is void").caleyFont(.label, weight: .semibold).foregroundStyle(.ink)
                Text("It stays on record and doesn't count towards your totals.")
                    .caleyFont(.caption).foregroundStyle(.ink2)
                if let replacement = inv.replacement {
                    NavigationLink("Replaced by \(replacement.invoiceNumber)") {
                        InvoiceDetailView(id: replacement.id)
                    }
                    .buttonStyle(.caleyLink)
                }
            }
            if let original = inv.corrects {
                NavigationLink("Replaces \(original.invoiceNumber)") {
                    InvoiceDetailView(id: original.id)
                }
                .buttonStyle(.caleyLink)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// The job as its dates, and the legend that is its summary. Every amount is read from the
    /// stored lines; the total is the stored total.
    private func job(_ inv: InvoiceDetail) -> some View {
        let strip = StripDay.strip(inv.days)
        let off = strip.filter { $0.kind == .off }.count
        let billed = strip.count - off
        var overtime: [String: (at15: Decimal, at2: Decimal)] = [:]
        for entry in inv.overtimeEntries {
            let date = String(entry.date.prefix(10))
            var split = overtime[date] ?? (0, 0)
            if entry.rateType == "1.5x" { split.at15 += entry.hours.value } else { split.at2 += entry.hours.value }
            overtime[date] = split
        }
        let subtitle = [range(strip), "\(billed) billed \(billed == 1 ? "day" : "days")", off > 0 ? "\(off) off" : nil]
            .compactMap { $0 }.joined(separator: " · ")
        return Surface {
            SurfaceSection {
                SectionHeading("The job")
                Text(subtitle).caleyFont(.caption).foregroundStyle(.ink2).padding(.top, 2)
                JobStrip(days: strip, overtime: overtime, spoken: DayRun.runs(inv.days).map(\.spoken))
                    .padding(.top, 14)
                if let terms = inv.terms {
                    Text(terms.ruleLine(inv.currencyCode))
                        .caleyFont(.caption).foregroundStyle(.ink3)
                        .fixedSize(horizontal: false, vertical: true)
                        .padding(.top, 12)
                }
            }
            SurfaceDivider()
            JobLegend(summary: JobSummary.make(items: inv.items, overtime: inv.overtimeEntries,
                                               expenses: inv.customExpenseEntries, days: inv.days),
                      total: inv.totalAmount.value, currency: inv.currencyCode)
        }
    }

    /// "8–12 Jun 2026", "29 Jun – 3 Jul 2026"
    private func range(_ strip: [StripDay]) -> String? {
        guard let first = strip.first.flatMap({ DateOnly.parse($0.date) }),
              let last = strip.last.flatMap({ DateOnly.parse($0.date) }) else { return nil }
        return DayRun(first: first, last: last, count: strip.count, type: "work", direction: nil, alsoTravel: nil,
                      overtime: []).dates
    }

    private func billing(_ inv: InvoiceDetail) -> some View {
        Surface {
            SurfaceSection(padding: EdgeInsets(top: 16, leading: 16, bottom: 4, trailing: 16)) {
                SectionHeading("Billing")
            }
            BillingBreakdown(
                groups: BillingLines.groups(
                    items: inv.items, overtime: inv.overtimeEntries,
                    expenses: inv.customExpenseEntries, currency: inv.currencyCode),
                total: inv.totalAmount.value, currency: inv.currencyCode)
        }
    }

    private func parties(_ inv: InvoiceDetail) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            SectionHeading("Billed to")
            VStack(alignment: .leading, spacing: 2) {
                if let name = inv.clientName { Text(name).caleyFont(.label, weight: .medium).foregroundStyle(.ink) }
                if let attn = inv.attentionTo, !attn.isEmpty { Text("Attn: \(attn)") }
                ForEach([inv.clientAddress1, inv.clientAddress2, inv.clientCity, inv.clientPostalCode, inv.clientCountry]
                    .compactMap { $0 }.filter { !$0.isEmpty }, id: \.self) { Text($0) }
            }
            .caleyFont(.label)
            .foregroundStyle(.ink2)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private func payment(_ inv: InvoiceDetail) -> some View {
        let rows: [(String, String)] = [("Account name", inv.fullName)]
            // Whichever pair the invoice carries: a UK one has no IBAN
            + [inv.sortCode.map { ("Sort code", $0) }, inv.accountNumber.map { ("Account number", $0) }]
                .compactMap { $0 }.filter { !$0.1.isEmpty }
            + [("IBAN", inv.iban), ("SWIFT / BIC", inv.swiftBic)].filter { !$0.1.isEmpty }
        return VStack(alignment: .leading, spacing: 0) {
            SectionHeading("Payment details").padding(.bottom, 4)
            ForEach(Array(rows.enumerated()), id: \.offset) { index, item in
                if index > 0 { SurfaceDivider() }
                row(item.0, item.1)
            }
        }
    }

    private func row(_ label: String, _ value: String) -> some View {
        // Side by side normally; at large sizes the value goes under its label, left-aligned
        let stacked = typeSize >= .xxLarge
        let layout = stacked
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2))
            : AnyLayout(HStackLayout(alignment: .firstTextBaseline, spacing: 12))
        return layout {
            Text(label).caleyFont(.label).foregroundStyle(.ink2)
            if !stacked { Spacer(minLength: 8) }
            Text(value)
                .font(.system(.subheadline, design: .monospaced))
                .foregroundStyle(.ink)
                .textSelection(.enabled)
                .multilineTextAlignment(stacked ? .leading : .trailing)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(.vertical, 10)
        .accessibilityElement(children: .combine)
    }

}

extension URL: @retroactive Identifiable {
    public var id: String { absoluteString }
}
