import SwiftUI

/// Creating an account, with the same fields the web's sign-up sends. When the server signs the new
/// account straight in, the app opens; when the email has to be confirmed first (production), it says
/// so and hands back to the sign-in screen with the email filled in.
/// On the canvas, in one surface, like the sign-in screen it opens over.
struct SignUpView: View {
    @Environment(AuthStore.self) private var auth
    @Environment(\.dismiss) private var dismiss

    /// Called with the email once the account exists but needs confirming
    let onConfirmEmail: (String) -> Void

    @State private var firstName = ""
    @State private var lastName = ""
    @State private var email: String
    @State private var password = ""
    @State private var busy = false
    @State private var error: String?
    /// Set once the account exists and its email needs confirming
    @State private var sentTo: String?
    @State private var showingLegal = false
    @FocusState private var focus: Field?

    private enum Field { case firstName, lastName, email, password }

    init(initialEmail: String = "", onConfirmEmail: @escaping (String) -> Void) {
        _email = State(initialValue: initialEmail.trimmingCharacters(in: .whitespaces))
        self.onConfirmEmail = onConfirmEmail
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                Group {
                    if let sentTo { checkEmail(sentTo) } else { form }
                }
                .padding(16)
                .frame(maxWidth: 560)
                .frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(Color.canvas.ignoresSafeArea())
            .navigationTitle(sentTo == nil ? "Create an account" : "Check your email")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if sentTo == nil {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Cancel") { dismiss() }.disabled(busy)
                    }
                }
            }
        }
        // Once the link is sent, Back to sign in is the way out, so the email comes with you
        .interactiveDismissDisabled(busy || sentTo != nil)
        .legalPage(isPresented: $showingLegal)
    }

    // MARK: Form

    private var form: some View {
        VStack(alignment: .leading, spacing: 16) {
            Surface {
                SurfaceSection(padding: 20) {
                    VStack(alignment: .leading, spacing: 16) {
                        AdaptiveRow {
                            labelled("First name") {
                                TextField("First name", text: $firstName)
                                    .textContentType(.givenName)
                                    .textInputAutocapitalization(.words)
                                    .focused($focus, equals: .firstName)
                                    .submitLabel(.next)
                                    .onSubmit { focus = .lastName }
                                    .fieldStyle(focused: focus == .firstName)
                            }
                            labelled("Last name") {
                                TextField("Last name", text: $lastName)
                                    .textContentType(.familyName)
                                    .textInputAutocapitalization(.words)
                                    .focused($focus, equals: .lastName)
                                    .submitLabel(.next)
                                    .onSubmit { focus = .email }
                                    .fieldStyle(focused: focus == .lastName)
                            }
                        }
                        labelled("Email") {
                            TextField("Email", text: $email, prompt: Text("name@example.com").foregroundStyle(.ink3))
                                .textContentType(.username)
                                .keyboardType(.emailAddress)
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled()
                                .focused($focus, equals: .email)
                                .submitLabel(.next)
                                .onSubmit { focus = .password }
                                .fieldStyle(focused: focus == .email)
                        }
                        labelled("Password") {
                            SecureField("Password", text: $password)
                                .textContentType(.newPassword)
                                .focused($focus, equals: .password)
                                .submitLabel(.go)
                                .onSubmit(submit)
                                .fieldStyle(focused: focus == .password)
                            Text("At least \(ServerMessage.minimumPasswordLength) characters.")
                                .caleyFont(.caption)
                                .foregroundStyle(.ink2)
                        }

                        if let error {
                            Text(error)
                                .caleyFont(.label)
                                .foregroundStyle(.destructive)
                                .fixedSize(horizontal: false, vertical: true)
                                .frame(maxWidth: .infinity, alignment: .leading)
                                .accessibilityIdentifier("sign-up-error")
                        }

                        Button(action: submit) {
                            HStack(spacing: 8) {
                                if busy { ProgressView().tint(.onBrand) }
                                Text(busy ? "Creating your account…" : "Create account")
                            }
                        }
                        .buttonStyle(CaleyButtonStyle(.primary, size: .large, fullWidth: true))
                        .disabled(!canSubmit)
                        .padding(.top, 4)
                    }
                }
                SurfaceDivider()
                SurfaceSection(tone: .sub) {
                    // Informs, blocks nobody: the same sentence as the web's sign-up page
                    Text("Caley is built for freelancers in the UK for now, and works in the UK tax year (6 April to 5 April).")
                        .caleyFont(.caption)
                        .foregroundStyle(.ink2)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .fixedSize(horizontal: false, vertical: true)
                }
            }

            Button { showingLegal = true } label: {
                Text("By creating an account you agree to the ").foregroundStyle(.ink2)
                    + Text("privacy policy and terms").foregroundStyle(.ink).underline()
                    + Text(".").foregroundStyle(.ink2)
            }
            .font(.caley(.caption))
            .multilineTextAlignment(.leading)
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .padding(.horizontal, 4)
            .accessibilityHint("Opens the privacy policy and terms")
        }
    }

    private func labelled<Content: View>(_ label: String, @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            FieldLabel(label).accessibilityHidden(true)
            content()
        }
    }

    private var canSubmit: Bool {
        !busy && ![firstName, lastName, email, password].contains { $0.trimmingCharacters(in: .whitespaces).isEmpty }
    }

    private func submit() {
        guard canSubmit else { return }
        let first = firstName.trimmingCharacters(in: .whitespacesAndNewlines)
        let last = lastName.trimmingCharacters(in: .whitespacesAndNewlines)
        let address = email.trimmingCharacters(in: .whitespacesAndNewlines)
        if let problem = SignUpForm.problems(firstName: first, lastName: last, email: address, password: password).first {
            error = problem.message
            Haptics.failure()
            return
        }
        busy = true
        error = nil
        focus = nil
        Task {
            defer { busy = false }
            do {
                switch try await auth.signUp(firstName: first, lastName: last, email: address, password: password) {
                case .signedIn:
                    Haptics.success()
                case .confirmEmail:
                    sentTo = address
                }
            } catch {
                self.error = (error as? APIError)?.errorDescription ?? error.localizedDescription
                Haptics.failure()
            }
        }
    }

    // MARK: Confirm

    private func checkEmail(_ address: String) -> some View {
        Surface {
            SurfaceSection(padding: 20) {
                VStack(alignment: .leading, spacing: 14) {
                    Image(systemName: "envelope")
                        .font(.title2)
                        .foregroundStyle(Color.brand)
                        .accessibilityHidden(true)
                    (Text("We've sent a link to ") + Text(address).fontWeight(.semibold)
                        + Text(". Open it to confirm your email, then sign in."))
                        .font(.caley(.body))
                        .foregroundStyle(.ink)
                        .fixedSize(horizontal: false, vertical: true)
                    Text("Nothing there? Check your spam folder, or sign in to get a new link.")
                        .caleyFont(.label)
                        .foregroundStyle(.ink2)
                        .fixedSize(horizontal: false, vertical: true)
                    Button("Back to sign in") { onConfirmEmail(address) }
                        .buttonStyle(CaleyButtonStyle(.primary, size: .large, fullWidth: true))
                        .padding(.top, 8)
                }
            }
        }
        .accessibilityElement(children: .contain)
    }
}
