import Foundation

/// Plain sentences for what the server answers when something is refused. better-auth replies with
/// `{ code, message }`, and its messages ("Password too short") read like log lines, so the codes it
/// can send at sign-in and sign-up are put into words here. Anything else keeps the server's own text.
enum ServerMessage {
    /// better-auth's default minimum (the server sets no other): the sign-up screen says so up front
    static let minimumPasswordLength = 8
    static let maximumPasswordLength = 128

    static let emailNotVerified = "Check your inbox: we've sent a new link to confirm your email. Then sign in again."
    static let tooManyAttempts = "Too many attempts. Try again in a minute."
    static let wrongCredentials = "Email or password is incorrect."
    static let unreadable = "This version of Caley can't read the server's reply. Update the app from the App Store."

    /// The sentence to show for a refused request. `code` and `message` come from the JSON body,
    /// `message` being the server's `error` or `message` field.
    static func text(status: Int, code: String?, message: String?) -> String {
        switch code {
        case "EMAIL_NOT_VERIFIED":
            return emailNotVerified
        case "INVALID_EMAIL_OR_PASSWORD":
            return wrongCredentials
        case "USER_ALREADY_EXISTS", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
            return "There's already an account with this email. Sign in instead."
        case "DISPOSABLE_EMAIL":
            return "Use an email address you'll keep. Temporary inboxes can't be used."
        case "INVALID_EMAIL":
            return "Enter a valid email address."
        case "PASSWORD_TOO_SHORT":
            return "Use a password of at least \(minimumPasswordLength) characters."
        case "PASSWORD_TOO_LONG":
            return "Use a password of \(maximumPasswordLength) characters or fewer."
        case "SIGNUP_RATE_LIMITED":
            return "Too many accounts have been made from this connection. Try again later."
        case "FAILED_TO_CREATE_USER":
            return "Your account couldn't be created. Try again."
        default:
            break
        }
        if status == 429 { return tooManyAttempts }
        if let message, !message.isEmpty { return message }
        return "Request failed (\(status))"
    }
}

/// What the sign-up form checks before it asks the server, in the order the fields appear.
enum SignUpForm {
    enum Problem: Equatable {
        case firstName, lastName, email, passwordTooShort, passwordTooLong

        var message: String {
            switch self {
            case .firstName: "Add your first name."
            case .lastName: "Add your last name."
            case .email: "Enter a valid email address."
            case .passwordTooShort: "Use a password of at least \(ServerMessage.minimumPasswordLength) characters."
            case .passwordTooLong: "Use a password of \(ServerMessage.maximumPasswordLength) characters or fewer."
            }
        }
    }

    static func problems(firstName: String, lastName: String, email: String, password: String) -> [Problem] {
        var problems: [Problem] = []
        if firstName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { problems.append(.firstName) }
        if lastName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { problems.append(.lastName) }
        if !looksLikeEmail(email) { problems.append(.email) }
        if password.count < ServerMessage.minimumPasswordLength { problems.append(.passwordTooShort) }
        if password.count > ServerMessage.maximumPasswordLength { problems.append(.passwordTooLong) }
        return problems
    }

    /// Something before an @ and a dotted domain after it, with no spaces. The server has the final
    /// say; this only catches a slip before the round trip.
    static func looksLikeEmail(_ text: String) -> Bool {
        let email = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !email.contains(where: \.isWhitespace) else { return false }
        let parts = email.split(separator: "@", omittingEmptySubsequences: false)
        guard parts.count == 2, !parts[0].isEmpty else { return false }
        let labels = parts[1].split(separator: ".", omittingEmptySubsequences: false)
        return labels.count >= 2 && labels.allSatisfy { !$0.isEmpty }
    }
}
