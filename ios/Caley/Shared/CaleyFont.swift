import SwiftUI
import UIKit

/// Instrument Sans (SIL OFL, `Fonts/InstrumentSans.ttf`, one variable font with weight 400–700 and
/// width 75–100 axes), as the app's semantic type styles. Every style scales with Dynamic Type:
/// its size is the size at the default text setting, scaled by `UIFontMetrics` for the matching
/// system text style.
///
///     Text("Days billed and revenue").caleyFont(.heading)
///     Text(total).caleyFont(.figure, figures: true)          // narrowed tabular figures
///     Text("Paid").font(.caley(.label, weight: .medium))     // a `Font` value, no width axis
///
/// The font is registered by `UIAppFonts` in both Info.plists (the app's and the widget's). If it
/// ever fails to load, every style falls back to the system font at the same size.
enum CaleyTextStyle: CaseIterable {
    /// The one big figure on a screen: 40, semibold
    case hero
    /// Stat figures and totals: 22, semibold
    case figure
    /// A screen's own title drawn in the content: 28, semibold
    case title
    /// A section heading: 17, semibold
    case heading
    /// Body text: 16
    case body
    /// Labels, rows: 14
    case label
    /// Meta lines: 12
    case caption
    /// Tags and tiny notes: 11
    case micro

    /// The size at the default text setting
    var size: CGFloat {
        switch self {
        case .hero: 40
        case .figure: 22
        case .title: 28
        case .heading: 17
        case .body: 16
        case .label: 14
        case .caption: 12
        case .micro: 11
        }
    }

    /// The system style it scales with
    var textStyle: UIFont.TextStyle {
        switch self {
        case .hero: .largeTitle
        case .figure: .title2
        case .title: .title1
        case .heading: .headline
        case .body: .body
        case .label: .subheadline
        case .caption: .caption1
        case .micro: .caption2
        }
    }

    var swiftUIStyle: Font.TextStyle {
        switch self {
        case .hero: .largeTitle
        case .figure: .title2
        case .title: .title
        case .heading: .headline
        case .body: .body
        case .label: .subheadline
        case .caption: .caption
        case .micro: .caption2
        }
    }

    var defaultWeight: CaleyWeight {
        switch self {
        case .hero, .figure, .title, .heading: .semibold
        default: .regular
        }
    }

    /// The width figures take in this style: 82 hero, 85 figure, 92 elsewhere (the web's
    /// `figures-hero`, `figures-figure` and `figures`)
    var figureWidth: CGFloat {
        switch self {
        case .hero: 82
        case .figure: 85
        default: 92
        }
    }
}

/// The variable font's weights, as the web uses them
enum CaleyWeight: CGFloat {
    case regular = 420
    case medium = 520
    case semibold = 610
    case bold = 700

    /// The nearest named instance, for `Font.custom` (which can't set an axis)
    var instanceName: String {
        switch self {
        case .regular: "InstrumentSans-Regular"
        case .medium: "InstrumentSans-Regular_Medium"
        case .semibold: "InstrumentSans-Regular_SemiBold"
        case .bold: "InstrumentSans-Regular_Bold"
        }
    }
}

enum CaleyFont {
    static let postScriptName = "InstrumentSans-Regular"
    private static let widthAxis = 0x7764_7468 // 'wdth'
    private static let weightAxis = 0x7767_6874 // 'wght'

    /// A UIKit font at an exact size. `width` 75–100 narrows it; `tabular` gives every digit the
    /// same advance so columns of money line up.
    static func uiFont(size: CGFloat, weight: CaleyWeight = .regular, width: CGFloat = 100, tabular: Bool = false) -> UIFont {
        var attributes: [UIFontDescriptor.AttributeName: Any] = [
            .name: postScriptName,
            UIFontDescriptor.AttributeName(rawValue: kCTFontVariationAttribute as String): [
                NSNumber(value: widthAxis): NSNumber(value: Double(width)),
                NSNumber(value: weightAxis): NSNumber(value: Double(weight.rawValue)),
            ],
        ]
        if tabular {
            attributes[.featureSettings] = [[
                UIFontDescriptor.FeatureKey.type: kNumberSpacingType,
                UIFontDescriptor.FeatureKey.selector: kMonospacedNumbersSelector,
            ]]
        }
        let font = UIFont(descriptor: UIFontDescriptor(fontAttributes: attributes), size: size)
        guard font.fontName.hasPrefix("InstrumentSans") else {
            // Not registered (a target missing `UIAppFonts`): the system font, not Helvetica
            let system = UIFont.systemFont(ofSize: size, weight: weight.systemWeight)
            guard let features = attributes[.featureSettings] else { return system }
            return UIFont(descriptor: system.fontDescriptor.addingAttributes([.featureSettings: features]), size: size)
        }
        return font
    }

    /// A style's font at a Dynamic Type size
    /// `figureWidth` overrides the style's own figure width.
    static func uiFont(_ style: CaleyTextStyle, weight: CaleyWeight? = nil, figures: Bool = false,
                       figureWidth: CGFloat? = nil, sizeCategory: UIContentSizeCategory) -> UIFont {
        let traits = UITraitCollection(preferredContentSizeCategory: sizeCategory)
        let size = UIFontMetrics(forTextStyle: style.textStyle).scaledValue(for: style.size, compatibleWith: traits)
        return uiFont(size: size, weight: weight ?? style.defaultWeight,
                      width: figures ? (figureWidth ?? style.figureWidth) : 100, tabular: figures)
    }

    /// A style's font for SwiftUI at a Dynamic Type size. `.caleyFont(_:)` reads the size from the
    /// environment for you; call this only when building a `Font` for part of a `Text`.
    static func font(_ style: CaleyTextStyle, weight: CaleyWeight? = nil, figures: Bool = false,
                     figureWidth: CGFloat? = nil, dynamicTypeSize: DynamicTypeSize) -> Font {
        Font(uiFont(style, weight: weight, figures: figures, figureWidth: figureWidth,
                    sizeCategory: UIContentSizeCategory(dynamicTypeSize)) as CTFont)
    }
}

private extension CaleyWeight {
    var systemWeight: UIFont.Weight {
        switch self {
        case .regular: .regular
        case .medium: .medium
        case .semibold: .semibold
        case .bold: .bold
        }
    }
}

extension Font {
    /// A style as a plain `Font` value, scaling with Dynamic Type. No width axis: use
    /// `.caleyFont(_:figures: true)` for money and figures.
    static func caley(_ style: CaleyTextStyle, weight: CaleyWeight? = nil) -> Font {
        .custom((weight ?? style.defaultWeight).instanceName, size: style.size, relativeTo: style.swiftUIStyle)
    }
}

extension View {
    /// Sets a type style, scaled to the environment's Dynamic Type size. `figures` narrows the
    /// digits to the style's figure width and makes them tabular.
    func caleyFont(_ style: CaleyTextStyle, weight: CaleyWeight? = nil, figures: Bool = false) -> some View {
        modifier(CaleyFontModifier(style: style, weight: weight, figures: figures))
    }
}

private struct CaleyFontModifier: ViewModifier {
    let style: CaleyTextStyle
    let weight: CaleyWeight?
    let figures: Bool
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize

    func body(content: Content) -> some View {
        content.font(CaleyFont.font(style, weight: weight, figures: figures, dynamicTypeSize: dynamicTypeSize))
    }
}
