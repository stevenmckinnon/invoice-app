import SwiftUI

/// Sign in: the mark and what Caley is, then one calm surface holding the form, on the canvas.
/// The web's auth pages, which dropped their dark brand panel for the same reason: on the warm
/// canvas it was a second, louder brand. Follows the system's light or dark appearance.
struct SignInView: View {
    @Environment(AuthStore.self) private var auth
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    @ScaledMetric(relativeTo: .title2) private var markSize: CGFloat = 30
    #if DEBUG
    @State private var showingServer = false
    #endif
    @State private var email = ""
    @State private var password = ""
    @State private var busy = false
    @State private var error: String?
    @State private var showingSignUp = false
    // Each piece enters once, via withAnimation, so no implicit animation stays attached to the
    // layout (a standing `.animation(value:)` would also animate the keyboard's relayout)
    @State private var brandIn = false
    @State private var pitchIn = false
    @State private var cardIn = false
    @FocusState private var focus: Field?

    private enum Field { case email, password }
    private static let submitID = "sign-in-submit"

    var body: some View {
        ScrollViewReader { proxy in
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                brand
                    .padding(.top, 24)
                pitch
                    .padding(.top, 36)
                formCard
                    .padding(.top, 28)
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 24)
            .frame(maxWidth: 460)
            .frame(maxWidth: .infinity)
        }
        // At large text sizes the keyboard covers the Sign in button; once the password field
        // has the keyboard, bring the button into view above it
        .onChange(of: focus) { _, field in
            guard field == .password else { return }
            Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(350))
                if reduceMotion { proxy.scrollTo(Self.submitID, anchor: .bottom) }
                else { withAnimation(.easeOut(duration: 0.2)) { proxy.scrollTo(Self.submitID, anchor: .bottom) } }
            }
        }
        }
        .onTapGesture { focus = nil }
        .scrollBounceBehavior(.basedOnSize)
        .scrollDismissesKeyboard(.interactively)
        .background(Color.canvas.ignoresSafeArea())
        #if DEBUG
        .sheet(isPresented: $showingServer) { DevServerView() }
        #endif
        .sheet(isPresented: $showingSignUp) {
            SignUpView(initialEmail: email) { confirmedEmail in
                // The account exists but its email needs confirming: back here, ready to sign in
                showingSignUp = false
                email = confirmedEmail
                password = ""
                error = nil
            }
        }
        .task {
            guard !reduceMotion else {
                brandIn = true; pitchIn = true; cardIn = true
                return
            }
            withAnimation(.spring(response: 0.6, dampingFraction: 0.8)) { brandIn = true }
            withAnimation(.easeOut(duration: 0.5).delay(0.12)) { pitchIn = true }
            withAnimation(.spring(response: 0.6, dampingFraction: 0.9).delay(0.24)) { cardIn = true }
        }
    }

    // MARK: Brand

    private var brand: some View {
        HStack(spacing: 10) {
            Image("CaleyMark")
                .resizable()
                .scaledToFit()
                .frame(width: markSize, height: markSize)
                .foregroundStyle(.brand)
                .scaleEffect(brandIn ? 1 : 0.92)
                .rotationEffect(.degrees(brandIn ? 0 : -6))
            Text("Caley")
                .caleyFont(.heading, weight: .semibold)
                .foregroundStyle(.ink)
        }
        .opacity(brandIn ? 1 : 0)
        .accessibilityElement(children: .combine)
        #if DEBUG
        // Developer shortcut, deliberately not a visible control
        .onLongPressGesture(minimumDuration: 1) { showingServer = true }
        #endif
    }

    private var pitch: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Invoicing for freelancers who bill by the day.")
                .caleyFont(.title)
                .foregroundStyle(.ink)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
            VStack(alignment: .leading, spacing: 8) {
                point("Day rates, overtime and per diems, tracked")
                point("A branded PDF in under a minute")
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .opacity(pitchIn ? 1 : 0)
        .offset(y: pitchIn ? 0 : 8)
    }

    private func point(_ text: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
            Image(systemName: "checkmark")
                .font(.caption.weight(.bold))
                .foregroundStyle(.brand)
                .accessibilityHidden(true)
            Text(text).caleyFont(.label).foregroundStyle(.ink2)
                .fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .combine)
    }

    // MARK: Form

    private var formCard: some View {
        Surface {
            SurfaceSection(padding: 20) {
                VStack(alignment: .leading, spacing: 16) {
                    VStack(alignment: .leading, spacing: 6) {
                        FieldLabel("Email").accessibilityHidden(true)
                        TextField("Email", text: $email, prompt: Text("name@example.com").foregroundStyle(.ink3))
                            .textContentType(.username)
                            .keyboardType(.emailAddress)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                            .focused($focus, equals: .email)
                            .submitLabel(.next)
                            .onSubmit { focus = .password }
                            .fieldStyle(focused: focus == .email, error: error != nil)
                    }
                    VStack(alignment: .leading, spacing: 6) {
                        HStack(alignment: .firstTextBaseline) {
                            FieldLabel("Password").accessibilityHidden(true)
                            Spacer(minLength: 8)
                            Link("Forgot password?", destination: Config.baseURL.appending(path: "auth/forgot-password"))
                                .caleyFont(.caption, weight: .medium)
                                .foregroundStyle(.brand)
                                .frame(minHeight: 32)
                                .contentShape(Rectangle())
                        }
                        SecureField("Password", text: $password)
                            .textContentType(.password)
                            .focused($focus, equals: .password)
                            .submitLabel(.go)
                            .onSubmit(submit)
                            .fieldStyle(focused: focus == .password, error: error != nil)
                    }

                    if let error {
                        Text(error)
                            .caleyFont(.label)
                            .foregroundStyle(.destructive)
                            .fixedSize(horizontal: false, vertical: true)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .transition(.opacity)
                            .accessibilityIdentifier("sign-in-error")
                    }

                    Button(action: submit) {
                        HStack(spacing: 8) {
                            if busy { ProgressView().tint(.onBrand) }
                            Text(busy ? "Signing in…" : "Sign in")
                        }
                    }
                    .buttonStyle(CaleyButtonStyle(.primary, size: .large, fullWidth: true))
                    .disabled(!canSubmit)
                    .padding(.top, 4)
                    .id(Self.submitID)
                }
            }
            SurfaceDivider()
            SurfaceSection(tone: .sub, padding: EdgeInsets(top: 4, leading: 16, bottom: 4, trailing: 16)) {
                Button { showingSignUp = true } label: {
                    Text("New to Caley? ").foregroundStyle(.ink2)
                        + Text("Create an account").foregroundStyle(.brand).fontWeight(.semibold)
                }
                .font(.caley(.label))
                .frame(maxWidth: .infinity, minHeight: 44)
                .accessibilityIdentifier("create-account")
            }
        }
        .offset(y: cardIn ? 0 : 16)
        .opacity(cardIn ? 1 : 0)
    }

    private var canSubmit: Bool { !busy && !email.isEmpty && !password.isEmpty }

    private func submit() {
        guard canSubmit else { return }
        busy = true
        withAnimation(.easeOut(duration: 0.2)) { error = nil }
        focus = nil
        Task {
            defer { busy = false }
            do {
                try await auth.signIn(email: email.trimmingCharacters(in: .whitespaces), password: password)
            } catch {
                let message = (error as? APIError)?.errorDescription ?? error.localizedDescription
                withAnimation(.easeOut(duration: 0.2)) { self.error = message }
            }
        }
    }
}

extension View {
    /// A field of the sign-in and sign-up screens: the design's field, its edge in the accent while
    /// it has focus
    func fieldStyle(focused: Bool, error: Bool = false) -> some View {
        caleyField(error: error)
            .overlay {
                if focused && !error {
                    RoundedRectangle(cornerRadius: Theme.Radius.control, style: .continuous)
                        .strokeBorder(Color.brand, lineWidth: 1.5)
                }
            }
    }
}
