import XCTest
@testable import Caley

final class AuthMessagesTests: XCTestCase {
    // MARK: Server codes

    func testAnUnverifiedEmailSaysANewLinkWasSent() {
        let text = ServerMessage.text(status: 403, code: "EMAIL_NOT_VERIFIED", message: "Email not verified")
        XCTAssertEqual(text, "Check your inbox: we've sent a new link to confirm your email. Then sign in again.")
    }

    func testATakenEmailSaysToSignIn() {
        for code in ["USER_ALREADY_EXISTS", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"] {
            XCTAssertEqual(ServerMessage.text(status: 422, code: code, message: "User already exists."),
                           "There's already an account with this email. Sign in instead.")
        }
    }

    func testADisposableEmailIsExplained() {
        let text = ServerMessage.text(status: 400, code: "DISPOSABLE_EMAIL", message: "Please sign up with…")
        XCTAssertEqual(text, "Use an email address you'll keep. Temporary inboxes can't be used.")
    }

    func testAShortPasswordStatesTheMinimum() {
        XCTAssertEqual(ServerMessage.text(status: 400, code: "PASSWORD_TOO_SHORT", message: "Password too short"),
                       "Use a password of at least 8 characters.")
    }

    func testTooManyRequestsIsPlain() {
        XCTAssertEqual(ServerMessage.text(status: 429, code: nil, message: "Too many requests. Please try again later."),
                       "Too many attempts. Try again in a minute.")
        XCTAssertEqual(ServerMessage.text(status: 429, code: "SIGNUP_RATE_LIMITED", message: nil),
                       "Too many accounts have been made from this connection. Try again later.")
    }

    func testWrongCredentialsAreTheUsualSentence() {
        XCTAssertEqual(ServerMessage.text(status: 401, code: "INVALID_EMAIL_OR_PASSWORD", message: nil),
                       "Email or password is incorrect.")
    }

    func testAnUnknownCodeKeepsTheServersMessage() {
        XCTAssertEqual(ServerMessage.text(status: 400, code: nil, message: "Client name is required"), "Client name is required")
        XCTAssertEqual(ServerMessage.text(status: 500, code: "SOMETHING_NEW", message: nil), "Request failed (500)")
    }

    func testAnOfflineErrorIsPlain() {
        let error = APIError.network(URLError(.notConnectedToInternet))
        XCTAssertEqual(error.errorDescription, "You're offline. Check your connection and try again.")
    }

    func testAnUnreadableReplyNeverShowsSwiftErrorText() {
        let text = APIError.unreadable.errorDescription ?? ""
        XCTAssertEqual(text, "This version of Caley can't read the server's reply. Update the app from the App Store.")
        XCTAssertFalse(text.contains("CodingKeys"))
    }

    // MARK: Sign-up form

    func testACompleteFormHasNoProblems() {
        XCTAssertEqual(SignUpForm.problems(firstName: "Sam", lastName: "Reid", email: "sam@caley.test", password: "longenough"), [])
    }

    func testProblemsComeInTheOrderOfTheFields() {
        XCTAssertEqual(SignUpForm.problems(firstName: " ", lastName: "", email: "sam", password: "short"),
                       [.firstName, .lastName, .email, .passwordTooShort])
    }

    func testThePasswordMinimumIsInclusive() {
        XCTAssertEqual(SignUpForm.problems(firstName: "A", lastName: "B", email: "a@b.co", password: "1234567"), [.passwordTooShort])
        XCTAssertEqual(SignUpForm.problems(firstName: "A", lastName: "B", email: "a@b.co", password: "12345678"), [])
        XCTAssertEqual(SignUpForm.problems(firstName: "A", lastName: "B", email: "a@b.co",
                                           password: String(repeating: "x", count: 129)), [.passwordTooLong])
    }

    func testEmailShapes() {
        for good in ["sam@caley.test", " sam.reid+jobs@mail.example.co.uk "] {
            XCTAssertTrue(SignUpForm.looksLikeEmail(good), good)
        }
        for bad in ["", "sam", "sam@", "@caley.test", "sam@caley", "sam@caley.", "sam reid@caley.test", "a@b@c.com", "sam@.test"] {
            XCTAssertFalse(SignUpForm.looksLikeEmail(bad), bad)
        }
    }

    func testProblemMessagesArePlainSentences() {
        XCTAssertEqual(SignUpForm.Problem.passwordTooShort.message, "Use a password of at least 8 characters.")
        XCTAssertEqual(SignUpForm.Problem.email.message, "Enter a valid email address.")
    }

    // MARK: Assistant notice

    func testTheAssistantNoticeIsForgottenOnSignOut() {
        AssistantNotice.accept()
        XCTAssertTrue(AssistantNotice.accepted)
        AssistantNotice.forget()
        XCTAssertFalse(AssistantNotice.accepted)
    }
}
