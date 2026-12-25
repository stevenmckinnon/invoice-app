"use client";

import { useTheme } from "next-themes";
import { Toaster as Sonner, ToasterProps } from "sonner";

/**
 * Toasts are inverted: an ink panel on the light canvas, a light one on the
 * dark canvas, so they read as something passing over the page. The icon
 * colours are per theme because the inverted panel flips which green holds
 * contrast (4.9:1 and 9.9:1).
 */
const Toaster = ({ ...props }: ToasterProps) => {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  return (
    <Sonner
      // The panel colours come from the variables below, not from this
      theme={isDark ? "dark" : "light"}
      className="toaster group"
      style={
        {
          "--normal-bg": "var(--foreground)",
          "--normal-text": "var(--background)",
          "--normal-border": "transparent",
          "--border-radius": "10px",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "shadow-float! font-sans! text-sm!",
          // Sonner colours this line for a panel that isn't inverted
          description: "text-background! opacity-80!",
          success: isDark
            ? "[&_[data-icon]]:text-[oklch(0.5_0.115_152)]!"
            : "[&_[data-icon]]:text-[oklch(0.8_0.13_152)]!",
          error: isDark
            ? "[&_[data-icon]]:text-[oklch(0.52_0.175_27)]!"
            : "[&_[data-icon]]:text-[oklch(0.74_0.15_27)]!",
          actionButton:
            "bg-background/15! text-background! font-semibold! rounded-md!",
          cancelButton: "bg-transparent! text-background/80!",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
