import XCTest
@testable import Caley

final class AmountInputTests: XCTestCase {
    private func value(_ text: String) -> Double? { AmountInput.parse(text).value }

    func testPlainNumbers() {
        XCTAssertEqual(value("1200"), 1200)
        XCTAssertEqual(value("450.75"), 450.75)
        XCTAssertEqual(value("0"), 0)
    }

    func testACommaBeforeThreeDigitsGroupsThousands() {
        XCTAssertEqual(value("1,200"), 1200)
        XCTAssertEqual(value("1,200.50"), 1200.5)
        XCTAssertEqual(value("12,345,678"), 12_345_678)
        XCTAssertEqual(AmountInput.parse("1,200.50").text, "1200.50")
    }

    func testALoneCommaBeforeOneOrTwoDigitsIsADecimalMark() {
        XCTAssertEqual(value("12,50"), 12.5)
        XCTAssertEqual(value("1,20"), 1.2)
        XCTAssertEqual(value("1,2"), 1.2)
        XCTAssertEqual(AmountInput.parse("12,50").text, "12.50")
    }

    func testSpacesAndALeadingCurrencySymbolAreIgnored() {
        XCTAssertEqual(value("£450"), 450)
        XCTAssertEqual(value(" 450 "), 450)
        XCTAssertEqual(value("$ 1,200"), 1200)
        XCTAssertEqual(value("€12,50"), 12.5)
    }

    func testAnythingElseIsRefused() {
        for text in ["1.2.3", "abc", "-5", "1,2000", "1,20,0", "12,5.0", "1 200", "450£", "1e3", "12,"] {
            XCTAssertEqual(AmountInput.parse(text), .invalid, text)
        }
    }

    func testBlankIsEmptyNotZero() {
        XCTAssertEqual(AmountInput.parse(""), .empty)
        XCTAssertEqual(AmountInput.parse("   "), .empty)
        XCTAssertEqual(AmountInput.parse("£"), .empty)
        XCTAssertNil(value(""))
        XCTAssertEqual(AmountInput.parse("").text, "")
    }

    func testTheTextSentIsWhatTheServerReads() {
        XCTAssertEqual(AmountInput.parse("450.").text, "450")
        XCTAssertEqual(AmountInput.parse(".5").text, "0.5")
    }
}
