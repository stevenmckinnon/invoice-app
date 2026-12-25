"use client";

import type { ComponentProps } from "react";

import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { cn } from "@/lib/utils";

export type ConversationProps = ComponentProps<typeof MessageScroller>;

export const Conversation = ({ className, ...props }: ConversationProps) => (
  <MessageScrollerProvider autoScroll>
    <MessageScroller
      className={cn("flex-1", className)}
      role="log"
      {...props}
    />
  </MessageScrollerProvider>
);

export type ConversationContentProps = ComponentProps<
  typeof MessageScrollerContent
>;

export const ConversationContent = ({
  className,
  ...props
}: ConversationContentProps) => (
  // touch-pan-y: vertical touch scrolls only, so they don't chain to the page
  // behind the drawer on iPad
  <MessageScrollerViewport className="touch-pan-y">
    <MessageScrollerContent className={cn("gap-8 p-4", className)} {...props} />
  </MessageScrollerViewport>
);

export type ConversationScrollButtonProps = ComponentProps<
  typeof MessageScrollerButton
>;

export const ConversationScrollButton = ({
  className,
  ...props
}: ConversationScrollButtonProps) => (
  <MessageScrollerButton
    className={cn(
      "dark:bg-background dark:hover:bg-muted rounded-full shadow-sm",
      className,
    )}
    {...props}
  />
);
