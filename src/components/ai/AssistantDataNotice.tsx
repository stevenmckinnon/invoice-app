import Link from "next/link";

/**
 * What the assistant sends to Anthropic, shown before the first message on
 * both the drawer and /chat. Keep it true to what `/api/chat` puts in front
 * of the model: the instructions carry your name, email, clients and rates,
 * invoice totals, recent invoices and finished pencils; the tools can look up
 * more invoices and pencils; the open editor's invoice rides along. Your
 * address and bank details are read only on the server, to check the profile
 * is complete and to copy them onto a draft, and are never sent.
 */
export const AssistantDataNotice = () => (
  <p className="text-muted-foreground text-caption max-w-[68ch] leading-relaxed">
    To answer you, the assistant sends what you type, your name and email, your
    clients and their rates, your invoices and pencils, and any invoice you have
    open to Claude, an AI service run by Anthropic. Your address and bank
    details are not sent.{" "}
    <Link
      href="/privacy"
      className="text-foreground underline underline-offset-4"
    >
      Privacy policy
    </Link>
  </p>
);
