import { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Caley",
    short_name: "Caley",
    description:
      "Invoicing for freelancers who bill by the day: day rates, per diems, travel and dark days, and overtime.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    prefer_related_applications: false,
    // The light canvas, --background (warm stone)
    theme_color: "#f5f2ed",
    background_color: "#f5f2ed",
    icons: [
      {
        src: "/favicon-96x96.png",
        sizes: "96x96",
        type: "image/png",
      },
      {
        src: "/web-app-manifest-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/web-app-manifest-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/web-app-manifest-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/web-app-manifest-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    categories: ["business", "finance", "productivity"],
    shortcuts: [
      {
        name: "New invoice",
        short_name: "New",
        description: "Create a new invoice",
        url: "/invoices/new",
        icons: [{ src: "/favicon-96x96.png", sizes: "96x96" }],
      },
      {
        name: "Dashboard",
        short_name: "Dashboard",
        description: "View your dashboard",
        url: "/dashboard",
        icons: [{ src: "/favicon-96x96.png", sizes: "96x96" }],
      },
    ],
  };
}
