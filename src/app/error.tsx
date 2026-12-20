"use client";

import { useEffect } from "react";

import * as Sentry from "@sentry/nextjs";
import Link from "next/link";

import { Button } from "@/components/ui/button";

/** Server errors arrive with a digest that matches the server's log */
const errorDigest = (error: unknown) =>
  error instanceof Error &&
  "digest" in error &&
  typeof error.digest === "string"
    ? error.digest
    : null;

export default function Error({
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
    console.error("Application error:", error);
  }, [error]);

  const digest = errorDigest(error);

  return (
    <div className="flex items-center justify-center px-4 pt-20 pb-16 sm:px-6 sm:pt-28">
      <div
        role="alert"
        className="bg-card rounded-surface shadow-surface w-full max-w-md p-6 sm:p-8"
      >
        <h1 className="text-title">This page didn&apos;t load</h1>
        <p className="text-foreground-2 mt-2 text-sm text-pretty">
          Something went wrong while it was loading. Trying again usually sorts
          it.
        </p>

        {digest && (
          <p className="text-muted-foreground mt-3 font-mono text-[0.75rem]">
            Error ID: {digest}
          </p>
        )}

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Button className="max-sm:h-11" onClick={() => retry()}>
            Try again
          </Button>
          <Button
            variant="outline"
            className="max-sm:h-11"
            nativeButton={false}
            render={<Link href="/">Go to the home page</Link>}
          />
        </div>
      </div>
    </div>
  );
}
