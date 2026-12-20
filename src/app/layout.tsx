import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Instrument_Sans, JetBrains_Mono } from "next/font/google";

import { ConditionalLayout } from "@/components/ConditionalLayout";
import { Providers } from "@/components/Providers";
import { Toaster } from "@/components/ui/sonner";

import type { Metadata, Viewport } from "next";

import "./globals.css";
// fonts: Instrument Sans (everything), JetBrains Mono (invoice numbers, code).
// The PDF and the social card keep Satoshi, from src/fonts/pdf.

// Self-hosted by next/font at build time, with a metric-matched fallback so
// nothing shifts when it arrives. The width axis comes too: money is set
// narrowed (font-stretch 82-92%, see the `figures` utilities in globals.css)
const instrumentSans = Instrument_Sans({
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
  variable: "--font-instrument-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
});

const getMetadataBase = () => {
  // Use NEXT_PUBLIC_APP_URL if set
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL;
  }
  // On Vercel, use VERCEL_URL (automatically available)
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  // Fallback for local development
  return "http://localhost:3000";
};

const TITLE = "Caley: invoicing for freelancers who bill by the day";
const DESCRIPTION =
  "Mark the days you worked and Caley prices them at your client's day rate, per diems, travel and dark days and overtime, then makes the PDF. Free while in beta.";

export const metadata: Metadata = {
  metadataBase: new URL(getMetadataBase()),
  title: {
    default: TITLE,
    template: "%s | Caley",
  },
  description: DESCRIPTION,
  applicationName: "Caley",
  keywords: [
    "invoicing",
    "day rate",
    "freelancer",
    "per diem",
    "overtime",
    "crew",
    "film and TV",
    "live events",
  ],
  authors: [{ name: "Steve McKinnon", url: "https://stevenmckinnon.co.uk" }],
  creator: "Steve McKinnon",
  // favicon.ico, icon0.svg and icon1.png in src/app are picked up by
  // convention; these are the extra sizes in public/
  icons: {
    icon: [{ url: "/favicon-96x96.png", sizes: "96x96", type: "image/png" }],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Caley",
    startupImage: ["/splash.png"],
  },
  other: {
    "apple-mobile-web-app-title": "Caley",
  },
  formatDetection: {
    telephone: false,
  },
  // The image comes from src/app/opengraph-image.tsx
  openGraph: {
    type: "website",
    siteName: "Caley",
    title: TITLE,
    description: DESCRIPTION,
    url: "/",
    locale: "en_GB",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  // Shrink the layout viewport when the on-screen keyboard opens so
  // bottom-pinned UI (chat input, drawer footer) stays visible on iPad/iOS
  interactiveWidget: "resizes-content",
  // No static themeColor here — ThemeColorMeta (rendered in Providers)
  // renders the single live tag once next-themes resolves the actual
  // theme. A static one here would always win over it: browsers apply the
  // first matching theme-color tag in DOM order, and a prefers-color-scheme
  // media query always matches one of the two, so it would never yield to
  // a client-rendered tag added afterward.
  viewportFit: "cover", // Enable safe area insets for notched devices
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Both font variables must land on <html>: --font-sans and --font-mono are
  // declared on :root, so a variable set on <body> is out of scope there and
  // the whole declaration falls back to the inherited family.
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${instrumentSans.variable} ${jetbrainsMono.variable}`}
      data-scroll-behavior="smooth"
    >
      <body className="font-sans antialiased">
        {/* Applies the saved rail width before first paint; without it an
            expanded rail loads collapsed and then animates open. Key and
            attribute mirror useRailExpanded. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("caley-rail-expanded")==="1")document.documentElement.dataset.rail="expanded"}catch(e){}`,
          }}
        />
        <Analytics />
        <SpeedInsights />
        <Providers>
          <ConditionalLayout>{children}</ConditionalLayout>
          <Toaster />
        </Providers>
      </body>
    </html>
  );
}
