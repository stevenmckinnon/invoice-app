import SwiftUI

/// Every word of the delete-account flow, together so it can be reviewed in one place.
enum AccountDeletionCopy {
    static let title = "Delete account"
    static let explanation = "This deletes your account and everything in it: your details, clients, invoices, pencils and saved chats. It can't be undone."
    static let beforeYouGo = "If you need anything for your records, download the PDFs or your tax year export first."
    static let passwordLabel = "Password"
    static let passwordFootnote = "Enter your password to confirm it's you."
    static let button = "Delete account"
    static let confirmTitle = "Delete your account?"
    static let confirmMessage = "Your account and everything in it will be deleted for good."
    static let confirmButton = "Delete account"
    static let wrongPassword = "That password isn't right. Nothing has been deleted."
}

/// Asks for the password, then for a second, explicit yes, before the account is deleted. On success
/// the app clears everything it holds, as signing out does, and returns to the sign-in screen.
struct DeleteAccountView: View {
    @Environment(AuthStore.self) private var auth
    @State private var password = ""
    @State private var confirming = false
    @State private var deleting = false
    @State private var error: String?
    @FocusState private var passwordFocused: Bool

    var body: some View {
        ScrollView {
            VStack(spacing: 12) {
                Surface {
                    SurfaceSection {
                        VStack(alignment: .leading, spacing: 10) {
                            Text(AccountDeletionCopy.explanation).foregroundStyle(.ink)
                            Text(AccountDeletionCopy.beforeYouGo).foregroundStyle(.ink2)
                        }
                        .caleyFont(.body)
                        .fixedSize(horizontal: false, vertical: true)
                    }
                    SurfaceDivider()
                    SurfaceSection {
                        VStack(alignment: .leading, spacing: 6) {
                            FieldLabel(AccountDeletionCopy.passwordLabel)
                            SecureField("", text: $password)
                                .textContentType(.password)
                                .focused($passwordFocused)
                                .submitLabel(.done)
                                .onSubmit { if canDelete { confirming = true } }
                                .caleyField(error: error != nil)
                                .accessibilityLabel(AccountDeletionCopy.passwordLabel)
                            if let error {
                                Text(error)
                                    .caleyFont(.label)
                                    .foregroundStyle(.destructive)
                                    .accessibilityIdentifier("delete-account-error")
                            } else {
                                Text(AccountDeletionCopy.passwordFootnote).caleyFont(.caption).foregroundStyle(.ink2)
                            }
                        }
                    }
                }
            }
            .padding(16)
        }
        .scrollDismissesKeyboard(.interactively)
        .readableScroll()
        .background(Color.canvas)
        .navigationTitle(AccountDeletionCopy.title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar(.hidden, for: .tabBar)
        .safeAreaInset(edge: .bottom) {
            Button(role: .destructive) { confirming = true } label: {
                HStack(spacing: 8) {
                    if deleting { ProgressView().tint(.onDestructive) }
                    Text(AccountDeletionCopy.button)
                }
            }
            .buttonStyle(CaleyButtonStyle(.destructive, size: .large, fullWidth: true))
            .disabled(!canDelete)
            .padding(.horizontal, 16).padding(.vertical, 10)
            .background(Color.canvas)
            .overlay(alignment: .top) { SurfaceDivider() }
        }
        .confirmationDialog(AccountDeletionCopy.confirmTitle, isPresented: $confirming, titleVisibility: .visible) {
            Button(AccountDeletionCopy.confirmButton, role: .destructive, action: delete)
            Button("Cancel", role: .cancel) {}
        } message: {
            Text(AccountDeletionCopy.confirmMessage)
        }
        .onChange(of: password) { error = nil }
    }

    private var canDelete: Bool { !deleting && !password.isEmpty }

    private func delete() {
        deleting = true
        error = nil
        passwordFocused = false
        Task {
            defer { deleting = false }
            do {
                try await auth.deleteAccount(password: password)
                Haptics.success()
            } catch APIError.unauthorized {
                auth.sessionExpired()
            } catch {
                self.error = (error as? APIError)?.errorDescription ?? error.localizedDescription
                Haptics.failure()
                passwordFocused = true
            }
        }
    }
}
