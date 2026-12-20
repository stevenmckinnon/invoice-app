"use client";

import { useEffect, useState } from "react";

import {
  Alert01Icon,
  Clock01Icon,
  Copy01Icon,
  Refresh01Icon,
  Tick01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { isTextUIPart, type ToolUIPart, type UIMessage } from "ai";

import { AssistantDataNotice } from "@/components/ai/AssistantDataNotice";
import { useChatSession } from "@/components/ai/ChatProvider";
import {
  EditorEditCard,
  isEditorEditPart,
} from "@/components/ai/EditorEditCard";
import {
  InvoiceToolProgress,
  isInvoiceToolPart,
} from "@/components/ai/InvoiceToolProgress";
import {
  isPencilToolPart,
  PencilToolCard,
} from "@/components/ai/PencilToolCard";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import {
  Message,
  MessageAction,
  MessageActions,
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import {
  Tool,
  ToolContent,
  ToolHeader,
  ToolInput,
  ToolOutput,
} from "@/components/ai-elements/tool";
import { Button } from "@/components/ui/button";
import { MessageScrollerItem } from "@/components/ui/message-scroller";
import { cn } from "@/lib/utils";

const SUGGESTIONS = [
  "Create an invoice",
  "What's my revenue this month?",
  "How many invoices are outstanding?",
  "Show me my top clients by revenue",
];

// Cycled in order, not at random — a label that jumps around reads as jitter
const THINKING_MESSAGES = [
  "Thinking…",
  "Checking your invoices…",
  "Reading the ledger…",
  "Doing the maths…",
];

/** The refusals /api/chat explains in its own words: none of them is a fault */
const NOTICE_ERRORS = new Set([
  "rate_limited",
  "assistant_budget",
  "assistant_paused",
]);

/**
 * The chat transport turns a failed response's body into the error message,
 * so a 429 (too many requests, or the assistant's daily or monthly budget
 * spent) or a 503 (the assistant paused) arrives as its JSON, with a
 * `message` to show as it is. Anything else is a real fault.
 */
const getNoticeMessage = (error: Error | undefined): string | null => {
  if (!error) return null;
  try {
    const body = JSON.parse(error.message);
    return NOTICE_ERRORS.has(body?.error) && typeof body.message === "string"
      ? body.message
      : null;
  } catch {
    return null;
  }
};

/** A 413 from /api/chat: the conversation is over the server's limit */
const isTooLong = (error: Error | undefined): boolean => {
  if (!error) return false;
  try {
    return JSON.parse(error.message)?.error === "too_long";
  } catch {
    return false;
  }
};

const TOO_LONG_NOTICE =
  "This conversation is too long to send. Start a new chat.";

const getMessageText = (message: UIMessage): string =>
  message.parts
    .filter(isTextUIPart)
    .map((p) => p.text)
    .join("");

/** The model declined the request (a refusal), per the route's metadata */
const wasDeclined = (message: UIMessage): boolean =>
  (message.metadata as { finishReason?: string } | undefined)?.finishReason ===
  "content-filter";

/** Mounts fresh for each pending turn, so the cycle always starts at the top */
const ThinkingIndicator = () => {
  // Elapsed tenths of a second; the label advances every 25 of them (2.5s).
  // A ticking clock tells the user it's working, not stuck.
  const [tenths, setTenths] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const interval = setInterval(
      () => setTenths(Math.floor((performance.now() - start) / 100)),
      100,
    );
    return () => clearInterval(interval);
  }, []);

  const index = Math.floor(tenths / 25) % THINKING_MESSAGES.length;

  return (
    <div className="flex items-baseline gap-2">
      <Shimmer className="text-muted-foreground text-[0.9375rem]">
        {THINKING_MESSAGES[index]}
      </Shimmer>
      <span
        className="text-muted-foreground text-caption tabular-nums"
        aria-hidden
      >
        {(tenths / 10).toFixed(1)}s
      </span>
    </div>
  );
};

/**
 * Assistant turn. No avatar chip: the alternating alignment and the blue user
 * bubble already carry who is speaking, and a tinted icon badge on every turn
 * is the decorative-chip pattern the rest of the app avoids.
 */
const AssistantRow = ({ children }: { children: React.ReactNode }) => (
  <Message from="assistant" className="min-w-0">
    {children}
  </Message>
);

/** Copy / retry, revealed on hover — always visible on the turn being acted on */
const AssistantActions = ({
  text,
  onRetry,
  alwaysVisible,
}: {
  text: string;
  onRetry?: () => void;
  alwaysVisible: boolean;
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Clipboard blocked (insecure context, denied permission) — no state change
    }
  };

  // Reset the tick without leaving a timer running if the message unmounts first
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(id);
  }, [copied]);

  return (
    <MessageActions
      className={cn(
        "-ml-1 transition-opacity",
        // Hover reveal is desktop-only; on touch there is no hover, so the
        // actions on the turn you would act on stay visible.
        alwaysVisible ? "opacity-100" : "opacity-0 group-hover:opacity-100",
      )}
    >
      <MessageAction tooltip={copied ? "Copied" : "Copy"} onClick={handleCopy}>
        {copied ? (
          <HugeiconsIcon icon={Tick01Icon} className="text-success size-3.5" />
        ) : (
          <HugeiconsIcon icon={Copy01Icon} className="size-3.5" />
        )}
      </MessageAction>
      {onRetry && (
        <MessageAction tooltip="Try again" onClick={onRetry}>
          <HugeiconsIcon icon={Refresh01Icon} className="size-3.5" />
        </MessageAction>
      )}
    </MessageActions>
  );
};

export type ChatSurfaceKind = "card" | "canvas";

// On the canvas the composer is the one raised surface, so it takes the card
// colour and a shadow instead of a border. Doubled with dark: because the
// input group's own dark:bg-input/30 ties on specificity otherwise.
const canvasComposer =
  "[&_[data-slot=input-group]]:bg-card dark:[&_[data-slot=input-group]]:bg-card [&_[data-slot=input-group]]:rounded-surface [&_[data-slot=input-group]]:border-transparent dark:[&_[data-slot=input-group]]:border-transparent [&_[data-slot=input-group]]:shadow-surface";

/** Reading size for the conversation: 15px, a calm line height, and a line
    length that stops well short of the column on a wide screen */
const PROSE = "text-[0.9375rem] leading-[1.6]";

/** A tool card's surface: raised on the canvas, a quiet band in a card */
const toolCard = (onCanvas: boolean) =>
  onCanvas ? "bg-card shadow-surface" : "bg-surface-sub";

export const ChatContent = ({
  className,
  surface = "card",
}: {
  className?: string;
  /**
   * "card" when the chat sits on its own white surface (the drawer);
   * "canvas" when it sits straight on the page background (/chat), where
   * a card around it would be one layer too many.
   */
  surface?: ChatSurfaceKind;
}) => {
  const onCanvas = surface === "canvas";
  const {
    messages,
    sendMessage,
    status,
    stop,
    mounted,
    isGenerating,
    error,
    clearError,
    regenerate,
  } = useChatSession();

  const handleSubmit = ({ text }: { text: string }) => {
    if (!text.trim()) return;
    if (error) clearError();
    sendMessage({ text });
  };

  const handleRetry = () => {
    if (error) clearError();
    regenerate();
  };

  // None of these is a fault, so each is a plain notice rather than an error
  const noticeMessage =
    getNoticeMessage(error) ?? (isTooLong(error) ? TOO_LONG_NOTICE : null);

  const visibleMessages = messages.filter(
    (m) => m.role === "user" || m.role === "assistant",
  );

  // The last assistant turn has produced nothing renderable yet — either no
  // parts at all, or a tool call still running with no text alongside it
  const lastMessage = visibleMessages.at(-1);
  const awaitingFirstOutput =
    isGenerating &&
    (lastMessage?.role === "user" ||
      (lastMessage?.role === "assistant" &&
        !lastMessage.parts.some((p) => p.type === "text" && p.text)));

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", className)}>
      <Conversation className="flex-1">
        <ConversationContent
          className={cn(onCanvas && "mx-auto w-full max-w-3xl")}
        >
          {mounted && visibleMessages.length === 0 ? (
            <div className="flex flex-col gap-4 pt-2">
              <p className={cn("text-foreground-2 max-w-[60ch]", PROSE)}>
                I can create invoices, check your revenue, and answer questions
                about your account. What do you need?
              </p>
              {/* Wrapped, not a sideways scroller: in the drawer two of the
                  four ran off the edge with no sign they were there */}
              <Suggestions className="w-full flex-wrap">
                {SUGGESTIONS.map((s) => (
                  <Suggestion
                    key={s}
                    suggestion={s}
                    onClick={(text) => sendMessage({ text })}
                    className={cn(
                      "rounded-control h-auto min-h-9 py-1.5 font-normal whitespace-normal max-md:min-h-11",
                      onCanvas &&
                        "bg-card dark:bg-card shadow-control border-transparent dark:border-transparent",
                    )}
                  />
                ))}
              </Suggestions>
              <AssistantDataNotice />
            </div>
          ) : (
            visibleMessages.map((message, messageIndex) =>
              message.role === "assistant" ? (
                <MessageScrollerItem key={message.id} messageId={message.id}>
                  <AssistantRow>
                    {message.parts.map((part, i) => {
                      if (part.type === "text") {
                        if (!part.text) return null;
                        return (
                          <MessageContent
                            key={i}
                            className={cn("max-w-[68ch]", PROSE)}
                          >
                            <MessageResponse>{part.text}</MessageResponse>
                          </MessageContent>
                        );
                      }
                      if (part.type.startsWith("tool-")) {
                        const toolPart = part as ToolUIPart;
                        if (isEditorEditPart(toolPart)) {
                          return (
                            <EditorEditCard
                              key={i}
                              part={toolPart}
                              className={toolCard(onCanvas)}
                            />
                          );
                        }
                        // A lookup, not something to show: the thinking
                        // indicator covers the wait, and the reply gives the
                        // figures in its own words
                        if (
                          toolPart.type === "tool-invoiceTotals" ||
                          toolPart.type === "tool-listPencils"
                        )
                          return null;
                        if (isPencilToolPart(toolPart)) {
                          return (
                            <PencilToolCard
                              key={i}
                              part={toolPart}
                              className={toolCard(onCanvas)}
                            />
                          );
                        }
                        if (isInvoiceToolPart(toolPart)) {
                          return (
                            <InvoiceToolProgress
                              key={i}
                              part={toolPart}
                              live={
                                isGenerating &&
                                messageIndex === visibleMessages.length - 1
                              }
                              className={toolCard(onCanvas)}
                            />
                          );
                        }
                        return (
                          <Tool key={i}>
                            <ToolHeader
                              type={toolPart.type}
                              state={toolPart.state}
                            />
                            <ToolContent>
                              <ToolInput input={toolPart.input} />
                              <ToolOutput
                                output={toolPart.output}
                                errorText={toolPart.errorText}
                              />
                            </ToolContent>
                          </Tool>
                        );
                      }
                      return null;
                    })}
                    {!isGenerating &&
                      !getMessageText(message) &&
                      wasDeclined(message) && (
                        <MessageContent>
                          <p className={cn("text-muted-foreground", PROSE)}>
                            The assistant couldn&apos;t help with that request.
                            Try rephrasing it.
                          </p>
                        </MessageContent>
                      )}
                    {/* Streaming text is incomplete and not worth copying, and
                      retrying mid-stream would abandon output still arriving */}
                    {!isGenerating && getMessageText(message) && (
                      <AssistantActions
                        text={getMessageText(message)}
                        alwaysVisible={
                          messageIndex === visibleMessages.length - 1
                        }
                        onRetry={
                          messageIndex === visibleMessages.length - 1
                            ? handleRetry
                            : undefined
                        }
                      />
                    )}
                  </AssistantRow>
                </MessageScrollerItem>
              ) : (
                <MessageScrollerItem
                  key={message.id}
                  messageId={message.id}
                  scrollAnchor
                >
                  <Message from="user">
                    <MessageContent
                      className={cn(
                        "group-[.is-user]:rounded-panel max-w-[60ch] group-[.is-user]:py-2.5",
                        PROSE,
                      )}
                    >
                      <span>{getMessageText(message)}</span>
                    </MessageContent>
                  </Message>
                </MessageScrollerItem>
              ),
            )
          )}

          {awaitingFirstOutput && (
            <AssistantRow>
              <MessageContent>
                <ThinkingIndicator />
              </MessageContent>
            </AssistantRow>
          )}

          {/* Without this the request just vanishes: the thinking indicator
              stops and nothing replaces it, leaving the user staring at their
              own message with no idea whether it is still working. */}
          {error &&
            (noticeMessage ? (
              // Not a fault, so not red, and no retry button — retrying is
              // exactly what won't work until the window resets
              <div
                role="status"
                className="bg-surface-sub text-foreground-2 rounded-panel flex items-start gap-2.5 px-4 py-3 text-sm shadow-[0_0_0_1px_var(--border)]"
              >
                <HugeiconsIcon
                  icon={Clock01Icon}
                  className="mt-0.5 size-4 shrink-0"
                />
                <p className="min-w-0">{noticeMessage}</p>
              </div>
            ) : (
              <div
                role="alert"
                className="bg-destructive-tint rounded-panel flex flex-col gap-2.5 px-4 py-3"
              >
                <div className="text-destructive flex items-start gap-2 text-sm">
                  <HugeiconsIcon
                    icon={Alert01Icon}
                    className="mt-0.5 size-4 shrink-0"
                  />
                  <p className="min-w-0">
                    Something went wrong reaching the assistant. Your message
                    wasn&apos;t lost, so you can try again.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleRetry}
                  className="self-start"
                >
                  <HugeiconsIcon icon={Refresh01Icon} className="size-3.5" />
                  Try again
                </Button>
              </div>
            ))}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      {/* In a card, separated from the conversation by a lift rather than a
          hairline. On the canvas the composer floats on its own shadow. */}
      <div
        className={cn(
          "shrink-0 px-4 pt-2 pb-4",
          onCanvas
            ? "mx-auto w-full max-w-3xl md:pb-6"
            : "shadow-[0_-8px_16px_-12px_var(--shadow-color)]",
        )}
      >
        <PromptInput
          onSubmit={handleSubmit}
          className={cn(onCanvas && canvasComposer)}
        >
          <PromptInputTextarea
            placeholder="Ask anything about your invoices…"
            aria-label="Ask the assistant"
            // 16px at every breakpoint — below 16px iOS/iPadOS Safari zooms
            // the whole page when the input is focused
            className="font-sans text-base shadow-none focus-visible:shadow-none md:text-base"
          />
          <PromptInputFooter>
            {messages.length === 0 && (
              <span className="text-muted-foreground text-caption hidden md:inline">
                Shift+Enter for new line
              </span>
            )}
            <PromptInputSubmit
              status={status}
              onStop={stop}
              className="ml-auto"
            />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
};
