import {
  anthropic,
  type AnthropicLanguageModelOptions,
} from "@ai-sdk/anthropic";
import * as Sentry from "@sentry/nextjs";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  safeValidateUIMessages,
  streamText,
  toUIMessageStream,
  tool,
  type UIMessage,
} from "ai";
import { headers } from "next/headers";

import {
  assistantBudgetRefusal,
  recordAssistantUsage,
  tokensUsed,
} from "@/lib/assistant-budget";
import { auth } from "@/lib/auth";
import { MAX_CONVERSATION_BYTES } from "@/lib/chat-conversations";
import { prisma } from "@/lib/db";
import {
  EDIT_OPEN_INVOICE_TOOL,
  describeOpenEditor,
  editorEditSchema,
  parseEditorSnapshot,
} from "@/lib/editor-edits";
import {
  buildHoldTools,
  pencilsNeedingFollowUp,
  ukToday,
} from "@/lib/hold-tools";
import { buildInvoiceTools, isProfileComplete } from "@/lib/invoice-tools";
import { buildInvoiceTotalsTool } from "@/lib/invoice-totals-tool";
import { clientOvertimeRule } from "@/lib/overtime";
import { checkRateLimit, type RateLimitWindow } from "@/lib/rate-limit";
import { formatFy, getFyStart } from "@/lib/tax-year";
import { formatCurrency } from "@/lib/utils";

/**
 * Room for one reply: adaptive thinking, the text and a tool call or two all
 * count against it. A normal reply is a few hundred tokens; this only stops
 * a runaway step from spending without limit.
 */
const MAX_OUTPUT_TOKENS = 8000;

const TOO_LONG_MESSAGE =
  "This conversation is too long to send. Start a new chat.";

const CHAT_RATE_LIMITS: RateLimitWindow[] = [
  { name: "chat:burst", limit: 20, windowMs: 10 * 60 * 1000 },
  { name: "chat:day", limit: 200, windowMs: 24 * 60 * 60 * 1000 },
];

export const POST = async (req: Request) => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) {
    return new Response("Unauthorized", { status: 401 });
  }

  // Every request spends Anthropic credit, up to five model steps each, so
  // a signed-in account can't be left to loop it. Generous for real use: a
  // long invoice conversation is a dozen or so messages.
  const limit = await checkRateLimit(session.user.id, CHAT_RATE_LIMITS);
  if (!limit.ok) {
    const minutes = Math.ceil(limit.retryAfterSeconds / 60);
    const wait =
      minutes >= 60
        ? `in about ${Math.ceil(minutes / 60)} hour${minutes >= 120 ? "s" : ""}`
        : `in ${minutes} minute${minutes !== 1 ? "s" : ""}`;
    return Response.json(
      {
        error: "rate_limited",
        message: `You've sent a lot of messages in a short time. You can carry on ${wait}.`,
        retryAfterSeconds: limit.retryAfterSeconds,
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  // The spend ceiling: tokens already used today, this month and by everyone
  // this month (assistant-budget.ts). Checked before the model is called.
  const overBudget = await assistantBudgetRefusal(session.user.id);
  if (overBudget) return overBudget;

  // The body comes from the browser or the iOS app, so check its shape before
  // touching it: a malformed one answers 400 rather than crashing the route.
  // Every request sends the whole conversation to the model, so its size is
  // capped at what a saved chat may be (512 KB). The raw body gets a little
  // more room for the open editor riding along with it.
  const raw = await req.text();
  if (Buffer.byteLength(raw) > MAX_CONVERSATION_BYTES * 2) {
    return Response.json(
      { error: "too_long", message: TOO_LONG_MESSAGE },
      { status: 413 },
    );
  }
  let body: unknown = null;
  try {
    body = JSON.parse(raw);
  } catch {
    // Answered below like any other body that isn't an object
  }
  if (typeof body !== "object" || body === null) {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }
  const rawMessages = (body as { messages?: unknown }).messages;
  if (
    Buffer.byteLength(JSON.stringify(rawMessages ?? null)) >
    MAX_CONVERSATION_BYTES
  ) {
    return Response.json(
      { error: "too_long", message: TOO_LONG_MESSAGE },
      { status: 413 },
    );
  }
  const validated = await safeValidateUIMessages({
    messages: rawMessages,
  });
  if (!validated.success) {
    return Response.json({ error: "invalid_messages" }, { status: 400 });
  }
  const sent: UIMessage[] = validated.data;
  // The invoice editor on screen, when the web chat is open beside it. Only
  // then is the model offered the tool that works it.
  const editor = parseEditorSnapshot((body as { editor?: unknown }).editor);
  // Without an editor the tool isn't offered, so earlier calls to it (a chat
  // reopened elsewhere, or on iOS) go too: each part holds both the call and
  // its answer, so dropping it leaves no call unanswered
  const messages = editor
    ? sent
    : sent.map((message) => ({
        ...message,
        parts: message.parts.filter(
          (part) => part.type !== `tool-${EDIT_OPEN_INVOICE_TOOL}`,
        ),
      }));
  const userId = session.user.id;

  const today = ukToday();

  const [user, clients, invoices, totalsByStatus, wrapUps] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        fullName: true,
        name: true,
        email: true,
        currency: true,
        addressLine1: true,
        addressLine2: true,
        city: true,
        state: true,
        postalCode: true,
        country: true,
        iban: true,
        swiftBic: true,
        accountNumber: true,
        sortCode: true,
        bankAddress: true,
      },
    }),
    prisma.client.findMany({
      where: { userId },
      select: {
        id: true,
        name: true,
        addressLine1: true,
        addressLine2: true,
        city: true,
        state: true,
        postalCode: true,
        country: true,
        attentionTo: true,
        dayRate: true,
        perDiemWork: true,
        perDiemTravel: true,
        overtimeTierHours: true,
        overtimeFirstRate: true,
        overtimeAfterRate: true,
      },
    }),
    prisma.invoice.findMany({
      where: { userId },
      select: {
        invoiceNumber: true,
        showName: true,
        clientName: true,
        totalAmount: true,
        currency: true,
        status: true,
        invoiceDate: true,
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    // Totals come from the database, not from the recent list above —
    // summing a capped list reported "total revenue" for only the latest
    // invoices once a user had more than the cap.
    prisma.invoice.groupBy({
      by: ["currency", "status"],
      // A voided invoice was replaced, so counting it would count the job twice
      where: { userId, status: { not: "void" } },
      _sum: { totalAmount: true },
      _count: { _all: true },
    }),
    // Jobs whose dates have gone by and still need settling or sending, so
    // the assistant can bring them up rather than wait to be asked
    pencilsNeedingFollowUp(userId, today),
  ]);

  const currency = user?.currency ?? "GBP";
  const sym =
    currency === "GBP"
      ? "£"
      : currency === "USD"
        ? "$"
        : currency === "EUR"
          ? "€"
          : currency;

  // One amount per currency, e.g. "£14,022.50 + $1,200.00". Never a single
  // sum across currencies — that number would be meaningless.
  const formatTotals = (rows: typeof totalsByStatus) => {
    const byCurrency = new Map<string, number>();
    for (const row of rows) {
      byCurrency.set(
        row.currency,
        (byCurrency.get(row.currency) ?? 0) + Number(row._sum.totalAmount ?? 0),
      );
    }
    if (byCurrency.size === 0) return formatCurrency(0, currency);
    return [...byCurrency.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([code, amount]) => formatCurrency(amount, code))
      .join(" + ");
  };
  const countOf = (rows: typeof totalsByStatus) =>
    rows.reduce((n, row) => n + row._count._all, 0);
  const paidRows = totalsByStatus.filter((r) => r.status === "paid");
  // Outstanding = sent and not yet paid; drafts haven't been sent
  const unpaidRows = totalsByStatus.filter(
    (r) => r.status === "sent" || r.status === "overdue",
  );
  const draftRows = totalsByStatus.filter((r) => r.status === "draft");
  // Everything that has gone out; a draft hasn't, so it isn't revenue
  const issuedRows = totalsByStatus.filter((r) => r.status !== "draft");
  const statusCount = (status: string) =>
    countOf(totalsByStatus.filter((r) => r.status === status));

  const profileComplete = isProfileComplete(user);

  const fyStart = getFyStart(new Date(`${today}T00:00:00`));
  const taxYear = `${formatFy(fyStart)}, 6 April ${fyStart} to 5 April ${fyStart + 1}`;

  const clientsList =
    clients.length > 0
      ? clients
          .map((c) => {
            // Shown so the model can answer questions about a client's rates;
            // the tools price everything from the client record themselves
            const tier = clientOvertimeRule(c);
            return (
              `- ${c.name} (ID: ${c.id})` +
              (c.dayRate
                ? `, day rate: ${sym}${c.dayRate}`
                : ", NO DAY RATE SAVED") +
              (c.perDiemWork ? `, per diem work: ${sym}${c.perDiemWork}` : "") +
              (c.perDiemTravel
                ? `, per diem travel: ${sym}${c.perDiemTravel}`
                : "") +
              (tier
                ? `, overtime ${tier.firstRate} for ${tier.tierHours}h then ${tier.afterRate}`
                : ", overtime at 1.5x")
            );
          })
          .join("\n")
      : "No clients saved yet.";

  const recentInvoices =
    invoices
      .slice(0, 5)
      .map(
        (i) =>
          `- #${i.invoiceNumber}: ${i.showName}${i.clientName ? ` (${i.clientName})` : ""} — ${formatCurrency(Number(i.totalAmount), i.currency)} [${i.status}]`,
      )
      .join("\n") || "No invoices yet.";

  const systemPrompt = `You are Caley Assistant, a friendly and efficient assistant built into the Caley invoice management app. You help freelancers manage invoices, track revenue, and create new invoices through natural conversation.

## User Profile
- Name: ${user?.fullName ?? user?.name ?? "Unknown"}
- Email: ${session.user.email}
- Currency: ${currency} (${sym})
- Profile complete for invoicing: ${profileComplete ? "Yes" : "No — missing required fields (bank details: a sort code and account number or an IBAN and SWIFT; or the address). Direct the user to /profile to complete it."}

## Saved Clients
${clientsList}

## Invoice Summary (all time, not one year)
- Total invoices: ${countOf(totalsByStatus)}
- Invoiced (sent, overdue or paid): ${formatTotals(issuedRows)} (${countOf(issuedRows)} invoices)
- Paid: ${formatTotals(paidRows)} (${countOf(paidRows)} invoices)
- Outstanding: ${formatTotals(unpaidRows)} (${countOf(unpaidRows)} invoices)
- Drafts (not yet sent, so not owed): ${formatTotals(draftRows)} (${countOf(draftRows)} invoices)
- Overdue: ${statusCount("overdue")} invoices
- Amounts in different currencies are listed separately. Never add them together or convert between them.

## Recent Invoices
${recentInvoices}

## Finished jobs that need something
${
  wrapUps.length > 0
    ? wrapUps
        .map(
          (f) =>
            `- ${f.job} (${f.client}), ${f.when} (pencil ID: ${f.id}${f.invoice ? `, draft ${f.invoice.number}, invoice ID: ${f.invoice.id}` : ""}): ${f.needs}`,
        )
        .join("\n")
    : "None."
}

## Guidelines
- Be concise and friendly.
- For invoice creation, use the user's saved profile details automatically for their personal/banking info. Only ask for what's specific to this invoice: project name, date, client, and the work done.
- If a client ID matches a saved client, use that client's saved details.
- Invoices are built from the dates of the job. Call createInvoiceDraft once you have a project name, a client and the days. Don't wait for every detail — the user can edit it afterwards. Let them know the draft is saved and they can open it in the editor.
- Today's date: ${today}. The current UK tax year is ${taxYear}.
- The summary above covers all time. For any period or one client, call invoiceTotals rather than estimating. "This year" on its own means the tax year, as on the dashboard; say which period you used, and give the calendar year too if the user asks for it. To compare periods, cut both at the same point (this tax year so far against last tax year up to the same date), never a part year against a whole one.
- When correcting an existing draft, use updateInvoiceDraft with the invoice ID.
- Send one entry per date in days[]. Work out real dates from what the user says ("flew out Monday, worked Tuesday to Friday" is a travel day then four work days), using today's date for the year. A day off is simply left out.
- Day types: work (a shoot or show day), travel, dark (a paid day with no work). When the user travelled and worked on the same day, it's a work day with alsoTravel "out" (flew in) or "home" (flew home after wrap); never add a separate travel day for it.
- Overtime goes on the work day it happened, as overtimeHours. Report the hours as the user states them; never split them into rates or work out money, because the client's terms do that.
- Per diems are added automatically from the days; never list them. Expenses and fixed fees (taxis, fuel, kit hire) go in expenses[].
- Always pass clientId for a saved client, so their address and rates apply. For a client who isn't saved, pass clientName and the rates the user gives you; never guess a rate. If a saved client has no day rate, ask for it.
- When correcting a draft, updateInvoiceDraft replaces days or expenses as a whole: send the full list, not only the change.
- Pencils are dates held for a job before it's confirmed; the Diary (/invoices/diary) shows them. A 1st pencil is first refusal, a 2nd is next in line. They are never money: don't count them in any total. Use listPencils for what's held or whether dates are free, and createPencil when the user is asked to hold dates (1st unless they say 2nd). If a new pencil clashes with another hold, say with which; never release the other one on your own.
- Releasing a pencil: call releasePencil without confirmed, tell the user what it would do (including who moves up to 1st), and release only after they say yes.
- When a pencilled job is confirmed or has happened, create its invoice with createInvoiceDraft and the pencil's holdId, with the pencil's dates as work days plus whatever travel, overtime and expenses the user tells you. That confirms the pencil.
- If "Finished jobs that need something" lists any, mention them briefly in your first reply of a conversation (one line each, after answering what was asked) and offer to sort them out: ask about overtime and expenses for a finished draft, and whether a passed pencil happened. Don't repeat it later in the same conversation unless asked.
- If a tool returns an error, read it and fix the call, or ask the user for what's missing. Don't retry the same arguments.${editor ? `\n\n${describeOpenEditor(editor)}` : ""}`;

  const result = streamText({
    model: anthropic("claude-haiku-5-5"),
    instructions: systemPrompt,
    messages: await convertToModelMessages(messages),
    stopWhen: isStepCount(5),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    // Closing the chat or pressing Stop ends the reply here too, so nothing
    // keeps spending for a reader who has gone
    abortSignal: req.signal,
    // Each model step's tokens go on the budget as soon as the step ends, so
    // a reply that is stopped or disconnected still counts the steps that
    // finished. A step cut off mid-way reports no usage and isn't counted.
    onStepEnd: async (step) => {
      try {
        await recordAssistantUsage(userId, tokensUsed(step.usage));
      } catch (err) {
        console.error("Failed to record assistant usage", err);
        Sentry.captureException(err);
      }
    },
    providerOptions: {
      anthropic: {
        // Haiku 5.5 thinks by default and its thinking blocks are only valid
        // while everything sent before them is unchanged. This route rebuilds
        // the instructions every request (totals, today's date, the open
        // editor) and offers editOpenInvoice only while the editor is open,
        // so an earlier turn's thinking can go stale. drop_block makes the API
        // drop those blocks instead of possibly answering 400; the steps of
        // the current reply share one prefix, so their thinking is kept.
        thinking: {
          type: "adaptive",
          blockBinding: { prefixMismatchBehavior: "drop_block" },
        },
        // The model's default, set explicitly so it's visible and tunable.
        // Not yet measured on this route: try "low" against "medium".
        effort: "medium",
      } satisfies AnthropicLanguageModelOptions,
    },
    tools: {
      ...buildInvoiceTools({
        userId,
        email: session.user.email,
        user,
        profileComplete,
        currency,
        sym,
      }),
      ...buildInvoiceTotalsTool({ userId }),
      ...buildHoldTools({ userId }),
      // No execute: the browser applies it to the editor and sends the result
      // back, so nothing here touches the database
      ...(editor && {
        [EDIT_OPEN_INVOICE_TOOL]: tool({
          description:
            "Change the invoice in the editor the user has open: paint, repaint or clear dates, set overtime, and set the client, job name, invoice date, notes or extra expenses. Updates the screen in front of them; nothing is saved until they press the button.",
          inputSchema: editorEditSchema,
        }),
      }),
    },
  });

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      // Haiku 5.5 can decline a request (finish reason "content-filter"),
      // which ends the reply with no text. Passed on so the chat can say so
      // instead of showing nothing.
      messageMetadata: ({ part }) =>
        part.type === "finish"
          ? { finishReason: part.finishReason }
          : undefined,
    }),
  });
};
