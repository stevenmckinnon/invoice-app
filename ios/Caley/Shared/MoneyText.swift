import SwiftUI

/// An amount the design's way: always in ink, narrowed tabular figures, the pence lighter on the
/// big sizes. Formatted by `Decimal.money(_:)` exactly as everywhere else. The web's `Money.tsx`.
///
///     MoneyText(summary.invoiced, currency: "GBP", size: .hero)
///     MoneyText(invoice.totalAmount.value, currency: invoice.currencyCode)        // body
///     MoneyText(drafts, currency: code, muted: true)                               // not counted
///     MoneyText(invoice.totalAmount.value, currency: code, struck: true)           // a void invoice
///     MoneyText(owed, currency: code, size: .figure, hidden: hideAmounts)          // Face ID lock
///
/// size  .hero    40pt, width 82: the one big figure on a screen
///       .figure  22pt, width 85: stat figures, the bill total
///       .compact 17pt, width 85: figures in compact columns
///       .body    the label size (14pt), width 92 (default); `style` picks another text size
/// VoiceOver reads the plain amount ("£3,748.13"). `hidden` shows dots and is read as "Hidden",
/// for callers that already hide amounts under the Face ID lock; it decides nothing itself.
struct MoneyText: View {
    enum Size {
        /// 40pt, width 82, lighter pence: the one big figure on a screen
        case hero
        /// 22pt, width 85, lighter pence: stat figures, the bill total
        case figure
        /// 17pt, width 85, lighter pence: figures in compact columns (the phone's stat band)
        case compact
        /// The `style` text size, width 92, all ink
        case body
    }

    let amount: Decimal
    let currency: String
    var size: Size = .body
    /// The text style for `.body`; ignored by hero and figure
    var style: CaleyTextStyle = .label
    /// Meta colour, for amounts that aren't counted (drafts)
    var muted = false
    /// Struck through in the meta colour, for void invoices
    var struck = false
    /// Dots instead of the amount
    var hidden = false

    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    init(_ amount: Decimal, currency: String, size: Size = .body, style: CaleyTextStyle = .label,
         muted: Bool = false, struck: Bool = false, hidden: Bool = false) {
        self.amount = amount
        self.currency = currency
        self.size = size
        self.style = style
        self.muted = muted
        self.struck = struck
        self.hidden = hidden
    }

    private var textStyle: CaleyTextStyle {
        switch size {
        case .hero: .hero
        case .figure: .figure
        case .compact: .heading
        case .body: style
        }
    }

    /// "£14,778.13" → ("£14,778", ".13"). en-GB always uses "." for decimals.
    static func split(_ formatted: String) -> (whole: String, pence: String) {
        guard let dot = formatted.lastIndex(of: ".") else { return (formatted, "") }
        return (String(formatted[..<dot]), String(formatted[dot...]))
    }

    var body: some View {
        let formatted = amount.money(currency)
        let quiet = muted || struck
        let lighter = !quiet && size != .body
        let ink: Color = quiet ? .ink3 : .ink
        let weight: CaleyWeight = quiet ? .medium : .semibold
        let width: CGFloat? = size == .compact ? 85 : nil
        let wholeFont = CaleyFont.font(textStyle, weight: weight, figures: true, figureWidth: width, dynamicTypeSize: dynamicTypeSize)
        let penceFont = CaleyFont.font(textStyle, weight: lighter ? .medium : weight, figures: true, figureWidth: width,
                                       dynamicTypeSize: dynamicTypeSize)

        Group {
            if hidden {
                Text("••••").font(wholeFont).foregroundStyle(ink)
                    .accessibilityLabel("Hidden")
            } else {
                let (whole, pence) = Self.split(formatted)
                Text("\(Text(whole).font(wholeFont).foregroundStyle(ink))\(Text(pence).font(penceFont).foregroundStyle(lighter ? Color.ink3 : ink))")
                    .strikethrough(struck, color: .ink3)
                    .accessibilityLabel(formatted)
            }
        }
        .lineLimit(1)
        // Never "£5,57…": a figure that doesn't fit shrinks rather than losing digits
        .minimumScaleFactor(0.5)
        .fixedSize(horizontal: false, vertical: true)
    }
}
