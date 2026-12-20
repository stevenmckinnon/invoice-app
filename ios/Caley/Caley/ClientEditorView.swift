import SwiftUI

/// Create or edit a client. A client's rates never vary by job, so there are no rate fields on an
/// invoice: everything is priced from what's set here.
struct ClientEditorView: View {
    @Environment(AuthStore.self) private var auth
    @Environment(\.dismiss) private var dismiss

    let editing: Client?
    let currency: String
    let onSaved: () -> Void
    /// Told the new client's name once one is added, so an editor that opened this can select it
    let onAdded: ((String) -> Void)?

    @State private var name: String
    @State private var attentionTo: String
    @State private var addressLine1: String
    @State private var addressLine2: String
    @State private var city: String
    @State private var state: String
    @State private var postalCode: String
    @State private var country: String
    @State private var dayRate: String
    @State private var perDiemWork: String
    @State private var perDiemTravel: String
    @State private var tiered: Bool
    @State private var tierHours: String
    @State private var firstRate: String
    @State private var afterRate: String
    @State private var travelWorkBill: String
    @State private var travelWorkPerDiem: String

    @State private var saving = false
    @State private var attempted = false
    @State private var error: String?
    @State private var confirmingDiscard = false
    /// What the form held when it opened, so Cancel only asks once something has changed
    @State private var initial: [String] = []

    init(editing: Client?, currency: String, onSaved: @escaping () -> Void, onAdded: ((String) -> Void)? = nil) {
        self.editing = editing
        self.currency = currency
        self.onSaved = onSaved
        self.onAdded = onAdded
        func text(_ amount: Amount?) -> String { amount.map { "\($0.value)" } ?? "" }
        _name = State(initialValue: editing?.name ?? "")
        _attentionTo = State(initialValue: editing?.attentionTo ?? "")
        _addressLine1 = State(initialValue: editing?.addressLine1 ?? "")
        _addressLine2 = State(initialValue: editing?.addressLine2 ?? "")
        _city = State(initialValue: editing?.city ?? "")
        _state = State(initialValue: editing?.state ?? "")
        _postalCode = State(initialValue: editing?.postalCode ?? "")
        _country = State(initialValue: editing?.country ?? "")
        _dayRate = State(initialValue: text(editing?.dayRate))
        _perDiemWork = State(initialValue: text(editing?.perDiemWork))
        _perDiemTravel = State(initialValue: text(editing?.perDiemTravel))
        // A rule only exists with all three parts, as the server reads it
        let hasTier = editing?.overtimeTierHours != nil && editing?.overtimeFirstRate != nil && editing?.overtimeAfterRate != nil
        _tiered = State(initialValue: hasTier)
        _tierHours = State(initialValue: hasTier ? text(editing?.overtimeTierHours) : "2")
        _firstRate = State(initialValue: editing?.overtimeFirstRate ?? "1.5x")
        _afterRate = State(initialValue: editing?.overtimeAfterRate ?? "2x")
        _travelWorkBill = State(initialValue: editing?.travelWorkBill ?? "both")
        _travelWorkPerDiem = State(initialValue: editing?.travelWorkPerDiem ?? "travel")
    }

    private var snapshot: [String] {
        [name, attentionTo, addressLine1, addressLine2, city, state, postalCode, country, dayRate, perDiemWork,
         perDiemTravel, tiered ? "tiered" : "", tierHours, firstRate, afterRate, travelWorkBill, travelWorkPerDiem]
    }

    private var hasChanges: Bool { !initial.isEmpty && snapshot != initial }

    private var symbol: String {
        Decimal(0).money(currency).replacingOccurrences(of: "[0-9.,\\s]", with: "", options: .regularExpression)
    }

    /// Said under a field as soon as it holds something that isn't an amount
    private func amountError(_ text: String) -> String? {
        AmountInput.parse(text).isInvalid ? AmountInput.message : nil
    }

    private var problems: [String] {
        var list: [String] = []
        if name.trimmingCharacters(in: .whitespaces).isEmpty { list.append("Give the client a name.") }
        for (label, value) in [("day rate", dayRate), ("work per diem", perDiemWork), ("travel per diem", perDiemTravel)]
        where AmountInput.parse(value).isInvalid {
            list.append("The \(label) isn't an amount.")
        }
        if tiered {
            let hours = AmountInput.parse(tierHours)
            if hours.isInvalid { list.append("The overtime hours aren't a number.") }
            else if (hours.value ?? 0) <= 0 { list.append("Set how many overtime hours a day the first rate covers.") }
        }
        return list
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 12) {
                    Surface {
                        FormSurfaceSection("Client") {
                            LabeledField(label: "Name", text: $name, prompt: "e.g. Mallard Productions")
                            LabeledField(label: "Attention to", text: $attentionTo, prompt: "Optional")
                        }

                        SurfaceDivider()

                        FormSurfaceSection("Address") {
                            LabeledField(label: "Address line 1", text: $addressLine1)
                            LabeledField(label: "Address line 2", text: $addressLine2)
                            AdaptiveRow {
                                LabeledField(label: "City", text: $city)
                                LabeledField(label: "State / county", text: $state)
                            }
                            AdaptiveRow {
                                LabeledField(label: "Postal code", text: $postalCode, capitalization: .characters)
                                LabeledField(label: "Country", text: $country)
                            }
                        }

                        SurfaceDivider()

                        FormSurfaceSection(
                            "Rates",
                            description: "Every invoice for this client is priced from these. Changing them later doesn't re-price invoices you've already made."
                        ) {
                            LabeledField(label: "Day rate (\(symbol))", text: $dayRate, prompt: "0.00", keyboard: .decimalPad,
                                         error: amountError(dayRate))
                            AdaptiveRow {
                                LabeledField(label: "Work per diem", text: $perDiemWork, prompt: "0.00", keyboard: .decimalPad,
                                             error: amountError(perDiemWork))
                                LabeledField(label: "Travel per diem", text: $perDiemTravel, prompt: "0.00", keyboard: .decimalPad,
                                             error: amountError(perDiemTravel))
                            }
                        }

                        SurfaceDivider()

                        FormSurfaceSection(
                            "Overtime",
                            description: tiered
                                ? "Overtime is a tenth of the day rate an hour. The tier applies per day, not per job."
                                : "Without a tier, all overtime bills at 1.5×."
                        ) {
                            Toggle(isOn: $tiered) {
                                Text("Higher rate after some hours").caleyFont(.body).foregroundStyle(.ink)
                            }
                            .frame(minHeight: 44)
                            if tiered {
                                LabeledField(label: "Hours a day at the first rate", text: $tierHours, prompt: "2", keyboard: .decimalPad,
                                             error: AmountInput.parse(tierHours).isInvalid ? "That isn't a number of hours" : nil)
                                VStack(alignment: .leading, spacing: 6) {
                                    FieldLabel("Those hours at")
                                    Picker("First rate", selection: $firstRate) {
                                        Text("1.5×").tag("1.5x"); Text("2×").tag("2x")
                                    }.pickerStyle(.segmented)
                                }
                                VStack(alignment: .leading, spacing: 6) {
                                    FieldLabel("Hours after that at")
                                    Picker("After rate", selection: $afterRate) {
                                        Text("1.5×").tag("1.5x"); Text("2×").tag("2x")
                                    }.pickerStyle(.segmented)
                                }
                            }
                        }

                        SurfaceDivider()

                        FormSurfaceSection("A day with work and travel", description: "For days you flew in and worked, or wrapped and flew home.") {
                            VStack(alignment: .leading, spacing: 6) {
                                FieldLabel("Bills as")
                                Picker("Bills as", selection: $travelWorkBill) {
                                    Text("Work + travel").tag("both"); Text("Work only").tag("work"); Text("Travel only").tag("travel")
                                }.pickerStyle(.segmented)
                            }
                            VStack(alignment: .leading, spacing: 6) {
                                FieldLabel("With a")
                                Picker("Per diem", selection: $travelWorkPerDiem) {
                                    Text("Travel per diem").tag("travel"); Text("Work per diem").tag("work")
                                }.pickerStyle(.segmented)
                            }
                        }
                    }

                    if attempted, !problems.isEmpty {
                        VStack(alignment: .leading, spacing: 6) {
                            ForEach(problems, id: \.self) { FormError("• \($0)") }
                        }
                        .accessibilityElement(children: .combine)
                    }
                    if let error { FormError(error) }
                }
                .padding(16)
                .readableWidth()
            }
            .scrollDismissesKeyboard(.interactively)
            .background(Color.canvas)
            .navigationTitle(editing == nil ? "New client" : "Edit client")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { if hasChanges { confirmingDiscard = true } else { dismiss() } }
                        .confirmationDialog("Discard changes?", isPresented: $confirmingDiscard, titleVisibility: .visible) {
                            Button("Discard", role: .destructive) { dismiss() }
                            Button("Keep editing", role: .cancel) {}
                        }
                }
            }
            .safeAreaInset(edge: .bottom) { SaveBar(title: editing == nil ? "Add client" : "Save changes", busy: saving, action: save) }
        }
        // Once something has changed, a swipe can't throw it away: Cancel asks first
        .interactiveDismissDisabled(saving || hasChanges)
        .onAppear { if initial.isEmpty { initial = snapshot } }
    }

    private func save() {
        attempted = true
        guard problems.isEmpty else { return }
        saving = true
        error = nil
        let payload = ClientPayload(
            name: name.trimmingCharacters(in: .whitespaces), attentionTo: attentionTo, addressLine1: addressLine1,
            addressLine2: addressLine2, city: city, state: state, postalCode: postalCode, country: country,
            dayRate: AmountInput.parse(dayRate).text,
            perDiemWork: AmountInput.parse(perDiemWork).text,
            perDiemTravel: AmountInput.parse(perDiemTravel).text,
            overtimeTierHours: tiered ? AmountInput.parse(tierHours).text : "",
            overtimeFirstRate: tiered ? firstRate : "", overtimeAfterRate: tiered ? afterRate : "",
            travelWorkBill: travelWorkBill, travelWorkPerDiem: travelWorkPerDiem)
        Task {
            defer { saving = false }
            do {
                if let editing { try await auth.api.updateClient(id: editing.id, payload) }
                else { try await auth.api.createClient(payload) }
                Haptics.success()
                onSaved()
                if editing == nil { onAdded?(payload.name) }
                dismiss()
            } catch APIError.unauthorized {
                auth.sessionExpired()
            } catch {
                self.error = error.localizedDescription
            }
        }
    }
}
