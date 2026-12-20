import SwiftUI

/// The reference screen for the design: the web's phone dashboard in native form. Every figure is in
/// one currency at a time (there's no rate to add pounds to dollars with), the UK tax year, outstanding
/// is sent plus overdue, and drafts and void never count as invoiced (`DashboardSummary`).
///
/// One surface holds the stat band, the drafts row and the year schedule; a second holds the recent
/// invoices and what's unpaid. A new account sees the setup steps instead.
struct DashboardView: View {
    @Environment(AuthStore.self) private var auth
    @Environment(InvoiceStore.self) private var store
    @Environment(ClientStore.self) private var clientStore
    @Environment(AppNavigation.self) private var navigation
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.horizontalSizeClass) private var sizeClass
    @State private var startingInvoice = false
    /// What a first invoice still needs from your details; nil until read (only with no invoices yet)
    @State private var profileGaps: [ProfileGap]?
    @State private var editingProfile = false
    @State private var addingClient = false
    @State private var selectedFy: Int?
    @State private var selectedCurrency: String?

    private var summary: DashboardSummary {
        DashboardSummary(invoices: store.invoices, fy: selectedFy, currency: selectedCurrency)
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                if !store.loaded && store.error == nil {
                    ProgressView().frame(maxWidth: .infinity).padding(.top, 80)
                } else if let error = store.error, !store.loaded {
                    EmptyState(title: "Couldn't load", message: error, symbol: "wifi.exclamationmark")
                } else {
                    content
                }
            }
            .readableScroll()
            .background(Color.canvas)
            // The greeting is drawn in the content. The title still names the screen for the back
            // button of anything pushed from here, and shows inline on an iPad.
            .navigationTitle("Dashboard")
            .toolbarTitleDisplayMode(.inline)
            .toolbar(sizeClass == .regular ? .automatic : .hidden, for: .navigationBar)
            .navigationDestination(for: String.self) { InvoiceDetailView(id: $0) }
            .refreshable {
                await store.load(auth: auth)
                if store.invoices.isEmpty {
                    await clientStore.load(auth: auth)
                    await loadProfile()
                }
            }
            // A `caley://new` link from the widget: it may arrive before this screen exists
            .task(id: navigation.pendingNewInvoice) {
                guard navigation.pendingNewInvoice else { return }
                navigation.pendingNewInvoice = false
                startInvoice()
            }
            .task {
                if !store.loaded { await store.load(auth: auth) }
                if !clientStore.loaded { await clientStore.load(auth: auth) }
                if store.invoices.isEmpty { await loadProfile() }
            }
            .newInvoiceFlow(starting: $startingInvoice)
            .sheet(isPresented: $editingProfile, onDismiss: { Task { await loadProfile() } }) {
                NavigationStack {
                    ProfileEditorView()
                        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { editingProfile = false } } }
                }
            }
            .sheet(isPresented: $addingClient) {
                ClientEditorView(editing: nil, currency: clientStore.currency) {
                    Task { await clientStore.load(auth: auth) }
                }
            }
        }
    }

    /// With no client that can price days the editor couldn't save anything, so `newInvoiceFlow`
    /// says what to do instead.
    private func startInvoice() {
        startingInvoice = true
    }

    /// Only the setup steps need it, so it's read only while there are no invoices
    private func loadProfile() async {
        do {
            profileGaps = try await auth.api.profile().gaps
        } catch APIError.unauthorized {
            auth.sessionExpired()
        } catch {
            // The step stays unticked; the editor checks the details again before saving
        }
    }

    // MARK: Header

    private var firstName: String? {
        guard case .signedIn(let user) = auth.state else { return nil }
        let first = user.name.split(separator: " ").first.map(String.init)
        return first?.isEmpty == false ? first : nil
    }

    /// "Afternoon, Steve", as the web's `getGreeting`
    private var greeting: String {
        let hour = Calendar.current.component(.hour, from: .now)
        let part = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"
        guard let firstName else { return "Good \(part)" }
        return "\(part.prefix(1).uppercased())\(part.dropFirst()), \(firstName)"
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(greeting)
                .caleyFont(.title)
                .foregroundStyle(.ink)
                .accessibilityAddTraits(.isHeader)
            Text(Date.now.formatted(.dateTime.weekday(.wide).day().month(.wide).year().locale(Locale(identifier: "en_GB"))))
                .caleyFont(.label)
                .foregroundStyle(.ink2)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, 8)
    }

    /// Tax year and currency as two native menus, and New invoice. Stacks once text is too large
    /// for one line.
    private var pickers: some View {
        let summary = summary
        let year = Menu {
            Picker("Tax year", selection: Binding(get: { summary.fy }, set: { selectedFy = $0 })) {
                ForEach(summary.years, id: \.self) { Text(DateOnly.fyLabel($0)).tag($0) }
            }
        } label: {
            // At the largest text sizes the prefix would squeeze the year to "2026…"; VoiceOver still says it
            pickerLabel(prefix: typeSize.isAccessibilitySize ? nil : "Tax year", value: DateOnly.fyLabel(summary.fy))
        }
        .accessibilityLabel("Tax year \(DateOnly.fyLabel(summary.fy))")
        .accessibilityHint("Changes the year shown")

        let currency = Menu {
            Picker("Currency", selection: Binding(get: { summary.currency }, set: { selectedCurrency = $0 })) {
                ForEach(summary.currencies, id: \.self) { Text($0).tag($0) }
            }
        } label: {
            pickerLabel(prefix: nil, value: summary.currency)
        }
        .accessibilityLabel("Currency \(summary.currency)")

        let new = Button(action: startInvoice) {
            Image(systemName: "plus").font(.body.weight(.semibold)).frame(minWidth: 20)
        }
        .buttonStyle(.caleyPrimary)
        .accessibilityLabel("New invoice")

        return Group {
            if typeSize.isAccessibilitySize {
                VStack(alignment: .leading, spacing: 8) {
                    year
                    if summary.currencies.count > 1 { currency }
                    Button("New invoice", systemImage: "plus", action: startInvoice)
                        .buttonStyle(CaleyButtonStyle(.primary, fullWidth: true))
                }
            } else {
                HStack(spacing: 8) {
                    year
                    if summary.currencies.count > 1 { currency.frame(maxWidth: 110) }
                    if sizeClass == .regular {
                        Button("New invoice", systemImage: "plus", action: startInvoice).buttonStyle(.caleyPrimary)
                    } else {
                        new
                    }
                }
            }
        }
    }

    private func pickerLabel(prefix: String?, value: String) -> some View {
        HStack(spacing: 6) {
            if let prefix { Text(prefix).foregroundStyle(.ink3) }
            Text(value).foregroundStyle(.ink).monospacedDigit()
            Spacer(minLength: 4)
            Image(systemName: "chevron.down").font(.caption.weight(.semibold)).foregroundStyle(.ink3)
        }
        .caleyFont(.body)
        .lineLimit(1)
        .padding(.horizontal, 12)
        .frame(maxWidth: .infinity, minHeight: 44)
        .background(Color.surface, in: RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous).strokeBorder(Color.rule))
        .contentShape(Rectangle())
    }

    // MARK: Content

    @ViewBuilder
    private var content: some View {
        let summary = summary
        VStack(spacing: 16) {
            header
            if !store.invoices.isEmpty { pickers }
            if let message = store.visibleRefreshError {
                RefreshNotice(message: message) { store.refreshError = nil }
            }
            if store.invoices.isEmpty {
                setup
            } else {
                Surface {
                    StatBand(summary: summary)
                    SurfaceDivider()
                    SurfaceSection {
                        ScheduleSection(summary: summary)
                    }
                }
                Surface {
                    SurfaceSection { recent }
                    SurfaceDivider()
                    SurfaceSection { UnpaidSection(summary: summary) }
                }
            }
        }
        // On a wide screen the column is already inset by `readableScroll`
        .padding(.top, 8)
        .padding(.bottom, 24)
        .padding(.horizontal, sizeClass == .regular ? 0 : 16)
    }

    /// The five latest invoices, each in its own currency; void ones stay, struck through
    private var recent: some View {
        let latest = Array(store.invoices
            .sorted { ($0.date ?? .distantPast) > ($1.date ?? .distantPast) }
            .prefix(5))
        return VStack(alignment: .leading, spacing: 0) {
            SectionHeading("Recent invoices") {
                Button("All invoices") { navigation.tab = .invoices }.buttonStyle(.caleyLink)
            }
            ForEach(latest) { invoice in
                if invoice.id != latest.first?.id { SurfaceDivider() }
                NavigationLink(value: invoice.id) {
                    DashboardInvoiceRow(invoice: invoice).contentShape(Rectangle())
                }
                .buttonStyle(RowPressStyle())
            }
        }
    }

    // MARK: Setup

    /// With no invoices yet: the three things a first invoice needs, each ticked from what's really
    /// there and each opening the screen that does it. Gone once there's an invoice.
    private var setup: some View {
        let detailsDone = profileGaps?.isEmpty == true
        let hasClient = !clientStore.clients.isEmpty
        return Surface {
            SurfaceSection(padding: EdgeInsets(top: 16, leading: 16, bottom: 4, trailing: 16)) {
                SectionHeading("Get set up")
                Text("Three steps to your first invoice.").caleyFont(.label).foregroundStyle(.ink2).padding(.top, 2)
            }
            SurfaceSection(padding: EdgeInsets(top: 4, leading: 16, bottom: 8, trailing: 16)) {
                setupStep("Your details", done: detailsDone,
                          detail: detailsDone ? nil : profileGaps.map { "Still needed: \(ProfileGap.describe($0))" }
                            ?? "Your name, address and bank details go on every invoice.") {
                    editingProfile = true
                }
                SurfaceDivider(inset: 36)
                setupStep("Add a client", done: hasClient,
                          detail: hasClient ? nil : "Their day rate prices every invoice you make for them.") {
                    if hasClient {
                        navigation.accountPath = [.clients]
                        navigation.tab = .account
                    } else {
                        addingClient = true
                    }
                }
                SurfaceDivider(inset: 36)
                setupStep("First invoice", done: false, detail: "Paint the days you worked.", action: startInvoice)
            }
        }
    }

    private func setupStep(_ title: String, done: Bool, detail: String?, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: done ? "checkmark.circle.fill" : "circle")
                    .font(.title3)
                    .foregroundStyle(done ? Color.success : Color.ink3)
                    .frame(width: 24)
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).caleyFont(.body, weight: .medium).foregroundStyle(.ink)
                    if let detail {
                        Text(detail).caleyFont(.caption).foregroundStyle(.ink2)
                            .multilineTextAlignment(.leading)
                    }
                }
                Spacer(minLength: 8)
                Image(systemName: "chevron.right")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.ink3)
                    .accessibilityHidden(true)
            }
            .frame(minHeight: 44)
            .padding(.vertical, 8)
            .contentShape(Rectangle())
        }
        .buttonStyle(RowPressStyle())
        .accessibilityValue(done ? "Done" : "To do")
    }
}

// MARK: - Stat band

/// Invoiced this year as the hero, then paid, outstanding and the average invoice, divided by
/// hairlines, with drafts on a quiet row of their own (never added into anything above). Money is
/// in ink; colour is spent only on the paid share bar and the word "overdue". The web's `StatBand`.
private struct StatBand: View {
    let summary: DashboardSummary
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let currency = summary.currency
        let drafts = DashboardSummary.total(summary.list(.draft))
        VStack(alignment: .leading, spacing: 0) {
            SurfaceSection {
                label("Invoiced \(summary.yearWords)")
                MoneyText(summary.invoiced, currency: currency, size: .hero)
                    .minimumScaleFactor(0.5)
                    .padding(.top, 4)
                let count = summary.issuedInYear.count
                Text("From \(Text("\(count) invoice\(count == 1 ? "" : "s")").foregroundStyle(.ink).fontWeight(.medium)) in tax year \(DateOnly.fyLabel(summary.fy))")
                    .caleyFont(.caption)
                    .foregroundStyle(.ink2)
                    .padding(.top, 6)
                let thisMonth = summary.invoicedThisMonth
                if summary.isCurrentFy && thisMonth > 0 {
                    Text("\(Text(thisMonth.money(currency)).foregroundStyle(.ink).fontWeight(.medium)) invoiced in \(summary.monthName)")
                        .caleyFont(.caption)
                        .foregroundStyle(.ink2)
                        .monospacedDigit()
                        .padding(.top, 2)
                }
            }
            .accessibilityElement(children: .combine)
            SurfaceDivider()
            figures
            if drafts > 0 {
                SurfaceDivider()
                SurfaceSection(tone: .sub, padding: EdgeInsets(top: 10, leading: 16, bottom: 10, trailing: 16)) {
                    let layout = typeSize.isAccessibilitySize
                        ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4)) : AnyLayout(HStackLayout(spacing: 10))
                    layout {
                        HStack(spacing: 10) {
                            Circle().strokeBorder(Color.ink3, lineWidth: 1.5).frame(width: 7, height: 7).accessibilityHidden(true)
                            Text("In drafts, not counted above").caleyFont(.caption).foregroundStyle(.ink2)
                        }
                        if !typeSize.isAccessibilitySize { Spacer(minLength: 8) }
                        MoneyText(drafts, currency: currency, muted: true)
                    }
                }
                .accessibilityElement(children: .combine)
            }
        }
    }

    /// Three compact columns while they fit; two and a row at larger text; one column at the largest
    @ViewBuilder private var figures: some View {
        if typeSize.isAccessibilitySize {
            VStack(alignment: .leading, spacing: 0) {
                paid.padding(16)
                SurfaceDivider()
                outstanding.padding(16)
                SurfaceDivider()
                average.padding(16)
            }
        } else if typeSize >= .xLarge {
            VStack(spacing: 0) {
                HStack(alignment: .top, spacing: 0) {
                    paid.padding(12).frame(maxWidth: .infinity, alignment: .leading)
                    SurfaceDivider(axis: .vertical)
                    outstanding.padding(12).frame(maxWidth: .infinity, alignment: .leading)
                }
                .fixedSize(horizontal: false, vertical: true)
                SurfaceDivider()
                average.padding(12).padding(.horizontal, 4)
            }
        } else {
            HStack(alignment: .top, spacing: 0) {
                paid.padding(12).frame(maxWidth: .infinity, alignment: .leading)
                SurfaceDivider(axis: .vertical)
                outstanding.padding(12).frame(maxWidth: .infinity, alignment: .leading)
                SurfaceDivider(axis: .vertical)
                average.padding(12).frame(maxWidth: .infinity, alignment: .leading)
            }
            .fixedSize(horizontal: false, vertical: true)
        }
    }

    private func label(_ text: String) -> some View {
        Text(text).caleyFont(.caption, weight: .medium).foregroundStyle(.ink2)
    }

    private func note(_ text: Text) -> some View {
        text.caleyFont(.caption).foregroundStyle(.ink2).fixedSize(horizontal: false, vertical: true)
    }

    private var paid: some View {
        let currency = summary.currency
        let paidCount = summary.list(.paid).count
        let paidThisMonth = summary.paidThisMonth
        return VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 7) {
                Circle().fill(Color.success).frame(width: 7, height: 7).accessibilityHidden(true)
                label("Paid")
                Spacer(minLength: 4)
                if summary.invoiced > 0 {
                    Text("\(summary.paidShare)%").caleyFont(.caption).foregroundStyle(.ink3).monospacedDigit()
                }
            }
            MoneyText(summary.paid, currency: currency, size: .compact)
                .minimumScaleFactor(0.6)
                .padding(.top, 6)
            if summary.invoiced > 0 {
                ShareBar(share: Double(summary.paidShare) / 100).padding(.top, 8).accessibilityHidden(true)
            }
            note(Text("\(paidCount) invoice\(paidCount == 1 ? "" : "s")")).padding(.top, 6)
            if summary.isCurrentFy && paidThisMonth.count > 0 {
                note(Text("\(Image(systemName: "arrow.up")) \(Text(paidThisMonth.amount.money(currency)).foregroundStyle(.ink).fontWeight(.medium)) paid in \(summary.monthName)"))
                    .monospacedDigit()
                    .accessibilityLabel("\(paidThisMonth.amount.money(currency)) paid in \(summary.monthName)")
            }
        }
        .accessibilityElement(children: .combine)
    }

    private var outstanding: some View {
        let overdue = summary.overdueCount
        return VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 7) {
                Circle().fill(Color.brand).frame(width: 7, height: 7).accessibilityHidden(true)
                label("Outstanding")
            }
            MoneyText(summary.outstanding, currency: summary.currency, size: .compact)
                .minimumScaleFactor(0.6)
                .padding(.top, 6)
            note(Text("\(summary.outstandingInvoices.count) unpaid")).padding(.top, 6)
            if overdue > 0 {
                Text("\(overdue) overdue").caleyFont(.caption, weight: .medium).foregroundStyle(.destructive)
            }
        }
        .accessibilityElement(children: .combine)
    }

    private var average: some View {
        let currency = summary.currency
        let change = summary.averageChange.flatMap { change -> Decimal? in
            // Rounded to the pound: pennies either way aren't a change
            var rounded = change, value = change
            NSDecimalRound(&rounded, &value, 0, .plain)
            return rounded == 0 ? nil : change
        }
        let whole = Decimal.FormatStyle.Currency(code: currency).locale(Locale(identifier: "en_GB")).precision(.fractionLength(0))
        return VStack(alignment: .leading, spacing: 0) {
            label("Average invoice")
            MoneyText(summary.averageInvoice, currency: currency, size: .compact)
                .minimumScaleFactor(0.6)
                .padding(.top, 6)
            Group {
                if let change {
                    let magnitude = change < 0 ? -change : change
                    note(Text("\(Image(systemName: change > 0 ? "arrow.up" : "arrow.down")) \(Text(magnitude.formatted(whole)).foregroundStyle(.ink).fontWeight(.medium)) \(change > 0 ? "more" : "less") than \(summary.changeAgainst)"))
                } else if summary.averageChange != nil {
                    note(Text("Same as \(summary.changeAgainst)"))
                } else {
                    note(Text("Per invoice"))
                }
            }
            .padding(.top, 6)
        }
        .accessibilityElement(children: .combine)
    }
}

/// The paid share: green on a hairline track
private struct ShareBar: View {
    let share: Double

    var body: some View {
        GeometryReader { proxy in
            ZStack(alignment: .leading) {
                Capsule().fill(Color.hairline)
                Capsule().fill(Color.success).frame(width: max(share > 0 ? 3 : 0, proxy.size.width * min(1, share)))
            }
        }
        .frame(height: 3)
    }
}

// MARK: - Year schedule

/// "Days billed and revenue": the tax year as month rows, April to March. Each month shows its
/// jobs as day marks with their invoice numbers and the month's revenue; months still to come are
/// quieter, the current month is marked, and tapping a month opens its jobs, each a link to the
/// invoice. The marks are decoration; the opened list says the same in words. The web's phone
/// `YearSchedule`, laid out by `YearSchedule` (the web's `year-schedule.ts`).
private struct ScheduleSection: View {
    let summary: DashboardSummary
    @State private var open: Int?

    var body: some View {
        let fy = summary.fy
        let lanes = YearSchedule.lanes(summary.inCurrency, fy: fy)
        let columns = YearSchedule.columns(fy)
        let states = YearSchedule.columnStates(fy: fy, today: summary.today)
        let mark = YearSchedule.todayMark(summary.today, fy: fy)
        let byColumn = YearSchedule.byColumn(lanes, fy: fy)
        let bars = summary.monthBars
        let peak = bars.compactMap(\.value).max() ?? 0
        let jobs = lanes.flatMap(\.jobs)
        VStack(alignment: .leading, spacing: 12) {
            SectionHeading("Days billed and revenue")
            if lanes.isEmpty {
                VStack(alignment: .leading, spacing: 4) {
                    Text("No jobs in \(DateOnly.fyLabel(fy))").caleyFont(.label, weight: .medium).foregroundStyle(.ink)
                    Text("Each job appears here at its dates once you invoice it.").caleyFont(.caption).foregroundStyle(.ink2)
                }
                .padding(.vertical, 8)
            } else {
                ScheduleLegend(drafts: jobs.contains { $0.draft }, undated: jobs.contains { !$0.dated })
                VStack(spacing: 0) {
                    ForEach(columns, id: \.index) { column in
                        if column.index > 0 { SurfaceDivider() }
                        MonthRow(column: column, state: states[column.index], items: byColumn[column.index], fy: fy,
                                 todayAt: mark.flatMap { $0.column == column.index ? $0.at * 12 - Double($0.column) : nil },
                                 revenue: bars[column.index].value, peak: peak, currency: summary.currency,
                                 open: Binding(get: { open == column.index }, set: { open = $0 ? column.index : nil }))
                    }
                }
                .accessibilityElement(children: .contain)
                .accessibilityLabel("Tax year \(DateOnly.fyLabel(fy)) by month")
                if let change = summary.toDateChange {
                    SurfaceDivider()
                    Text("\(Text(String(format: "%@%.1f%%", change >= 0 ? "+" : "−", abs(change))).foregroundStyle(.ink).fontWeight(.semibold)) vs \(summary.changeAgainst)")
                        .caleyFont(.label)
                        .foregroundStyle(.ink2)
                        .monospacedDigit()
                }
            }
        }
    }
}

private struct ScheduleLegend: View {
    let drafts: Bool
    let undated: Bool

    var body: some View {
        // Wraps by itself at large text: a flowing layout of short items
        FlowLayout(spacing: 14, lineSpacing: 6) {
            item("Work") { DayMarkPainter.draw(StripDay(date: "", kind: .work, direction: nil, alsoTravel: nil, overtimeHours: 0), in: $0, context: &$1) }
            item("Travel") { DayMarkPainter.draw(StripDay(date: "", kind: .travel, direction: nil, alsoTravel: nil, overtimeHours: 0), in: $0, context: &$1) }
            item("Dark") { DayMarkPainter.draw(StripDay(date: "", kind: .dark, direction: nil, alsoTravel: nil, overtimeHours: 0), in: $0, context: &$1) }
            item("Overtime") { rect, context in
                context.fill(Path(ellipseIn: CGRect(x: rect.midX - 1.5, y: rect.midY - 1.5, width: 3, height: 3)), with: .color(.ink))
            }
            if drafts {
                item("Draft") { DayMarkPainter.draw(StripDay(date: "", kind: .work, direction: nil, alsoTravel: nil, overtimeHours: 0), in: $0, draft: true, context: &$1) }
            }
            if undated {
                item("No dated days") { DayMarkPainter.undated(in: $0, context: &$1) }
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Key: work, travel, dark, overtime\(drafts ? ", draft" : "")\(undated ? ", no dated days" : "")")
    }

    private func item(_ title: String, draw: @escaping (CGRect, inout GraphicsContext) -> Void) -> some View {
        HStack(spacing: 6) {
            Canvas { context, size in draw(CGRect(x: 0, y: 0, width: size.width, height: size.height), &context) }
                .frame(width: 9, height: 12)
            Text(title).caleyFont(.caption).foregroundStyle(.ink2)
        }
    }
}

/// One month: its name, a track with the month's jobs drawn at their dates and tagged with their
/// numbers, and the month's revenue. With jobs, it's a button that opens their list.
private struct MonthRow: View {
    let column: YearSchedule.Column
    let state: YearSchedule.ColumnState
    let items: [(job: YearSchedule.Job, run: YearSchedule.Run)]
    let fy: Int
    let todayAt: Double?
    let revenue: Decimal?
    let peak: Decimal
    let currency: String
    @Binding var open: Bool
    @Environment(\.dynamicTypeSize) private var typeSize
    @ScaledMetric(relativeTo: .subheadline) private var monthWidth: CGFloat = 38
    @ScaledMetric(relativeTo: .subheadline) private var revenueWidth: CGFloat = 92

    private var jobs: [YearSchedule.Job] {
        var seen = Set<String>()
        return items.map(\.job).filter { seen.insert($0.id).inserted }
    }

    private var monthName: String {
        DateOnly.format(DateOnly.calendar.date(from: DateComponents(year: column.year, month: column.month + 1, day: 1))!,
                        .dateTime.month(.wide))
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if items.isEmpty {
                // The chevron's room kept clear, so every month's amount lines up
                HStack(spacing: 8) {
                    row
                    Image(systemName: "chevron.down").font(.caption2.weight(.semibold)).hidden()
                }
                .frame(minHeight: state == .future ? 36 : 44)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(spoken)
            } else {
                Button { withAnimation(.easeOut(duration: 0.2)) { open.toggle() } } label: {
                    HStack(spacing: 8) {
                        row
                        Image(systemName: "chevron.down")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(.ink3)
                            .rotationEffect(.degrees(open ? 180 : 0))
                            .accessibilityHidden(true)
                    }
                    .frame(minHeight: 48)
                    .contentShape(Rectangle())
                }
                .buttonStyle(RowPressStyle())
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(spoken)
                .accessibilityValue(open ? "Open" : "Closed")
                .accessibilityHint(open ? "Hides its jobs" : "Shows its jobs")
                if open {
                    VStack(spacing: 0) {
                        ForEach(jobs) { job in
                            NavigationLink(value: job.id) { ScheduleJobRow(job: job).contentShape(Rectangle()) }
                                .buttonStyle(RowPressStyle())
                        }
                    }
                    .padding(.bottom, 8)
                    .transition(.opacity)
                }
            }
        }
    }

    private var spoken: String {
        var parts = [monthName]
        if !items.isEmpty { parts.append("\(jobs.count) \(jobs.count == 1 ? "job" : "jobs")") }
        if state == .future {
            parts.append("still to come")
        } else {
            parts.append("\((revenue ?? 0).money(currency)) invoiced")
        }
        if state == .current { parts.append("today is in this month") }
        return parts.joined(separator: ", ")
    }

    @ViewBuilder private var row: some View {
        if typeSize.isAccessibilitySize {
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    month
                    Spacer(minLength: 8)
                    amount
                }
                track
            }
            .padding(.vertical, 8)
        } else {
            HStack(spacing: 10) {
                month.frame(width: monthWidth, alignment: .leading)
                track
                amount.frame(width: revenueWidth, alignment: .trailing)
            }
            .padding(.vertical, 6)
        }
    }

    private var month: some View {
        Text(column.label)
            .caleyFont(.label, weight: state == .current ? .semibold : .medium)
            .foregroundStyle(state == .current ? Color.ink : state == .future ? Color.ink3 : Color.ink2)
            .lineLimit(1)
    }

    @ViewBuilder private var track: some View {
        if state == .future && items.isEmpty {
            HatchedTrack().frame(height: 20).frame(maxWidth: .infinity)
        } else {
            MonthTrack(items: items, fy: fy, todayAt: todayAt).frame(height: 32).frame(maxWidth: .infinity)
        }
    }

    @ViewBuilder private var amount: some View {
        if state == .future {
            Text("To come").caleyFont(.caption).foregroundStyle(.ink3)
        } else if let revenue, revenue > 0 {
            VStack(alignment: .trailing, spacing: 4) {
                MoneyText(revenue, currency: currency).minimumScaleFactor(0.7)
                RevenueBar(fraction: peak > 0 ? NSDecimalNumber(decimal: revenue / peak).doubleValue : 0)
            }
        } else {
            Text(Decimal(0).formatted(.currency(code: currency).locale(Locale(identifier: "en_GB")).precision(.fractionLength(0))))
                .caleyFont(.label)
                .foregroundStyle(.ink3)
        }
    }
}

/// The month's revenue as a short bar with an ink end, against the year's best month
private struct RevenueBar: View {
    let fraction: Double

    var body: some View {
        HStack(spacing: 0) {
            Rectangle().fill(Color.revenueBar)
            Rectangle().fill(Color.ink).frame(width: 2)
        }
        .clipShape(RoundedRectangle(cornerRadius: 2, style: .continuous))
        .frame(width: max(6, fraction * 72), height: 5)
        .accessibilityHidden(true)
    }
}

/// A month still to come with nothing in it
private struct HatchedTrack: View {
    var body: some View {
        Canvas { context, size in
            let shape = Path(roundedRect: CGRect(origin: .zero, size: size), cornerRadius: 3, style: .continuous)
            context.clip(to: shape)
            var stripes = Path()
            var x: CGFloat = -size.height
            while x < size.width + size.height {
                stripes.move(to: CGPoint(x: x, y: size.height))
                stripes.addLine(to: CGPoint(x: x + size.height, y: 0))
                x += 7
            }
            context.stroke(stripes, with: .color(.hatch), lineWidth: 1)
        }
        .accessibilityHidden(true)
    }
}

/// The month's jobs drawn at their dates, never overlapping, tagged with their short numbers
/// beneath, and today's line in the current month
private struct MonthTrack: View {
    let items: [(job: YearSchedule.Job, run: YearSchedule.Run)]
    let fy: Int
    let todayAt: Double?

    private static let markTop: CGFloat = 6
    private static let markHeight: CGFloat = 14
    private static let tagFont = Font.system(size: 9.5, design: .monospaced)

    var body: some View {
        let items = items
        let fy = fy
        let todayAt = todayAt
        Canvas { context, size in
            let width = Double(size.width)
            // The faint well the marks sit in
            context.fill(Path(roundedRect: CGRect(x: 0, y: Self.markTop, width: size.width, height: Self.markHeight),
                              cornerRadius: 3, style: .continuous),
                         with: .color(.ink.opacity(0.04)))
            let parts = items.map { item in
                (job: item.job, key: "\(item.job.id):\(item.run.first)", part: YearSchedule.runInColumn(item.run, fy: fy))
            }
            let placed = Dictionary(uniqueKeysWithValues: YearSchedule.placeRuns(
                parts.map { YearSchedule.RunBox(key: $0.key, start: $0.part.start, end: $0.part.end, slots: max(1, $0.part.days.count)) },
                width: width, options: .phone).map { ($0.key, $0) })
            let tags = YearSchedule.placeLabels(parts.compactMap { part in
                placed[part.key].map { YearSchedule.LabelBox(key: part.key, center: $0.x + $0.w / 2,
                                                             width: Double(part.job.tag.count) * 5.8 + 2) }
            }, trackWidth: width, rows: 1)

            for part in parts {
                guard let box = placed[part.key] else { continue }
                let rect = CGRect(x: box.x, y: Self.markTop, width: box.w, height: Self.markHeight)
                let days = part.part.days
                if days.isEmpty {
                    DayMarkPainter.undated(in: rect, context: &context)
                } else {
                    let gap: CGFloat = 1
                    let dayWidth = (rect.width - gap * CGFloat(days.count - 1)) / CGFloat(days.count)
                    for (i, day) in days.enumerated() where day.kind != .off {
                        let dayRect = CGRect(x: rect.minX + CGFloat(i) * (dayWidth + gap), y: rect.minY,
                                             width: dayWidth, height: rect.height)
                        DayMarkPainter.draw(day, in: dayRect, draft: part.job.draft, context: &context)
                        if day.overtimeHours > 0 { DayMarkPainter.overtimeDot(above: dayRect, context: &context) }
                    }
                }
                if let tag = tags[part.key] ?? nil {
                    context.draw(Text(part.job.tag).font(Self.tagFont).foregroundStyle(Color.ink3),
                                 at: CGPoint(x: tag.x, y: Self.markTop + Self.markHeight + 2), anchor: .topLeading)
                }
            }
            if let todayAt {
                let x = CGFloat(todayAt) * size.width
                var line = Path()
                line.move(to: CGPoint(x: x, y: 1))
                line.addLine(to: CGPoint(x: x, y: Self.markTop + Self.markHeight + 5))
                context.stroke(line, with: .color(.ink), lineWidth: 1.5)
            }
        }
        .accessibilityHidden(true)
    }
}

/// One job in an opened month: its number, name, dates and client, and its status
private struct ScheduleJobRow: View {
    let job: YearSchedule.Job

    private var dates: String {
        guard let first = DateOnly.parse(job.first), let last = DateOnly.parse(job.last) else { return "" }
        if job.first == job.last { return DateOnly.format(first, .dateTime.day().month(.abbreviated)) }
        return "\(DateOnly.format(first, .dateTime.day().month(.abbreviated))) – \(DateOnly.format(last, .dateTime.day().month(.abbreviated)))"
    }

    var body: some View {
        HStack(spacing: 12) {
            Text(job.tag)
                .font(.system(.caption, design: .monospaced))
                .foregroundStyle(.ink2)
                .frame(minWidth: 44, alignment: .leading)
            VStack(alignment: .leading, spacing: 2) {
                Text(job.job).caleyFont(.label, weight: .medium).foregroundStyle(.ink).lineLimit(1)
                Text("\(job.dated ? dates : "No dated days") · \(job.client)")
                    .caleyFont(.caption).foregroundStyle(.ink3).lineLimit(1)
            }
            Spacer(minLength: 8)
            StatusMark(job.status, style: .caption)
            Image(systemName: "chevron.right").font(.caption2.weight(.semibold)).foregroundStyle(.ink3)
                .accessibilityHidden(true)
        }
        .frame(minHeight: 44)
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Lists

/// A recent invoice: job and amount, then the day marks, number, date and status
private struct DashboardInvoiceRow: View {
    let invoice: InvoiceListItem

    var body: some View {
        let isVoid = invoice.status == .void
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Text(invoice.showName)
                    .caleyFont(.body, weight: .medium)
                    .foregroundStyle(isVoid ? Color.ink3 : Color.ink)
                    .strikethrough(isVoid, color: .ink3)
                    .lineLimit(1)
                Spacer(minLength: 8)
                MoneyText(invoice.totalAmount.value, currency: invoice.currencyCode, struck: isVoid)
            }
            HStack(spacing: 8) {
                DayMarksView(days: invoice.days ?? [], size: .small, faded: isVoid)
                Text(invoice.invoiceNumber).font(.system(.caption, design: .monospaced)).foregroundStyle(.ink3)
                if let date = invoice.date {
                    Text(DateOnly.format(date)).caleyFont(.caption).foregroundStyle(.ink3).lineLimit(1)
                }
                Spacer(minLength: 8)
                StatusMark(invoice.status, style: .caption)
            }
        }
        .padding(.vertical, 12)
        .accessibilityElement(children: .combine)
    }
}

/// What's owed in the year shown, oldest first, with how long each has been out. Age runs from
/// the invoice date (there's no due date), against the oldest; overdue ones are red.
private struct UnpaidSection: View {
    let summary: DashboardSummary

    var body: some View {
        let sorted = summary.unpaidOldestFirst
        let shown = Array(sorted.prefix(5))
        let oldest = max(1, sorted.map(summary.age(of:)).max() ?? 1)
        VStack(alignment: .leading, spacing: 0) {
            SectionHeading("Unpaid") {
                if !shown.isEmpty {
                    Text("Days since invoiced").caleyFont(.caption).foregroundStyle(.ink3)
                }
            }
            .padding(.bottom, 4)
            if shown.isEmpty {
                Text("Nothing owed on invoices from \(DateOnly.fyLabel(summary.fy)).")
                    .caleyFont(.label).foregroundStyle(.ink2).padding(.vertical, 8)
            } else {
                ForEach(shown) { invoice in
                    if invoice.id != shown.first?.id { SurfaceDivider() }
                    NavigationLink(value: invoice.id) {
                        row(invoice, days: summary.age(of: invoice), oldest: oldest).contentShape(Rectangle())
                    }
                    .buttonStyle(RowPressStyle())
                }
            }
        }
    }

    private func row(_ invoice: InvoiceListItem, days: Int, oldest: Int) -> some View {
        let late = invoice.status == .overdue
        return VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Text(invoice.showName).caleyFont(.label, weight: .medium).foregroundStyle(.ink).lineLimit(1)
                Spacer(minLength: 8)
                MoneyText(invoice.totalAmount.value, currency: invoice.currencyCode)
            }
            HStack(spacing: 8) {
                Text(invoice.invoiceNumber).font(.system(.caption, design: .monospaced)).foregroundStyle(.ink3)
                StatusMark(invoice.status, style: .caption)
            }
            HStack(spacing: 10) {
                GeometryReader { proxy in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Color.hairline)
                        Capsule().fill(late ? Color.destructive : Color.ink3)
                            .frame(width: proxy.size.width * max(0.04, Double(days) / Double(oldest)))
                    }
                }
                .frame(height: 3)
                .accessibilityHidden(true)
                Text("\(days) \(days == 1 ? "day" : "days")")
                    .caleyFont(.caption).foregroundStyle(.ink3).monospacedDigit()
                    .frame(minWidth: 52, alignment: .trailing)
            }
        }
        .padding(.vertical, 12)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Layout

/// Lays its children out left to right, wrapping onto new lines when the width runs out
struct FlowLayout: Layout {
    var spacing: CGFloat = 8
    var lineSpacing: CGFloat = 8

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? .infinity
        var x: CGFloat = 0, y: CGFloat = 0, line: CGFloat = 0, widest: CGFloat = 0
        for view in subviews {
            let size = view.sizeThatFits(.unspecified)
            if x > 0 && x + size.width > width {
                y += line + lineSpacing
                x = 0
                line = 0
            }
            x += size.width + spacing
            widest = max(widest, x - spacing)
            line = max(line, size.height)
        }
        return CGSize(width: proposal.width ?? widest, height: y + line)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX, y = bounds.minY, line: CGFloat = 0
        for view in subviews {
            let size = view.sizeThatFits(.unspecified)
            if x > bounds.minX && x + size.width > bounds.maxX {
                y += line + lineSpacing
                x = bounds.minX
                line = 0
            }
            view.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(size))
            x += size.width + spacing
            line = max(line, size.height)
        }
    }
}
