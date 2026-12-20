import SwiftUI

/// Your own details: they go on every new invoice (an existing invoice keeps its own copy).
struct ProfileEditorView: View {
    @Environment(AuthStore.self) private var auth
    @Environment(\.dismiss) private var dismiss

    private static let currencies = [("GBP", "GBP (£)"), ("USD", "USD ($)"), ("EUR", "EUR (€)"), ("CAD", "CAD ($)"), ("AUD", "AUD ($)")]

    @State private var loaded = false
    @State private var loadError: String?
    @State private var email = ""
    @State private var firstName = ""
    @State private var lastName = ""
    @State private var addressLine1 = ""
    @State private var addressLine2 = ""
    @State private var city = ""
    @State private var state = ""
    @State private var postalCode = ""
    @State private var country = ""
    @State private var hasBirthDate = false
    @State private var birthDate = Calendar.current.date(byAdding: .year, value: -30, to: .now) ?? .now
    @State private var iban = ""
    @State private var swiftBic = ""
    @State private var accountNumber = ""
    @State private var sortCode = ""
    @State private var bankAddress = ""
    @State private var currency = "GBP"

    @State private var saving = false
    @State private var error: String?

    /// What new invoices still need, as the invoice editor counts it. The server takes any of these
    /// fields blank, so Save always saves what's here; this only says what's left.
    private var gaps: [ProfileGap] {
        Profile(firstName: firstName, lastName: lastName, fullName: nil, email: email,
                addressLine1: addressLine1, addressLine2: addressLine2, city: city, state: state,
                postalCode: postalCode, country: country, dateOfBirth: nil, iban: iban, swiftBic: swiftBic,
                accountNumber: accountNumber, sortCode: sortCode, bankAddress: bankAddress, currency: currency).gaps
    }

    var body: some View {
        ScrollView {
            if let loadError {
                EmptyState(title: "Couldn't load your details", message: loadError, symbol: "wifi.exclamationmark")
            } else if !loaded {
                ProgressView().frame(maxWidth: .infinity).padding(.top, 80)
            } else {
                form
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Color.canvas)
        .navigationTitle("Your details")
        .navigationBarTitleDisplayMode(.inline)
        // The save bar takes the bottom edge, so the floating tab bar steps aside
        .toolbar(.hidden, for: .tabBar)
        .safeAreaInset(edge: .bottom) {
            if loaded { SaveBar(title: "Save", busy: saving, action: save) }
        }
        .task { await load() }
    }

    private var form: some View {
        VStack(spacing: 12) {
            if !gaps.isEmpty { gapsNotice }

            Surface {
                FormSurfaceSection("You", description: "Shown on your invoices as the sender. Email is your sign-in.") {
                    AdaptiveRow {
                        LabeledField(label: "First name", text: $firstName)
                        LabeledField(label: "Last name", text: $lastName)
                    }
                    VStack(alignment: .leading, spacing: 6) {
                        FieldLabel("Email")
                        Text(email).caleyFont(.body).foregroundStyle(.ink2)
                    }
                    .accessibilityElement(children: .combine)
                    Toggle(isOn: $hasBirthDate) {
                        Text("Add date of birth").caleyFont(.body).foregroundStyle(.ink)
                    }
                    .frame(minHeight: 44)
                    if hasBirthDate {
                        DatePicker(selection: $birthDate, in: ...Date.now, displayedComponents: .date) {
                            Text("Date of birth").caleyFont(.body).foregroundStyle(.ink)
                        }
                    }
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

                // Either pair is enough: a UK client pays by sort code, one abroad by IBAN
                FormSurfaceSection("Bank details",
                                   description: "A sort code and account number, an IBAN and SWIFT / BIC, or both. Invoices show whichever you fill in.") {
                    AdaptiveRow {
                        LabeledField(label: "Sort code", text: $sortCode, keyboard: .numbersAndPunctuation, monospaced: true)
                        LabeledField(label: "Account number", text: $accountNumber, keyboard: .numbersAndPunctuation, monospaced: true)
                    }
                    LabeledField(label: "IBAN", text: $iban, keyboard: .asciiCapable, capitalization: .characters, monospaced: true)
                    LabeledField(label: "SWIFT / BIC", text: $swiftBic, keyboard: .asciiCapable, capitalization: .characters, monospaced: true)
                    LabeledField(label: "Bank address", text: $bankAddress)
                }

                SurfaceDivider()

                FormSurfaceSection("Currency", description: "New invoices are made in this currency.") {
                    Menu {
                        Picker("Currency", selection: $currency) {
                            ForEach(Self.currencies, id: \.0) { Text($0.1).tag($0.0) }
                        }
                    } label: {
                        MenuFieldLabel(text: Self.currencies.first { $0.0 == currency }?.1 ?? currency)
                    }
                    .accessibilityLabel("Currency, \(currency)")
                }
            }

            if let error { FormError(error) }
        }
        .padding(16)
        .readableWidth()
    }

    /// The same notice the invoice editor shows, without its button: you're already here
    private var gapsNotice: some View {
        ThemeNotice(title: "New invoices need \(ProfileGap.describe(gaps))",
                    detail: "Save what you have now and add the rest later.",
                    warning: true)
    }

    private func load() async {
        guard !loaded else { return }
        do {
            let p = try await auth.api.profile()
            email = p.email
            firstName = p.firstName ?? ""
            lastName = p.lastName ?? ""
            addressLine1 = p.addressLine1 ?? ""
            addressLine2 = p.addressLine2 ?? ""
            city = p.city ?? ""
            state = p.state ?? ""
            postalCode = p.postalCode ?? ""
            country = p.country ?? ""
            if let dob = p.dateOfBirth { hasBirthDate = true; birthDate = DateOnly.localDate(dob) }
            iban = p.iban ?? ""
            swiftBic = p.swiftBic ?? ""
            accountNumber = p.accountNumber ?? ""
            sortCode = p.sortCode ?? ""
            bankAddress = p.bankAddress ?? ""
            currency = p.currency ?? "GBP"
            loaded = true
        } catch APIError.unauthorized {
            auth.sessionExpired()
        } catch {
            loadError = error.localizedDescription
        }
    }

    private func save() {
        saving = true
        error = nil
        let payload = ProfilePayload(
            firstName: firstName.trimmingCharacters(in: .whitespaces), lastName: lastName.trimmingCharacters(in: .whitespaces),
            addressLine1: addressLine1, addressLine2: addressLine2, city: city, state: state, postalCode: postalCode,
            country: country, dateOfBirth: hasBirthDate ? DateOnly.isoLocal(birthDate) : nil,
            iban: iban.trimmingCharacters(in: .whitespaces), swiftBic: swiftBic.trimmingCharacters(in: .whitespaces),
            accountNumber: accountNumber, sortCode: sortCode, bankAddress: bankAddress, currency: currency)
        Task {
            defer { saving = false }
            do {
                try await auth.api.updateProfile(payload)
                Haptics.success()
                dismiss()
            } catch APIError.unauthorized {
                auth.sessionExpired()
            } catch {
                self.error = error.localizedDescription
            }
        }
    }
}
