import SwiftUI
import TipKit

/// Builds or edits a day-based invoice: pick a client (their rates price it), name the job, paint
/// the days on a calendar, add expenses. The total comes from the server's `billDays`, so it is
/// what the save stores.
struct InvoiceEditorView: View {
    @Environment(AuthStore.self) private var auth
    @Environment(ClientStore.self) private var clientStore
    @Environment(\.dismiss) private var dismiss
    @State private var model: InvoiceEditorModel
    @State private var pickingDate = false
    @State private var importing = false
    @State private var showingProfile = false
    @State private var addingClient = false
    @State private var confirmingDiscard = false
    @FocusState private var jobFocused: Bool
    @Environment(\.dynamicTypeSize) private var typeSize
    @ScaledMetric(relativeTo: .subheadline) private var labelWidth: CGFloat = 92
    let onSaved: () -> Void

    init(editing: InvoiceDetail?, copying: InvoiceDetail? = nil, correcting: InvoiceDetail? = nil,
         fromHold: Hold? = nil, onSaved: @escaping () -> Void) {
        _model = State(initialValue: InvoiceEditorModel(editing: editing, copying: copying, correcting: correcting,
                                                        fromHold: fromHold))
        self.onSaved = onSaved
    }

    var body: some View {
        NavigationStack {
            GeometryReader { proxy in
                // Wide enough for two columns: the calendar on the left, and on the right the job and
                // the bill, which then stays in view while you paint days
                let twoColumns = proxy.size.width >= 860
                ScrollViewReader { reader in
                ScrollView {
                    VStack(spacing: 16) {
                        if let error = model.loadError {
                            Text(error).caleyFont(.caption).foregroundStyle(.destructive).frame(maxWidth: .infinity, alignment: .leading)
                        }
                        if let hold = model.fromHold {
                            // Said once at the top, as the web editor does
                            Notice("Confirming \(hold.showName)", symbol: "pencil") {
                                Text("Its \(hold.dates.count) pencilled date\(hold.dates.count == 1 ? " is" : "s are") painted as work days. Add any travel, dark days or overtime, then save to confirm the job.")
                                    .caleyFont(.caption).foregroundStyle(.ink2)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                            .accessibilityElement(children: .combine)
                        }
                        if !model.profileGapText.isEmpty { profileNotice }
                        if twoColumns {
                            HStack(alignment: .top, spacing: 16) {
                                // The calendar is the main job, so it gets the left side and the top
                                VStack(spacing: 16) { daysCard }.frame(maxWidth: .infinity)
                                VStack(spacing: 16) { jobCard; billCard; expensesCard; notesCard }.frame(maxWidth: .infinity)
                            }
                        } else {
                            jobCard
                            daysCard
                            expensesCard
                            notesCard
                            billCard
                        }
                        if model.attempted, !model.problems.isEmpty { problemsCard.id("problems") }
                        if let error = model.saveError {
                            Text(error).caleyFont(.caption).foregroundStyle(.destructive).frame(maxWidth: .infinity, alignment: .leading)
                        }
                    }
                    .padding(16)
                    .padding(.bottom, 8)
                    .frame(maxWidth: twoColumns ? 1180 : 720)
                    .frame(maxWidth: .infinity)
                }
                // A failed Save takes you to what needs doing, not just a list at the bottom
                .onChange(of: model.attempts) {
                    guard !model.problems.isEmpty else { return }
                    switch model.firstProblem {
                    case .client:
                        withAnimation { reader.scrollTo("clientField", anchor: .center) }
                    case .job:
                        withAnimation { reader.scrollTo("jobField", anchor: .center) }
                        jobFocused = true
                    case .other:
                        withAnimation { reader.scrollTo("problems", anchor: .center) }
                    }
                }
                }
            }
            .scrollDismissesKeyboard(.interactively)
            .background(Color.canvas)
            .navigationTitle(model.editing.map { "Edit \($0.invoiceNumber)" }
                             ?? model.correcting.map { "Correct \($0.invoiceNumber)" }
                             ?? "New invoice")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { if model.hasChanges { confirmingDiscard = true } else { dismiss() } }
                        .confirmationDialog(model.editing == nil ? "Discard this invoice?" : "Discard changes?",
                                            isPresented: $confirmingDiscard, titleVisibility: .visible) {
                            Button("Discard", role: .destructive) { dismiss() }
                            Button("Keep editing", role: .cancel) {}
                        }
                }
            }
            .safeAreaInset(edge: .bottom) { saveBar }
            .sheet(isPresented: $pickingDate) { datePickerSheet }
            // Your details open over the invoice, so nothing entered here is lost, and the notice
            // clears when they're saved
            .sheet(isPresented: $showingProfile, onDismiss: { Task { await model.reloadProfile(auth: auth) } }) {
                NavigationStack {
                    ProfileEditorView()
                        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { showingProfile = false } } }
                }
            }
            // A new client opens over the invoice too, and is picked once it's saved
            .sheet(isPresented: $addingClient) {
                ClientEditorView(editing: nil, currency: model.currency, onSaved: {}, onAdded: { name in
                    let known = Set(model.clients.map(\.id))
                    Task {
                        guard let client = await clientStore.added(named: name, known: known, auth: auth) else { return }
                        model.clients = clientStore.clients
                        model.clientId = client.id
                    }
                })
            }
            .sheet(isPresented: $importing) {
                CalendarImportView(painted: model.painted, start: model.importRange.start, end: model.importRange.end) { dates, name in
                    model.addWorkDays(dates, suggestedName: name)
                }
            }
            .task { await model.load(auth: auth) }
            .task(id: model.previewKey) { await model.refreshPreview(auth: auth) }
        }
        // Once something has been entered, a swipe can't throw it away: Cancel asks first
        .interactiveDismissDisabled(model.saving || model.hasChanges)
        .pageSheet()
    }

    // MARK: Cards

    /// Client, job, number and date as the rows of one surface, the client's terms on the band below
    private var jobCard: some View {
        let jobMissing = model.attempted && model.showName.trimmingCharacters(in: .whitespaces).isEmpty
        return Surface {
            formRow("Client", required: true, error: model.attempted && model.clientId == nil ? "Pick a client." : nil) {
                Menu {
                    Picker("Client", selection: Binding(get: { model.clientId }, set: { model.clientId = $0 })) {
                        ForEach(model.clients) { client in
                            Text(client.canBill ? client.name : "\(client.name) (no day rate)")
                                .tag(Optional(client.id))
                                .selectionDisabled(!client.canBill)
                        }
                    }
                    if !model.clients.isEmpty { Divider() }
                    Button("New client…", systemImage: "plus") { addingClient = true }
                } label: {
                    HStack(spacing: 8) {
                        Text(clientName)
                            .caleyFont(.body, weight: model.clientId == nil ? .regular : .medium)
                            .foregroundStyle(model.clientId == nil ? Color.ink3 : Color.ink)
                            .multilineTextAlignment(.leading)
                        Spacer(minLength: 8)
                        Image(systemName: "chevron.up.chevron.down").font(.caption.weight(.semibold)).foregroundStyle(.ink3)
                    }
                    .frame(minHeight: 44)
                    .contentShape(Rectangle())
                }
                .tint(.ink)
                .accessibilityLabel("Client")
                .accessibilityValue(clientName)
                .accessibilityHint("Required")
            }
            .id("clientField")
            SurfaceDivider(inset: 16)
            formRow("Job", required: true, error: jobMissing ? "Name the job." : nil) {
                TextField("e.g. The Salt Road, Series 2", text: $model.showName)
                    .focused($jobFocused)
                    .caleyFont(.body, weight: .medium)
                    .foregroundStyle(.ink)
                    .frame(minHeight: 44)
                    .accessibilityLabel("Job name, required")
            }
            .id("jobField")
            SurfaceDivider(inset: 16)
            formRow("Number") {
                TextField("INV-0001", text: $model.invoiceNumber)
                    .font(.system(.body, design: .monospaced))
                    .foregroundStyle(.ink)
                    .textInputAutocapitalization(.characters)
                    .autocorrectionDisabled()
                    .frame(minHeight: 44)
                    .accessibilityLabel("Invoice number")
            }
            SurfaceDivider(inset: 16)
            formRow("Invoice date") { dateField }
            if let terms = model.preview?.terms ?? (model.sameClient ? (model.editing ?? model.correcting)?.terms : nil) {
                SurfaceDivider()
                SurfaceSection(tone: .sub, padding: EdgeInsets(top: 10, leading: 16, bottom: 10, trailing: 16)) {
                    Text(terms.ruleLine(model.currency))
                        .caleyFont(.caption).foregroundStyle(.ink2)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }
        }
    }

    /// A labelled row of a form surface: the label (and "Required") on the left, the control on the
    /// right; stacked once text is large. An error is said under it and turns the label red.
    private func formRow<Content: View>(_ label: String, required: Bool = false, error: String? = nil,
                                        @ViewBuilder _ content: () -> Content) -> some View {
        let stacked = typeSize >= .xxLarge
        let layout = stacked ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2))
            : AnyLayout(HStackLayout(alignment: .center, spacing: 12))
        return VStack(alignment: .leading, spacing: 2) {
            layout {
                VStack(alignment: .leading, spacing: 0) {
                    Text(label).caleyFont(.label).foregroundStyle(error != nil ? Color.destructive : Color.ink2)
                    if required { Text("Required").caleyFont(.micro).foregroundStyle(.ink3) }
                }
                .frame(width: stacked ? nil : labelWidth, alignment: .leading)
                // Each control carries its own label for VoiceOver
                .accessibilityHidden(true)
                content().frame(maxWidth: .infinity, alignment: .leading)
            }
            if let error {
                Text(error).caleyFont(.caption).foregroundStyle(.destructive)
                    .padding(.leading, stacked ? 0 : labelWidth + 12)
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 6)
        .frame(minHeight: 56)
    }

    /// Said before any work is done, and over the invoice rather than away from it
    private var profileNotice: some View {
        Notice("Add \(model.profileGapText) before you save", symbol: "person.crop.circle.badge.exclamationmark", tone: .warning) {
            Text("Every invoice carries them. Your details open over this invoice, so nothing you've entered is lost.")
                .caleyFont(.caption)
                .foregroundStyle(.ink2)
                .fixedSize(horizontal: false, vertical: true)
            Button("Open your details") { showingProfile = true }
                .buttonStyle(.caleySecondary)
                .padding(.top, 4)
        }
        .accessibilityElement(children: .contain)
    }

    private var invoiceDateText: String {
        var style = Date.FormatStyle.dateTime.day().month(.abbreviated).year()
        style.locale = Locale(identifier: "en_GB")
        return model.invoiceDate.formatted(style)
    }

    /// The row is the field; the system's compact picker draws its own grey pill, which looked out
    /// of place. The picker opens in a sheet instead.
    private var dateField: some View {
        Button { pickingDate = true } label: {
            HStack(spacing: 8) {
                Text(invoiceDateText).caleyFont(.body, weight: .medium).foregroundStyle(.ink)
                Spacer(minLength: 8)
                Image(systemName: "calendar").foregroundStyle(.ink3)
            }
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .contentShape(Rectangle())
        }
        .buttonStyle(RowPressStyle())
        .accessibilityLabel("Invoice date, \(invoiceDateText)")
        .accessibilityHint("Opens a calendar")
    }

    private var datePickerSheet: some View {
        NavigationStack {
            DatePicker("Invoice date", selection: $model.invoiceDate, displayedComponents: .date)
                .datePickerStyle(.graphical)
                .labelsHidden()
                .tint(.brand)
                .padding(.horizontal)
                .frame(maxHeight: .infinity, alignment: .top)
                .background(Color.canvas)
                .navigationTitle("Invoice date")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { pickingDate = false } } }
        }
        .presentationDetents([.medium])
    }

    private var clientName: String {
        model.client?.name ?? (model.sameClient ? model.editing?.clientName : nil) ?? "Choose a client"
    }

    private var daysCard: some View {
        Surface {
            SurfaceSection {
                SectionHeading("Days") {
                    if !countsSummary.isEmpty {
                        Text(countsSummary).caleyFont(.caption, weight: .medium).foregroundStyle(.ink2)
                    }
                }
                brushes.padding(.top, 12)

                DayCalendarView(
                    painted: $model.painted, selected: $model.selected,
                    brush: model.brush, initialMonth: model.initialMonth)
                    .padding(.top, 8)

                // Below the calendar, never above it: a tip that appears mid-painting would push every
                // date down under your finger. Runs after a few single taps; overtime after a run.
                TipView(PaintRunTip()).tipBackground(Color.surfaceSub).padding(.top, 8)
                TipView(OvertimeTip()).tipBackground(Color.surfaceSub).padding(.top, 8)
            }
            SurfaceDivider()
            // Always here, with a prompt until a work day is selected: it went unnoticed when it
            // appeared only after tapping a painted day
            SurfaceSection { dayDetail }
            SurfaceDivider()
            SurfaceSection(tone: .sub) {
                Text("Tap a date to paint it, or a painted one to select it. Touch and hold, then drag, to paint a run.")
                    .caleyFont(.caption).foregroundStyle(.ink2)
                    .fixedSize(horizontal: false, vertical: true)
                Button { importing = true } label: {
                    Label("Add from calendar", systemImage: "calendar.badge.plus")
                }
                .buttonStyle(.caleySecondary)
                .padding(.top, 10)
            }
        }
    }

    /// The paint options as one segmented track, swatch over word; chips that wrap at large text
    @ViewBuilder
    private var brushes: some View {
        if typeSize.isAccessibilitySize {
            ChipFlow(spacing: 8) {
                ForEach(Brush.allCases) { brush in
                    BrushChip(brush: brush, isSelected: model.brush == brush) { model.brush = brush }
                }
            }
        } else {
            HStack(spacing: 2) {
                ForEach(Brush.allCases) { brush in
                    BrushSegment(brush: brush, isSelected: model.brush == brush) { model.brush = brush }
                }
            }
            .fixedSize(horizontal: false, vertical: true)
            .padding(2)
            .background(Color.muted, in: RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous))
            .accessibilityElement(children: .contain)
            .accessibilityLabel("Paint days as")
        }
    }

    private var countsSummary: String {
        let counts = model.counts
        var parts: [String] = []
        if counts.work > 0 { parts.append("\(counts.work) work") }
        if counts.travel > 0 { parts.append("\(counts.travel) travel") }
        if counts.dark > 0 { parts.append("\(counts.dark) dark") }
        return parts.joined(separator: " · ")
    }

    /// How the hours split under the client's terms, as `billDays` will: the tier's first rate up to
    /// its hours, then the second; no tier, all of it at 1.5x
    private func overtimeSplit(_ hours: Double) -> String {
        let rate = { (r: String) in r.replacingOccurrences(of: "x", with: "×") }
        guard let client = model.client, let tierHours = client.overtimeTierHours?.double,
              let first = client.overtimeFirstRate, let after = client.overtimeAfterRate else {
            return "\(hours.formatted())h at 1.5×."
        }
        let atFirst = min(hours, tierHours)
        guard hours > atFirst else { return "\(hours.formatted())h at \(rate(first))." }
        return "\(atFirst.formatted())h at \(rate(first)) and \((hours - atFirst).formatted())h at \(rate(after)): the rate changes after \(tierHours.formatted())h."
    }

    private func kindWord(_ kind: PaintKind) -> String {
        switch kind {
        case .work: "work day"
        case .travel: "travel day"
        case .dark: "dark day"
        case .off: "day off"
        }
    }

    @ViewBuilder
    private var dayDetail: some View {
        let date = model.selected
        let day = date.flatMap { model.painted[$0] }
        VStack(alignment: .leading, spacing: 10) {
            if let date, let day {
                HStack(alignment: .center, spacing: 8) {
                    Text("\(DateOnly.parse(date).map { DateOnly.format($0, .dateTime.weekday(.abbreviated).day().month(.abbreviated)) } ?? date), \(kindWord(day.kind))")
                        .caleyFont(.label, weight: .semibold)
                        .foregroundStyle(.ink)
                    Spacer(minLength: 8)
                    // The one way a tap removes a day: tapping it on the calendar only selects it
                    Button("Remove day") { model.painted[date] = nil }
                        .buttonStyle(.caleyQuiet)
                        .foregroundStyle(.ink2)
                        .padding(.trailing, -14)
                }
                .padding(.vertical, -6)
                if day.kind == .work {
                    AdaptiveRow(alignment: .center) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Overtime").caleyFont(.label, weight: .medium).foregroundStyle(.ink2)
                            Text((day.overtimeHours ?? 0) > 0 ? overtimeSplit(day.overtimeHours ?? 0) : "Hours past a 10-hour day.")
                                .caleyFont(.caption).foregroundStyle(.ink3)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        StepperControl(
                            label: "Overtime",
                            value: Binding(
                                get: { model.painted[date]?.overtimeHours ?? 0 },
                                set: {
                                    model.painted[date]?.overtimeHours = $0 > 0 ? $0 : nil
                                    OvertimeTip().invalidate(reason: .actionPerformed)
                                }),
                            range: 0...14, step: 0.5,
                            format: { "\($0.formatted())h" })
                    }
                    if day.alsoTravel != nil {
                        SegmentedChoice(
                            label: "Travel",
                            options: [(AlsoTravel.auto, "Auto"), (.set(.out), "Flew in"), (.set(.home), "Flew home")],
                            selection: Binding(
                                get: { model.painted[date]?.alsoTravel ?? .auto },
                                set: { model.painted[date]?.alsoTravel = $0 }))
                    }
                } else {
                    Label("Overtime is added to work days. Tap one to set its hours.", systemImage: "clock")
                        .caleyFont(.label).foregroundStyle(.ink2)
                }
            } else {
                Label("Paint a work day, then tap it to add overtime.", systemImage: "clock")
                    .caleyFont(.label).foregroundStyle(.ink2)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var expensesCard: some View {
        Surface {
            SurfaceSection(padding: EdgeInsets(top: 16, leading: 16, bottom: model.expenses.isEmpty ? 4 : 12, trailing: 16)) {
                SectionHeading("Expenses")
            }
            ForEach($model.expenses) { $expense in
                SurfaceDivider()
                SurfaceSection(padding: EdgeInsets(top: 12, leading: 16, bottom: 12, trailing: 8)) {
                    HStack(spacing: 4) {
                        TextField("What for", text: $expense.description)
                            .textFieldStyle(.caley)
                        Button {
                            model.expenses.removeAll { $0.id == expense.id }
                        } label: {
                            Image(systemName: "minus.circle.fill")
                                .foregroundStyle(.ink3)
                                .frame(minWidth: 44, minHeight: 44)
                                .contentShape(Rectangle())
                        }
                        .buttonStyle(PressableStyle())
                        .accessibilityLabel("Remove expense")
                    }
                    AdaptiveRow(alignment: .center) {
                        StepperControl(
                            label: "Quantity",
                            value: Binding(get: { Double(expense.quantity) }, set: { expense.quantity = Int($0) }),
                            range: 1...99, step: 1, format: { "Qty \(Int($0))" })
                        TextField("Price", text: $expense.unitPrice)
                            .keyboardType(.decimalPad)
                            .multilineTextAlignment(.trailing)
                            .caleyField(error: expense.price.isInvalid)
                            .frame(minWidth: 90)
                            .keyboardDone()
                            .accessibilityLabel("Price")
                    }
                    .padding(.top, 8)
                    .padding(.trailing, 8)
                    if expense.price.isInvalid {
                        Text(AmountInput.message).caleyFont(.caption).foregroundStyle(.destructive)
                            .frame(maxWidth: .infinity, alignment: .trailing)
                            .padding(.top, 4)
                            .padding(.trailing, 8)
                    }
                }
            }
            SurfaceDivider()
            SurfaceSection(padding: EdgeInsets(top: 2, leading: 16, bottom: 2, trailing: 16)) {
                Button {
                    model.expenses.append(.init())
                } label: { Label("Add expense", systemImage: "plus") }
                    .buttonStyle(.caleyLink)
            }
        }
    }

    private var notesCard: some View {
        Surface {
            SurfaceSection {
                SectionHeading("Notes")
                TextField("Anything the client should know", text: $model.notes, axis: .vertical)
                    .lineLimit(2...6)
                    .caleyField()
                    .padding(.top, 10)
            }
        }
    }

    /// The bill beside (or under) the calendar, the web's `EditorBill`: the job's days as a strip,
    /// the lines as hairline rows and the total on the quiet band. Every figure is the server's preview.
    private var billCard: some View {
        let strip = StripDay.strip(billable: model.billable)
        let span = StripDay.span(strip)
        return Surface {
            SurfaceSection(padding: EdgeInsets(top: 16, leading: 16, bottom: 14, trailing: 16)) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text("Bill").caleyFont(.heading).foregroundStyle(.ink).accessibilityAddTraits(.isHeader)
                    if model.previewing { ProgressView().controlSize(.small) }
                    Spacer(minLength: 8)
                    if !span.isEmpty { Text(span).caleyFont(.caption).foregroundStyle(.ink3) }
                }
                if !strip.isEmpty { BillStrip(days: strip).padding(.top, 12) }
            }
            SurfaceDivider()
            if let result = model.preview {
                BillingBreakdown(
                    groups: BillingLines.groups(
                        items: result.items, overtime: result.overtimeEntries,
                        expenses: result.customExpenseEntries, currency: model.currency),
                    total: result.totalAmount.value, currency: model.currency)
            } else if let error = model.previewError {
                SurfaceSection { Text(error).caleyFont(.label).foregroundStyle(.destructive) }
            } else {
                SurfaceSection(padding: EdgeInsets(top: 24, leading: 16, bottom: 24, trailing: 16)) {
                    VStack(spacing: 10) {
                        // Five empty days, drawn as outlines: the strip still to fill
                        HStack(spacing: 3) {
                            ForEach(0..<5, id: \.self) { _ in
                                RoundedRectangle(cornerRadius: Theme.Radius.mark, style: .continuous)
                                    .strokeBorder(Color.rule, lineWidth: 1.5)
                                    .frame(width: 10, height: 22)
                            }
                        }
                        .accessibilityHidden(true)
                        Text(model.clientId == nil ? "Pick a client to price the days." : "Paint some days to see the bill.")
                            .caleyFont(.label).foregroundStyle(.ink2)
                            .multilineTextAlignment(.center)
                    }
                    .frame(maxWidth: .infinity)
                }
            }
        }
    }

    private var problemsCard: some View {
        Notice("Before you can save", symbol: "exclamationmark.circle", tone: .problem) {
            ForEach(model.problems, id: \.self) {
                Text("• \($0)").caleyFont(.label).foregroundStyle(.ink)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    private var saveBar: some View {
        let stacked = typeSize.isAccessibilitySize
        let layout = stacked ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10))
            : AnyLayout(HStackLayout(alignment: .center, spacing: 14))
        let dayCount = model.billable.count
        return VStack(spacing: 0) {
            SurfaceDivider()
            layout {
                VStack(alignment: .leading, spacing: 0) {
                    Text(dayCount > 0 ? "Total, \(dayCount) \(dayCount == 1 ? "day" : "days")" : "Total")
                        .caleyFont(.caption).foregroundStyle(.ink2)
                    MoneyText(model.preview?.totalAmount.value ?? 0, currency: model.currency, size: .figure)
                    // Once there are days to bill, what stands between here and Save, before the tap
                    if !model.billable.isEmpty, !model.stillToDo.isEmpty, !model.attempted {
                        Text("Before you can save: \(model.stillToDo.joined(separator: ", ")).")
                            .caleyFont(.caption)
                            .foregroundStyle(.ink2)
                            .lineLimit(stacked ? nil : 2)
                    }
                }
                .accessibilityElement(children: .combine)
                if !stacked { Spacer(minLength: 8) }
                Button {
                    Task {
                        if await model.save(auth: auth) != nil {
                            Haptics.success()
                            onSaved()
                            dismiss()
                        }
                    }
                } label: {
                    HStack(spacing: 8) {
                        if model.saving { ProgressView().tint(.onBrand) }
                        Text(model.editing != nil ? "Save changes" : model.correcting != nil ? "Save and void original" : "Save invoice")
                            .lineLimit(1)
                            .minimumScaleFactor(0.7)
                    }
                }
                .buttonStyle(CaleyButtonStyle(.primary, size: .large, fullWidth: stacked))
                .disabled(model.saving)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
        }
        .background(Color.surface.ignoresSafeArea(edges: .bottom))
    }
}

/// One paint option in the segmented track: its swatch over its word, the chosen one raised
private struct BrushSegment: View {
    let brush: Brush
    let isSelected: Bool
    let action: () -> Void

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 6, style: .continuous)
        Button(action: action) {
            VStack(spacing: 4) {
                BrushSwatch(brush: brush)
                Text(brush.label)
                    .caleyFont(.caption, weight: .medium)
                    .foregroundStyle(isSelected ? Color.ink : Color.ink2)
                    .lineLimit(2)
                    .multilineTextAlignment(.center)
                    .minimumScaleFactor(0.85)
            }
            .padding(.vertical, 6)
            .padding(.horizontal, 2)
            // Swatches line up across the track even when "Work + travel" takes two lines
            .frame(maxWidth: .infinity, minHeight: 50, maxHeight: .infinity, alignment: .top)
            .background {
                if isSelected {
                    shape.fill(Color.surface)
                        .shadow(color: .black.opacity(0.08), radius: 1, y: 1)
                        .overlay(shape.strokeBorder(Color.edge, lineWidth: Theme.hairline))
                }
            }
            .contentShape(shape)
        }
        .buttonStyle(RowPressStyle())
        .accessibilityLabel(brush.label)
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }
}

/// The same option as a chip, for the largest text sizes, where five segments can't share a line
private struct BrushChip: View {
    let brush: Brush
    let isSelected: Bool
    let action: () -> Void

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous)
        Button(action: action) {
            HStack(spacing: 8) {
                BrushSwatch(brush: brush)
                Text(brush.label).caleyFont(.label, weight: .medium)
            }
            .padding(.horizontal, 12)
            .frame(minHeight: 44)
            .foregroundStyle(isSelected ? Color.ink : Color.ink2)
            .background(isSelected ? Color.surface : Color.muted, in: shape)
            .overlay(shape.strokeBorder(isSelected ? Color.ink : Color.clear, lineWidth: 1.5))
        }
        .buttonStyle(PressableStyle())
        .accessibilityAddTraits(isSelected ? .isSelected : [])
    }
}

/// What each brush paints, as the calendar draws it; a work day with travel carries a sliver
private struct BrushSwatch: View {
    let brush: Brush

    var body: some View {
        switch brush {
        case .work: DaySwatch(kind: .work)
        case .travel: DaySwatch(kind: .travel)
        case .dark: DaySwatch(kind: .dark)
        case .off: DaySwatch(kind: .off)
        case .worktravel:
            HStack(spacing: 0) {
                DayFill(kind: .travel, radius: 0).frame(width: 5)
                Rectangle().fill(Color.dayWork)
            }
            .frame(width: 10, height: 12)
            .clipShape(RoundedRectangle(cornerRadius: Theme.Radius.mark, style: .continuous))
            .accessibilityHidden(true)
        }
    }
}

/// A small segmented choice in the design's track (the system's segmented control is grey glass)
private struct SegmentedChoice<Value: Hashable>: View {
    let label: String
    let options: [(Value, String)]
    @Binding var selection: Value

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 6, style: .continuous)
        HStack(spacing: 2) {
            ForEach(options.indices, id: \.self) { index in
                let (value, title) = options[index]
                let selected = selection == value
                Button { selection = value } label: {
                    Text(title)
                        .caleyFont(.label, weight: .medium)
                        .foregroundStyle(selected ? Color.ink : Color.ink2)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background {
                            if selected {
                                shape.fill(Color.surface)
                                    .shadow(color: .black.opacity(0.08), radius: 1, y: 1)
                                    .overlay(shape.strokeBorder(Color.edge, lineWidth: Theme.hairline))
                            }
                        }
                        .contentShape(shape)
                }
                .buttonStyle(RowPressStyle())
                .accessibilityAddTraits(selected ? .isSelected : [])
            }
        }
        .padding(2)
        .background(Color.muted, in: RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous))
        .accessibilityElement(children: .contain)
        .accessibilityLabel(label)
    }
}

/// Lays chips out in rows, starting a new row when the next one wouldn't fit
private struct ChipFlow: Layout {
    var spacing: CGFloat

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let rows = arrange(width: proposal.width ?? .infinity, subviews: subviews)
        let height = rows.map(\.height).reduce(0, +) + spacing * CGFloat(max(rows.count - 1, 0))
        let width = rows.map(\.width).max() ?? 0
        return CGSize(width: proposal.width ?? width, height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var y = bounds.minY
        for row in arrange(width: bounds.width, subviews: subviews) {
            var x = bounds.minX
            for index in row.indices {
                let size = subviews[index].sizeThatFits(.unspecified)
                subviews[index].place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(size))
                x += size.width + spacing
            }
            y += row.height + spacing
        }
    }

    private struct Row { var indices: [Int] = []; var width: CGFloat = 0; var height: CGFloat = 0 }

    private func arrange(width: CGFloat, subviews: Subviews) -> [Row] {
        var rows: [Row] = [Row()]
        for index in subviews.indices {
            let size = subviews[index].sizeThatFits(.unspecified)
            let needed = rows[rows.count - 1].indices.isEmpty ? size.width : rows[rows.count - 1].width + spacing + size.width
            if needed > width, !rows[rows.count - 1].indices.isEmpty {
                rows.append(Row())
            }
            var row = rows[rows.count - 1]
            row.width = row.indices.isEmpty ? size.width : row.width + spacing + size.width
            row.height = max(row.height, size.height)
            row.indices.append(index)
            rows[rows.count - 1] = row
        }
        return rows
    }
}

private extension View {
    /// The editor is where the work happens, so on an iPad it opens as a full page rather than the
    /// small floating form sheet. Before iOS 18 the system sizes it.
    @ViewBuilder
    func pageSheet() -> some View {
        if #available(iOS 18, *) {
            presentationSizing(.page)
        } else {
            self
        }
    }
}
