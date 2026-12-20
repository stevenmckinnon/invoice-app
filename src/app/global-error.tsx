"use client";

import { useEffect } from "react";

import * as Sentry from "@sentry/nextjs";

// Shown when the root layout itself fails, so it replaces the whole document:
// no globals.css, fonts or theme reach it. The colours, radius and shadow are
// copied from the design tokens in globals.css (canvas, card, ink,
// foreground-2, primary), following the system's light or dark
// setting since the saved theme can't be read here.
const CSS = `
  :root { color-scheme: light dark; }
  body {
    margin: 0; min-height: 100dvh; display: grid; place-items: center;
    padding: 16px; box-sizing: border-box;
    font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
    background: oklch(0.962 0.0068 76); color: oklch(0.215 0.012 60);
  }
  main {
    width: 100%; max-width: 28rem; box-sizing: border-box; padding: 32px;
    background: oklch(0.995 0.0018 80); border-radius: 14px;
    box-shadow: 0 0 0 1px oklch(0.25 0.02 60 / 0.085),
      0 2px 5px -2px rgb(60 40 20 / 0.05), 0 10px 22px -14px rgb(60 40 20 / 0.12);
  }
  h1 { font-size: 1.625rem; line-height: 1.15; letter-spacing: -0.022em; font-weight: 600; margin: 0; }
  p { color: oklch(0.43 0.012 62); font-size: 0.875rem; line-height: 1.5; margin: 8px 0 0; }
  code { font-size: 0.75rem; color: oklch(0.53 0.011 64); }
  button {
    margin-top: 24px; font: inherit; font-size: 0.875rem; font-weight: 500; cursor: pointer;
    border: 0; border-radius: 8px; padding: 0 14px; height: 36px;
    background: oklch(0.51 0.1606 245); color: oklch(0.995 0 0);
  }
  button:hover { background: oklch(0.465 0.155 245); }
  button:focus-visible { outline: 2px solid oklch(0.51 0.1606 245); outline-offset: 2px; }
  @media (max-width: 47.5rem) { main { padding: 24px; } button { height: 44px; } }
  @media (prefers-color-scheme: dark) {
    body { background: oklch(0.172 0.0058 66); color: oklch(0.953 0.0055 82); }
    main { background: oklch(0.214 0.0066 66); box-shadow: 0 0 0 1px oklch(1 0 0 / 0.08); }
    p { color: oklch(0.8 0.008 80); }
    code { color: oklch(0.69 0.009 78); }
    button { background: oklch(0.6692 0.1607 245); color: oklch(0.17 0.03 245); }
    button:hover { background: oklch(0.72 0.15 245); }
    button:focus-visible { outline-color: oklch(0.6692 0.1607 245); }
  }
`;

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    // Sentry's options (src/lib/sentry-options.ts) strip personal data, and
    // it sends nothing outside production builds
    Sentry.captureException(error);
  }, [error]);

  const digest =
    error instanceof Error &&
    "digest" in error &&
    typeof error.digest === "string"
      ? error.digest
      : null;

  return (
    <html lang="en-GB">
      <head>
        <title>Caley didn&apos;t load</title>
        <style>{CSS}</style>
      </head>
      <body>
        <main>
          <h1>Caley didn&apos;t load</h1>
          <p>Something went wrong. Trying again usually sorts it.</p>
          {digest && (
            <p>
              <code>Error ID: {digest}</code>
            </p>
          )}
          <button type="button" onClick={() => retry()}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
