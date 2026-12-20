import Foundation

/// Reads an amount or a number of hours as a person types it, for every money and hours field in the
/// client and invoice editors. A comma followed by three digits groups thousands ("1,200" is 1200);
/// a single comma followed by one or two digits, with no dot, is a decimal mark ("12,50" is 12.5).
/// Anything else that isn't a non-negative number is refused rather than guessed at, so nothing is
/// ever saved as a different amount from the one typed.
enum AmountInput: Equatable {
    /// Nothing typed: the field is blank
    case empty
    /// The amount, written the way the server reads it ("1200.50")
    case amount(String)
    /// Not an amount: say so and don't save
    case invalid

    static let message = "That isn't an amount"

    var value: Double? {
        if case .amount(let text) = self { return Double(text) }
        return nil
    }

    var isInvalid: Bool { self == .invalid }

    /// The text to send: the amount, or "" for a blank field
    var text: String {
        if case .amount(let text) = self { return text }
        return ""
    }

    static func parse(_ raw: String) -> AmountInput {
        var text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        // A leading currency symbol ("£450", "$ 450")
        if let first = text.unicodeScalars.first, first.properties.generalCategory == .currencySymbol {
            text = String(text.unicodeScalars.dropFirst()).trimmingCharacters(in: .whitespacesAndNewlines)
        }
        if text.isEmpty { return .empty }

        func matches(_ pattern: String) -> Bool { text.range(of: pattern, options: .regularExpression) != nil }

        let normalised: String
        if !text.contains(",") {
            guard matches(#"^([0-9]+(\.[0-9]*)?|\.[0-9]+)$"#) else { return .invalid }
            normalised = text
        } else if matches(#"^[0-9]{1,3}(,[0-9]{3})+(\.[0-9]+)?$"#) {
            normalised = text.replacingOccurrences(of: ",", with: "")
        } else if matches(#"^[0-9]+,[0-9]{1,2}$"#) {
            normalised = text.replacingOccurrences(of: ",", with: ".")
        } else {
            return .invalid
        }
        guard let value = Double(normalised), value.isFinite, value >= 0 else { return .invalid }
        var tidy = normalised.hasSuffix(".") ? String(normalised.dropLast()) : normalised
        if tidy.hasPrefix(".") { tidy = "0" + tidy }
        return .amount(tidy)
    }
}
