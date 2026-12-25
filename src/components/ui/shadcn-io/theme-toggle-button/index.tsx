"use client";

import { useCallback, useEffect, useState } from "react";

import { MoonIcon, Sun01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { AnimatePresence, motion } from "motion/react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type StartPosition =
  | "center"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

export interface ThemeToggleButtonProps {
  theme?: "light" | "dark";
  showLabel?: boolean;
  start?: StartPosition;
  className?: string;
  size?: "default" | "icon" | "sm" | "lg";
  onClick?: () => void;
}

/**
 * The circle that opens from `start` as the theme changes: styles for the
 * next view transition, removed once it's over. Callers check
 * `prefers-reduced-motion` first, because these would win over globals.css.
 */
export const injectThemeAnimation = (start: StartPosition = "center") => {
  // Inject animation styles for this specific transition
  const styleId = `theme-transition-${Date.now()}`;
  const style = document.createElement("style");
  style.id = styleId;

  // Generate animation CSS
  const positions = {
    center: "center",
    "top-left": "top left",
    "top-right": "top right",
    "bottom-left": "bottom left",
    "bottom-right": "bottom right",
  };

  const cx =
    start === "center" ? "50" : start.includes("left") ? "0" : "100";
  const cy =
    start === "center" ? "50" : start.includes("top") ? "0" : "100";
  const css = `
    @supports (view-transition-name: root) {
      ::view-transition-old(root) { 
        animation: none;
      }
      ::view-transition-new(root) {
        animation: circle-blur-expand 0.5s ease-out;
        transform-origin: ${positions[start]};
        filter: blur(0);
      }
      @keyframes circle-blur-expand {
        from {
          clip-path: circle(0% at ${cx}% ${cy}%);
          filter: blur(4px);
        }
        to {
          clip-path: circle(150% at ${cx}% ${cy}%);
          filter: blur(0);
        }
      }
    }
  `;

  style.textContent = css;
  document.head.appendChild(style);

  // Clean up animation styles after transition
  setTimeout(() => {
    const styleEl = document.getElementById(styleId);
    if (styleEl) {
      styleEl.remove();
    }
  }, 3000);
};

export const ThemeToggleButton = ({
  theme = "light",
  showLabel = false,
  start = "center",
  size = "default",
  className,
  onClick,
}: ThemeToggleButtonProps) => {
  const [mounted, setMounted] = useState(false);

  // Handle hydration
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  const handleClick = useCallback(() => {
    injectThemeAnimation(start);
    // Call the onClick handler if provided
    onClick?.();
  }, [onClick, start]);

  // Don't render until mounted to prevent hydration mismatch
  if (!mounted) {
    return (
      <Button
        variant="ghost"
        size={size}
        className={cn(
          "relative overflow-hidden",
          showLabel && "gap-2",
          className,
        )}
        disabled
      >
        <HugeiconsIcon icon={Sun01Icon} className="h-4 w-4" />
        {showLabel && <span>Theme</span>}
      </Button>
    );
  }

  return (
    <Button
      variant="ghost"
      size={size}
      onClick={handleClick}
      className={cn(
        "relative overflow-hidden",
        showLabel && "gap-2",
        className,
      )}
      aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
    >
      {/* Cross-fade rather than a hard swap; initial={false} so the resting
          icon doesn't animate in on page load */}
      <span className="relative block size-[1.2rem]">
        <AnimatePresence initial={false}>
          <motion.span
            key={theme}
            initial={{ scale: 0.25, opacity: 0, filter: "blur(4px)" }}
            animate={{ scale: 1, opacity: 1, filter: "blur(0px)" }}
            exit={{ scale: 0.25, opacity: 0, filter: "blur(4px)" }}
            transition={{ type: "spring", duration: 0.3, bounce: 0 }}
            className="absolute inset-0 flex items-center justify-center"
          >
            {/* Icon shows the destination theme (what clicking does), so it
                always agrees with the aria-label above. */}
            {theme === "light" ? (
              <HugeiconsIcon icon={MoonIcon} className="size-[1.2rem]" />
            ) : (
              <HugeiconsIcon icon={Sun01Icon} className="size-[1.2rem]" />
            )}
          </motion.span>
        </AnimatePresence>
      </span>
      {showLabel && (
        // Names the destination, like the icon and the accessible name
        <span className="text-sm">
          {theme === "light" ? "Dark mode" : "Light mode"}
        </span>
      )}
    </Button>
  );
};

// Export a helper hook for using with View Transitions API
export const useThemeTransition = () => {
  const startTransition = useCallback((updateFn: () => void) => {
    if ("startViewTransition" in document) {
      (document as any).startViewTransition(updateFn);
    } else {
      updateFn();
    }
  }, []);

  return { startTransition };
};
