import SwiftUI

/// The design language ("Ledger", approved 20 Dec 2026, the web's `src/app/globals.css`) in one place:
/// colours for light and dark, radii, spacing, and the surface's edge and shadow. Type is in
/// `CaleyFont.swift`. Shared by the app and the widgets.
///
///     Text("Paid").foregroundStyle(.ink2)
///     RoundedRectangle(cornerRadius: Theme.Radius.control).fill(.muted)
///
/// Colours are the web's OKLCH tokens converted to sRGB (OKLab → linear sRGB with Björn Ottosson's
/// matrices, then the sRGB transfer curve, clamped), so the two platforms measure the same. The
/// accent is the app's own `Color.brand`, unchanged. Contrast of every text pair is at least 4.5:1
/// in both themes, graphics at least 3:1; the figures are in CLAUDE.md's "Design system" note.
enum Theme {
    /// Corner radii, always used with `style: .continuous`
    enum Radius {
        /// Containers: a `Surface`
        static let surface: CGFloat = 14
        /// Inner panels, menus, the calendar well
        static let panel: CGFloat = 10
        /// Buttons, fields, segmented controls
        static let control: CGFloat = 8
        /// A calendar day tile
        static let tile: CGFloat = 5
        /// A day mark
        static let mark: CGFloat = 2
    }

    /// Spacing steps. Pad a surface's sections with `l` (16) on a phone.
    enum Space {
        static let xxs: CGFloat = 2
        static let xs: CGFloat = 4
        static let s: CGFloat = 8
        static let m: CGFloat = 12
        static let l: CGFloat = 16
        static let xl: CGFloat = 20
        static let xxl: CGFloat = 24
        static let xxxl: CGFloat = 32
    }

    /// The hairline width: one device pixel would vanish on a 3x screen, so a point
    static let hairline: CGFloat = 1
}

/// UIKit colours, for appearance proxies and anywhere a `UIColor` is needed. Light / dark sRGB.
enum Palette {
    static func dynamic(_ light: UInt32, _ dark: UInt32, darkAlpha: CGFloat = 1, lightAlpha: CGFloat = 1) -> UIColor {
        UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark, alpha: darkAlpha) : UIColor(hex: light, alpha: lightAlpha) }
    }

    // Surfaces
    /// Warm stone canvas; warm charcoal in dark
    static let canvas = dynamic(0xF5F2ED, 0x120F0D)
    /// A raised surface: cards, sheets, the stat band
    static let surface = dynamic(0xFEFDFC, 0x1B1916)
    /// A band inside a surface: table heads, totals, the drafts row
    static let surfaceSub = dynamic(0xF9F7F4, 0x201D1A)
    /// A recessed panel that holds tiles (the calendar well)
    static let inset = dynamic(0xF3F0EC, 0x161311)
    /// A calendar day tile
    static let tile = dynamic(0xFFFFFE, 0x272421)
    /// A pressed or hovered row
    static let hover = dynamic(0xF8F5F1, 0x23201D)
    /// A quiet fill: segmented track, skeletons, a field's background
    static let muted = dynamic(0xF0EDE9, 0x25221F)

    // Ink
    /// Text and money
    static let ink = dynamic(0x1E1814, 0xF1EFEB)
    /// Secondary text
    static let ink2 = dynamic(0x554E49, 0xC0BDB8)
    /// Meta text and placeholders
    static let ink3 = dynamic(0x706B65, 0x9E9B95)

    // Lines
    /// A hairline inside a surface
    static let hairline = dynamic(0xE6E3DF, 0x2D2926)
    /// A control's edge, a strong rule
    static let rule = dynamic(0xD5D1CC, 0x3F3B37)
    /// The surface's outer edge (ink at 8.5% / white at 7.5%)
    static let edge = UIColor { $0.userInterfaceStyle == .dark
        ? UIColor(white: 1, alpha: 0.075) : UIColor(red: 0.16, green: 0.12, blue: 0.08, alpha: 0.085) }

    // The accent (the app's brand blue, unchanged)
    static let brand = UIColor { $0.userInterfaceStyle == .dark
        ? UIColor(red: 0.30, green: 0.60, blue: 0.92, alpha: 1)
        : UIColor(red: 0.04, green: 0.38, blue: 0.70, alpha: 1) }
    /// The accent pressed: a step darker in light, a step deeper in dark
    static let brandPress = UIColor { $0.userInterfaceStyle == .dark
        ? UIColor(red: 0.24, green: 0.53, blue: 0.85, alpha: 1)
        : UIColor(red: 0.03, green: 0.32, blue: 0.61, alpha: 1) }
    /// Text on the accent: white in light, dark ink in dark (white on the bright dark-mode blue is 3:1)
    static let onBrand = dynamic(0xFDFDFD, 0x04111C)
    /// The accent as a wash: travel fill, selection (12% / 16%)
    static let brandTint = UIColor { $0.userInterfaceStyle == .dark
        ? UIColor(red: 0.30, green: 0.60, blue: 0.92, alpha: 0.16)
        : UIColor(red: 0.04, green: 0.38, blue: 0.70, alpha: 0.12) }
    /// The accent as a line: the travel mark's hatch and edge (75% / 70%, 3.7:1 and 3.5:1 on a surface)
    static let brandLine = UIColor { $0.userInterfaceStyle == .dark
        ? UIColor(red: 0.30, green: 0.60, blue: 0.92, alpha: 0.70)
        : UIColor(red: 0.04, green: 0.38, blue: 0.70, alpha: 0.75) }

    // Meaning
    static let success = dynamic(0x217541, 0x6BC987)
    static let warning = dynamic(0x984C00, 0xF89B3B)
    static let destructive = dynamic(0xB82F2B, 0xF67A6E)
    static let destructivePress = dynamic(0xA72120, 0xFF8A7E)
    static let onDestructive = dynamic(0xFCFCFC, 0x1D0C0A)
    static let destructiveTint = UIColor { $0.userInterfaceStyle == .dark
        ? UIColor(hex: 0xF67A6E, alpha: 0.12) : UIColor(hex: 0xB82F2B, alpha: 0.08) }

    // Days
    /// A dark day's mark, warm graphite
    static let dayDark = dynamic(0x3D3732, 0x706B66)
    static let onDayDark = dynamic(0xF6F5F2, 0xF6F5F2)
    /// Revenue bars
    static let bar = dynamic(0xD6D0C9, 0x403C39)
    /// The hatch of months still to come
    static let hatch = dynamic(0xDEDAD5, 0x2E2B28)
}

extension UIColor {
    convenience init(hex: UInt32, alpha: CGFloat = 1) {
        self.init(red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255,
                  blue: CGFloat(hex & 0xFF) / 255, alpha: alpha)
    }
}

/// The theme's colours by name, usable as `Color.ink` or, where a style is expected, `.ink`.
/// `canvas`, `card`, `brand` and `success` are the names the app used before the redesign.
extension ShapeStyle where Self == Color {
    static var canvas: Color { Color(Palette.canvas) }
    /// A raised surface (the old name for `surface`)
    static var card: Color { Color(Palette.surface) }
    static var surface: Color { Color(Palette.surface) }
    static var surfaceSub: Color { Color(Palette.surfaceSub) }
    static var inset: Color { Color(Palette.inset) }
    static var tile: Color { Color(Palette.tile) }
    static var hover: Color { Color(Palette.hover) }
    static var muted: Color { Color(Palette.muted) }

    static var ink: Color { Color(Palette.ink) }
    static var ink2: Color { Color(Palette.ink2) }
    static var ink3: Color { Color(Palette.ink3) }

    static var hairline: Color { Color(Palette.hairline) }
    static var rule: Color { Color(Palette.rule) }
    static var edge: Color { Color(Palette.edge) }

    static var brand: Color { Color(Palette.brand) }
    static var brandPress: Color { Color(Palette.brandPress) }
    static var onBrand: Color { Color(Palette.onBrand) }
    static var brandTint: Color { Color(Palette.brandTint) }
    static var brandLine: Color { Color(Palette.brandLine) }

    /// Paid. Deep enough to read as text on every surface in light mode
    static var success: Color { Color(Palette.success) }
    static var warning: Color { Color(Palette.warning) }
    static var destructive: Color { Color(Palette.destructive) }
    static var destructivePress: Color { Color(Palette.destructivePress) }
    static var onDestructive: Color { Color(Palette.onDestructive) }
    static var destructiveTint: Color { Color(Palette.destructiveTint) }

    static var dayWork: Color { Color(Palette.brand) }
    static var dayDark: Color { Color(Palette.dayDark) }
    static var onDayDark: Color { Color(Palette.onDayDark) }
    static var revenueBar: Color { Color(Palette.bar) }
    static var hatch: Color { Color(Palette.hatch) }
}

// MARK: Surface edge and shadow

extension View {
    /// The surface treatment on any shape: background, a hairline edge, a top highlight in light
    /// mode and a tight warm two-layer shadow. `Surface` uses it; reach for it directly only for
    /// a container that isn't a `Surface` (a floating bar, a popover-like panel).
    func surfaceStyle(radius: CGFloat = Theme.Radius.surface, fill: Color = .surface) -> some View {
        modifier(SurfaceStyle(radius: radius, fill: fill))
    }
}

private struct SurfaceStyle: ViewModifier {
    let radius: CGFloat
    let fill: Color
    @Environment(\.colorScheme) private var scheme

    func body(content: Content) -> some View {
        let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)
        let dark = scheme == .dark
        let warm = Color(red: 0.24, green: 0.16, blue: 0.08)
        content
            .clipShape(shape)
            .background {
                shape.fill(fill)
                    // Two warm layers, not neutral black: grey shadows read as grime on stone
                    .shadow(color: dark ? .black.opacity(0.30) : warm.opacity(0.05), radius: dark ? 1 : 2, y: 1)
                    .shadow(color: dark ? .black.opacity(0.45) : warm.opacity(0.09), radius: dark ? 12 : 10, y: dark ? 8 : 6)
            }
            .overlay { shape.strokeBorder(Color.edge, lineWidth: Theme.hairline) }
    }
}
