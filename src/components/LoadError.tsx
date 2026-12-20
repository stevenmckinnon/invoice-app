"use client";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

interface LoadErrorProps {
  title: string;
  detail?: string;
  onRetry: () => void;
  /** True while the retry is in flight */
  retrying?: boolean;
}

/**
 * A query that failed, as opposed to one that came back empty: says so and
 * offers Retry, so a network blip never reads as "you have nothing".
 */
export const LoadError = ({
  title,
  detail,
  onRetry,
  retrying,
}: LoadErrorProps) => (
  <div
    role="alert"
    className="flex flex-col items-center px-4 py-10 text-center"
  >
    <h2 className="text-heading">{title}</h2>
    {detail && (
      <p className="text-foreground-2 mt-1 max-w-[34ch] text-sm text-pretty">
        {detail}
      </p>
    )}
    <Button
      variant="outline"
      className="mt-4"
      onClick={onRetry}
      disabled={retrying}
    >
      {retrying && <Spinner />}
      Retry
    </Button>
  </div>
);
