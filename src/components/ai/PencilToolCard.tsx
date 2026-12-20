"use client";

import { Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";

import { Shimmer } from "@/components/ai-elements/shimmer";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

import type { ToolUIPart } from "ai";

const WORKING: Record<string, string> = {
  "tool-createPencil": "Pencilling the dates…",
  "tool-updatePencil": "Updating the pencil…",
  "tool-releasePencil": "Checking the pencil…",
};

/** The pencil tools that change the Diary; `listPencils` is a lookup */
export const isPencilToolPart = (part: ToolUIPart) => part.type in WORKING;

interface PencilOutput {
  success?: boolean;
  pencil?: {
    job?: string;
    client?: string;
    when?: string;
    rank?: string;
    clashesWith?: string[];
  };
  released?: string;
  movedUpTo1st?: string[];
}

/**
 * One line for a change to the Diary: what was pencilled or released, and a
 * clash or a promotion if there was one. A refused call, or a release still
 * waiting for a yes, shows nothing: the reply says it in words.
 */
export const PencilToolCard = ({
  part,
  className,
}: {
  part: ToolUIPart;
  className?: string;
}) => {
  const working =
    part.state === "input-streaming" || part.state === "input-available";
  const output =
    part.state === "output-available"
      ? (part.output as PencilOutput | undefined)
      : undefined;
  if (!working && !output?.success) return null;

  const pencil = output?.pencil;
  const heading = working
    ? WORKING[part.type]
    : output?.released
      ? `Released: ${output.released}`
      : [
          part.type === "tool-createPencil" ? "Pencilled" : "Pencil updated",
          pencil?.job,
          pencil?.when,
          pencil?.rank,
        ]
          .filter(Boolean)
          .join(" · ");
  const notes = [
    ...(pencil?.clashesWith ?? []).map((other) => `Clashes with ${other}`),
    ...(output?.movedUpTo1st ?? []).map((other) => `Now 1st: ${other}`),
  ];

  return (
    <div
      className={cn("rounded-panel px-3 py-2.5 text-sm", className)}
      aria-live="polite"
    >
      <div className="flex items-center gap-2">
        <span className="flex size-5 shrink-0 items-center justify-center">
          {working ? (
            <Spinner
              aria-hidden
              role={undefined}
              aria-label={undefined}
              className="text-primary size-4"
            />
          ) : (
            <HugeiconsIcon
              icon={Tick02Icon}
              strokeWidth={2}
              className="text-success size-4"
            />
          )}
        </span>
        <span className="min-w-0 flex-1 font-medium">
          {working ? <Shimmer as="span">{heading}</Shimmer> : heading}
        </span>
        {!working && (
          <Link
            href="/invoices/diary"
            className="text-muted-foreground hover:text-foreground text-label shrink-0 underline underline-offset-2"
          >
            Diary
          </Link>
        )}
      </div>
      {notes.length > 0 && (
        <ul className="text-muted-foreground text-label mt-1 space-y-0.5 pl-7">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
    </div>
  );
};
