"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";

import { registerOpenEditor } from "@/components/ai/editor-bridge";
import { type Client, ClientSelector } from "@/components/ClientSelector";
import { CreateClientDialog } from "@/components/CreateClientDialog";
import {
  InvoicePaper,
  type PaperInvoice,
} from "@/components/invoice/InvoicePaper";
import { overtimeByDate } from "@/components/invoice/OvertimeCap";
import { Money } from "@/components/Money";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useClients } from "@/hooks/use-clients";
import type { Hold } from "@/hooks/use-holds";
import {
  type InvoiceWithRelations,
  useCreateInvoice,
  useUpdateInvoice,
} from "@/hooks/use-invoices";
import { type Profile, useProfile } from "@/hooks/use-profile";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import {
  BillingError,
  type InvoiceTerms,
  billDays,
  termsFromClient,
} from "@/lib/billing";
import { type Painted, fromStoredDays, toBillableDays } from "@/lib/day-editor";
import { toStripDays } from "@/lib/day-strip";
import {
  type DraftFields,
  FORGET_DRAFTS_EVENT,
  countedExpenses,
  draftDiffers,
  draftKey,
  moneyInput,
  parseDraft,
  serialiseDraft,
} from "@/lib/editor-draft";
import {
  type EditorFields,
  type EditorSnapshot,
  applyEditorEdits,
  snapshotDays,
} from "@/lib/editor-edits";
import { summariseInvoice } from "@/lib/invoice-summary";
import {
  type ProfileGap,
  describeGaps,
  profileGaps,
  profileName,
} from "@/lib/profile-readiness";
import { cn, formatCurrency, localDateString } from "@/lib/utils";

import { DayCalendar } from "./DayCalendar";
import { DayDetails } from "./DayDetails";
import { EditorBill } from "./EditorBill";
import {
  type EditableExpense,
  ExpensesEditor,
  newExpenseKey,
} from "./ExpensesEditor";

/** Notices at the top of the editor: a quiet panel, its edge in the shadow */
const NOTICE = "rounded-panel border-0 shadow-raised";

/** The form's working state: what the assistant can change, and the rest of
 *  what the checks read */
type Working = EditorFields & {
  invoiceNumber: string;
  expenses: EditableExpense[];
};

/** "your address and bank details": short enough for a title on a phone */
const SHORT_GAPS: Record<ProfileGap, string> = {
  name: "your name",
  address: "address",
  bank: "bank details",
};
const shortGaps = (gaps: ProfileGap[]) => {
  const parts = gaps.map((gap, i) =>
    i === 0 && gap !== "name" ? `your ${SHORT_GAPS[gap]}` : SHORT_GAPS[gap],
  );
  return parts.length <= 1
    ? parts.join("")
    : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
};

/** sessionStorage, which a private window or a full quota can refuse */
const stored = {
  get: (key: string) => {
    try {
      return window.sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string) => {
    try {
      window.sessionStorage.setItem(key, value);
    } catch {}
  },
  remove: (key: string) => {
    try {
      window.sessionStorage.removeItem(key);
    } catch {}
  },
};

const ruleLine = (terms: InvoiceTerms, currency: string) => {
  const money = (n: number) => formatCurrency(n, currency);
  const tier = terms.overtimeTier
    ? `${terms.overtimeTier.afterRate.replace("x", "×")} after ${terms.overtimeTier.tierHours}h overtime`
    : "overtime at 1.5×";
  const { bill, perDiem } = terms.travelWork;
  return [
    `${money(terms.dayRate)} a day`,
    `per diems ${money(terms.perDiem.travel)} travel, ${money(terms.perDiem.work)} work`,
    tier,
    `travel + work days bill as ${bill === "both" ? "both" : `a ${bill} day`}, ${perDiem} per diem`,
  ].join(" · ");
};

/**
 * The invoice form, built around what changes per job: the client (which
 * brings the rates), the job's name, its days and its expenses. Everything
 * else comes from the client and your profile, and the job-specific text is
 * edited in place on the live paper at the end.
 */
export const InvoiceEditorSkeleton = () => (
  <div
    className="mx-auto w-full max-w-[78rem] px-4 pt-4 md:px-6 md:pt-8 lg:px-8"
    aria-busy="true"
  >
    <Skeleton className="mb-3 hidden h-7 w-24 md:block" />
    <Skeleton className="h-7 w-48 md:h-8 md:w-56" />
    <div className="mt-5 grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_23.25rem]">
      <Skeleton className="rounded-surface h-[34rem] w-full" />
      <Skeleton className="rounded-surface hidden h-96 w-full lg:block" />
    </div>
  </div>
);

interface EditorProps {
  /** The invoice being edited; omitted for a new one */
  invoice?: InvoiceWithRelations;
  /** The issued invoice a new one replaces: its job, days and rates carry over */
  correcting?: InvoiceWithRelations;
  /** The pencil this invoice confirms: its client, job and dates (as work days) */
  fromHold?: Hold;
}

/**
 * The editor, kept in this tab's sessionStorage while it differs from what it
 * opened with, so a reload doesn't lose it. A new invoice, a correction, a
 * pencil being confirmed and each edited invoice keep their own copy. "Start
 * again" drops the copy and draws the editor afresh.
 */
export const InvoiceEditor = (props: EditorProps) => {
  const storageKey = draftKey({
    invoiceId: props.invoice?.id,
    correctsId: props.correcting?.id,
    holdId: props.fromHold?.id,
  });
  const [generation, setGeneration] = useState(0);
  return (
    <EditorBody
      key={`${storageKey}:${generation}`}
      {...props}
      storageKey={storageKey}
      onStartAgain={() => {
        stored.remove(storageKey);
        setGeneration((g) => g + 1);
      }}
    />
  );
};

const EditorBody = ({
  invoice,
  correcting,
  fromHold,
  storageKey,
  onStartAgain,
}: EditorProps & { storageKey: string; onStartAgain: () => void }) => {
  const queryClient = useQueryClient();
  const createInvoice = useCreateInvoice();
  const updateInvoice = useUpdateInvoice();
  const { data: clients = [] } = useClients();
  const { data: profile, refetch: refetchProfile } = useProfile({
    fresh: true,
  });
  const source = invoice ?? correcting;

  // What the editor opened with: the working state starts here, and leaving
  // only asks once it differs
  const [initial] = useState<DraftFields & { expenses: EditableExpense[] }>(
    () => ({
      clientId: source?.clientId ?? fromHold?.client.id ?? null,
      showName: source?.showName ?? fromHold?.showName ?? "",
      invoiceNumber: invoice?.invoiceNumber ?? "",
      // A correction keeps the original's date, so it stays in the same tax year
      invoiceDate: source
        ? String(source.invoiceDate).slice(0, 10)
        : localDateString(),
      // Undefined until edited on the paper: then it follows the client
      attentionTo: source?.attentionTo ?? undefined,
      notes: correcting
        ? [
            `Replaces invoice ${correcting.invoiceNumber}.`,
            // Correcting a correction: the client only needs the latest
            correcting.notes?.replace(/^Replaces invoice \S+\.\s*/, ""),
          ]
            .filter(Boolean)
            .join("\n\n")
        : (invoice?.notes ?? ""),
      // A confirmed pencil's dates start as work days, as Add from calendar
      // paints them on iOS; travel, dark days and overtime are added from there
      painted: source
        ? fromStoredDays(source.days)
        : new Map(
            fromHold?.dates.map((date) => [date, { type: "work" as const }]),
          ),
      expenses: (source?.customExpenseEntries ?? []).map((e) => ({
        key: newExpenseKey(),
        description: e.description,
        quantity: e.quantity,
        // Money reads as money: "38.50", not "38.5"
        unitPrice: moneyInput(String(e.unitPrice)),
      })),
    }),
  );

  const [clientId, setClientId] = useState(initial.clientId);
  const [showName, setShowName] = useState(initial.showName);
  const [invoiceNumber, setInvoiceNumber] = useState(initial.invoiceNumber);
  const [invoiceDate, setInvoiceDate] = useState(initial.invoiceDate);
  const [attentionTo, setAttentionTo] = useState(initial.attentionTo);
  const [notes, setNotes] = useState(initial.notes);
  const [painted, setPainted] = useState<Painted>(initial.painted);
  const [expenses, setExpenses] = useState<EditableExpense[]>(
    initial.expenses,
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [showCreateClient, setShowCreateClient] = useState(false);
  const [attempted, setAttempted] = useState(false);
  // The number filled in for a new invoice: the baseline, not a change
  const [autoNumber, setAutoNumber] = useState("");
  // Set by a successful Create or Save, and kept until the page goes, so a
  // second click can't post again while the next page loads
  const [submitted, setSubmitted] = useState(false);
  const [restored, setRestored] = useState(false);
  // Reading the profile again before Create
  const [checking, setChecking] = useState(false);

  // A new invoice takes the next number in your sequence
  useEffect(() => {
    if (invoice) return;
    let cancelled = false;
    fetch("/api/invoices/next-number")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.invoiceNumber) {
          setAutoNumber(data.invoiceNumber);
          setInvoiceNumber((current) => current || data.invoiceNumber);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [invoice]);

  // An unsaved copy this tab kept (from before a reload) is picked up once
  // the page has hydrated: sessionStorage doesn't exist on the server
  useEffect(() => {
    const draft = parseDraft(stored.get(storageKey));
    if (!draft) return;
    /* eslint-disable react-hooks/set-state-in-effect -- restoring from
       sessionStorage has to wait for the client; it runs once */
    setClientId(draft.clientId);
    setShowName(draft.showName);
    if (draft.invoiceNumber) setInvoiceNumber(draft.invoiceNumber);
    setInvoiceDate(draft.invoiceDate);
    setAttentionTo(draft.attentionTo);
    setNotes(draft.notes);
    setPainted(draft.painted);
    setExpenses(draft.expenses.map((e) => ({ ...e, key: newExpenseKey() })));
    setRestored(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [storageKey]);

  // Rates edited in another tab (Edit client opens one) price the preview as
  // soon as you're back
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") {
        void queryClient.invalidateQueries({ queryKey: ["clients"] });
      }
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [queryClient]);

  // What a new invoice still needs from your profile, said up front
  const gapsOf = (p: Profile | undefined) =>
    !invoice && p ? profileGaps(p) : [];
  const problemOf = (p: Profile | undefined) => {
    const gap = describeGaps(gapsOf(p));
    return gap ? `Add ${gap} to your profile.` : "";
  };
  const gaps = gapsOf(profile);
  const profileProblem = problemOf(profile);
  const currency = source?.currency ?? profile?.currency ?? "GBP";
  const currencySymbol = formatCurrency(0, currency).replace(/[\d.,\s]/g, "");

  /**
   * Everything the form works out from what's been entered: the terms, the
   * bill and what still stands in the way. One function so the page and the
   * snapshot the assistant reads can't disagree.
   */
  const evaluate = (
    state: Working,
    withProfile: Profile | undefined = profile,
  ) => {
    const client = clients.find((c) => c.id === state.clientId) ?? null;
    const sameClient = source != null && state.clientId === source.clientId;

    // An existing invoice keeps the terms it was priced under, and a correction
    // takes the terms of the one it replaces; only a change of client re-prices
    // it. The server applies the same rule.
    const terms: InvoiceTerms | null =
      sameClient && source?.terms
        ? source.terms
        : client
          ? termsFromClient(client)
          : null;

    const billable = toBillableDays(state.painted);
    const parsedExpenses = countedExpenses(state.expenses).map((e) => ({
      ...e,
      description: e.description || "Expense",
    }));

    // The same billing the server runs, so the preview is what gets stored
    let bill: ReturnType<typeof billDays> | null = null;
    let billingError: string | null = null;
    if (terms) {
      try {
        bill = billDays({ days: billable, terms, expenses: parsedExpenses });
      } catch (error) {
        if (!(error instanceof BillingError)) throw error;
        billingError = error.message;
      }
    }

    // Each check, in the order a person would fix them. `short` is what's still
    // to do, said before the first click; `message` is what the click answers
    const checks = [
      {
        failed: !state.clientId,
        message: "Pick a client: their rates price the invoice.",
        short: "pick a client",
      },
      {
        failed: Boolean(client && !terms),
        message: "This client has no day rate yet.",
        short: "give the client a day rate",
      },
      {
        failed: !state.showName.trim(),
        message: "Name the job.",
        short: "name the job",
      },
      {
        failed: !state.invoiceNumber.trim(),
        message: "Give it an invoice number.",
        short: "give it an invoice number",
      },
      {
        failed: billable.length === 0 && parsedExpenses.length === 0,
        message: "Paint at least one day.",
        short: "paint a day",
      },
      {
        failed: Boolean(billingError),
        message: billingError ?? "",
        short: "",
      },
      {
        failed: Boolean(problemOf(withProfile)),
        message: problemOf(withProfile),
        short: `add ${shortGaps(gapsOf(withProfile))} to your profile`,
      },
    ].filter((c) => c.failed);

    return {
      client,
      sameClient,
      terms,
      billable,
      parsedExpenses,
      bill,
      billingError,
      checks,
    };
  };

  const working: Working = {
    painted,
    clientId,
    showName,
    invoiceDate,
    notes,
    invoiceNumber,
    expenses,
  };
  const {
    client,
    sameClient,
    terms,
    billable,
    parsedExpenses,
    bill,
    billingError,
    checks,
  } = evaluate(working);
  const stripDays = useMemo(
    () => toStripDays(toBillableDays(painted)),
    [painted],
  );

  /** What the assistant is told is on screen */
  const snapshotOf = (state: Working): EditorSnapshot => {
    const result = evaluate(state);
    return {
      mode: invoice ? "edit" : correcting ? "correction" : "new",
      invoiceNumber: state.invoiceNumber,
      clientId: state.clientId,
      clientName: result.client?.name ?? null,
      showName: state.showName,
      invoiceDate: state.invoiceDate,
      days: snapshotDays(result.billable),
      expenses: result.parsedExpenses,
      total: formatCurrency(result.bill?.totalAmount ?? 0, currency),
      stillToDo: result.checks.map((c) => c.short || c.message),
    };
  };

  // The assistant works this form while it's open. The bridge reads the
  // latest state through a ref, and an edit moves the ref on at once, so two
  // tool calls in a row build on each other rather than on the same render.
  const latest = useRef({ working, snapshotOf, clients });
  useLayoutEffect(() => {
    latest.current = { working, snapshotOf, clients };
  });
  const [revealMonth, setRevealMonth] = useState<string | null>(null);
  useEffect(
    () =>
      registerOpenEditor({
        snapshot: () => latest.current.snapshotOf(latest.current.working),
        apply: (edit) => {
          const { working: before, snapshotOf: describe } = latest.current;
          const result = applyEditorEdits(before, edit, latest.current.clients);
          const next: Working = {
            ...before,
            ...result.fields,
            expenses: [
              ...before.expenses,
              ...result.newExpenses.map((e) => ({
                key: newExpenseKey(),
                description: e.description,
                quantity: e.quantity,
                unitPrice: String(e.unitPrice),
              })),
            ],
          };
          latest.current = { ...latest.current, working: next };

          setPainted(next.painted);
          if (next.clientId !== before.clientId) {
            setClientId(next.clientId);
            setAttentionTo(undefined);
          }
          setShowName(next.showName);
          setInvoiceDate(next.invoiceDate);
          setNotes(next.notes);
          setExpenses(next.expenses);
          const firstChanged = edit.days
            ?.map((d) => d.date)
            .filter((date) => next.painted.has(date))
            .sort()[0];
          if (firstChanged) setRevealMonth(firstChanged);

          const after = describe(next);
          return {
            applied: result.applied,
            rejected: result.rejected,
            total: after.total,
            stillToDo: after.stillToDo,
            saved: false,
          };
        },
      }),
    [],
  );

  // Your details: a saved invoice keeps its own copy; a new one takes your
  // profile. The client's details likewise, unless the client changes.
  const youFrom = (p: Profile | undefined) =>
    invoice
    ? {
        fullName: invoice.fullName,
        email: invoice.email,
        addressLine1: invoice.addressLine1,
        addressLine2: invoice.addressLine2,
        city: invoice.city,
        state: invoice.state,
        postalCode: invoice.postalCode,
        country: invoice.country,
        iban: invoice.iban,
        swiftBic: invoice.swiftBic,
        accountNumber: invoice.accountNumber,
        sortCode: invoice.sortCode,
        bankAddress: invoice.bankAddress,
        dateOfBirth: invoice.dateOfBirth
          ? String(invoice.dateOfBirth).slice(0, 10)
          : null,
      }
    : {
        fullName: profileName(p),
        email: p?.email ?? "",
        addressLine1: p?.addressLine1 ?? "",
        addressLine2: p?.addressLine2 ?? null,
        city: p?.city ?? "",
        state: p?.state ?? null,
        postalCode: p?.postalCode ?? "",
        country: p?.country ?? "",
        iban: p?.iban ?? "",
        swiftBic: p?.swiftBic ?? "",
        accountNumber: p?.accountNumber ?? null,
        sortCode: p?.sortCode ?? null,
        bankAddress: p?.bankAddress ?? null,
        dateOfBirth: p?.dateOfBirth ? String(p.dateOfBirth).slice(0, 10) : null,
      };
  const you = youFrom(profile);

  const billedTo =
    invoice && sameClient
      ? {
          clientName: invoice.clientName,
          clientAddress1: invoice.clientAddress1,
          clientAddress2: invoice.clientAddress2,
          clientCity: invoice.clientCity,
          clientState: invoice.clientState,
          clientPostalCode: invoice.clientPostalCode,
          clientCountry: invoice.clientCountry,
          defaultAttention: invoice.attentionTo,
        }
      : {
          clientName: client?.name ?? null,
          clientAddress1: client?.addressLine1 ?? null,
          clientAddress2: client?.addressLine2 ?? null,
          clientCity: client?.city ?? null,
          clientState: client?.state ?? null,
          clientPostalCode: client?.postalCode ?? null,
          clientCountry: client?.country ?? null,
          defaultAttention: client?.attentionTo ?? null,
        };
  const attention = attentionTo ?? billedTo.defaultAttention ?? "";

  const paper: PaperInvoice = {
    ...you,
    invoiceNumber: invoiceNumber || "—",
    invoiceDate,
    showName: showName || "Untitled job",
    status: invoice?.status ?? "draft",
    currency,
    totalAmount: bill?.totalAmount ?? 0,
    notes,
    ...billedTo,
    attentionTo: attention,
  };
  const summary = summariseInvoice({
    items: bill?.items ?? [],
    overtimeEntries: bill?.overtimeEntries ?? [],
    customExpenseEntries: bill?.customExpenseEntries ?? [],
    days: billable,
    terms,
    totalAmount: bill?.totalAmount,
  });
  const overtime = overtimeByDate(bill?.overtimeEntries ?? []);

  const problems = checks.map((c) => c.message);
  const stillToDo = checks.map((c) => c.short).filter(Boolean);

  const saving = createInvoice.isPending || updateInvoice.isPending;

  // Whether there's anything to lose. The number filled in for a new invoice
  // is part of the baseline, so it alone is no change.
  const baseline: DraftFields = {
    ...initial,
    invoiceNumber: invoice ? initial.invoiceNumber : autoNumber,
  };
  const fields: DraftFields = {
    clientId,
    showName,
    invoiceDate,
    invoiceNumber,
    attentionTo,
    notes,
    painted,
    expenses,
  };
  const dirty = !submitted && draftDiffers(baseline, fields);
  const kept = dirty
    ? serialiseDraft(fields, {
        keepNumber: invoiceNumber.trim() !== baseline.invoiceNumber.trim(),
      })
    : null;

  // The tab's copy follows the working state, a moment behind it, and is
  // written at once if the page is going
  const stopKeeping = useRef(false);
  useEffect(() => {
    const write = () => {
      if (stopKeeping.current) return;
      if (kept === null) stored.remove(storageKey);
      else stored.set(storageKey, kept);
    };
    const timer = window.setTimeout(write, 400);
    const flush = () => {
      window.clearTimeout(timer);
      write();
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", flush);
    };
  }, [kept, storageKey]);

  // Signing out clears the tab's drafts, and the write as the page goes
  // mustn't put this one back for the next person
  useEffect(() => {
    const stop = () => {
      stopKeeping.current = true;
    };
    window.addEventListener(FORGET_DRAFTS_EVENT, stop);
    return () => window.removeEventListener(FORGET_DRAFTS_EVENT, stop);
  }, []);

  const forget = () => {
    stopKeeping.current = true;
    stored.remove(storageKey);
  };
  const unsaved = useUnsavedChanges(dirty, {
    onLeave: forget,
    home: "/invoices",
  });

  /** Take the person to the first thing that needs doing, not just say so */
  const focusFirstProblem = () => {
    if (!clientId) {
      document
        .querySelector<HTMLElement>("#client-field button, #client-field input")
        ?.focus();
    } else if (!showName.trim()) {
      document.getElementById("job-name")?.focus();
    } else {
      document
        .getElementById("invoice-problems")
        ?.scrollIntoView({ block: "center" });
    }
  };

  const save = async () => {
    if (submitted || saving || checking) return;
    setAttempted(true);
    // A profile saved in another tab or window must never block: read it
    // again before deciding it's incomplete, and price from the fresh copy
    let current = profile;
    if (!invoice) {
      setChecking(true);
      const result = await refetchProfile();
      setChecking(false);
      if (result.data) current = result.data;
    }
    const checked = evaluate(working, current);
    if (checked.checks.length || !checked.bill) {
      focusFirstProblem();
      return;
    }
    const you = youFrom(current);
    const payload = {
      invoiceNumber: invoiceNumber.trim(),
      invoiceDate,
      showName: showName.trim(),
      fullName: you.fullName,
      email: you.email,
      addressLine1: you.addressLine1,
      addressLine2: you.addressLine2 ?? undefined,
      city: you.city,
      state: you.state ?? undefined,
      postalCode: you.postalCode,
      country: you.country,
      iban: you.iban,
      swiftBic: you.swiftBic,
      accountNumber: you.accountNumber ?? undefined,
      sortCode: you.sortCode ?? undefined,
      bankAddress: you.bankAddress ?? undefined,
      dateOfBirth: you.dateOfBirth ?? undefined,
      currency,
      clientId: clientId ?? undefined,
      clientName: billedTo.clientName ?? undefined,
      clientAddress1: billedTo.clientAddress1 ?? undefined,
      clientAddress2: billedTo.clientAddress2 ?? undefined,
      clientCity: billedTo.clientCity ?? undefined,
      clientState: billedTo.clientState ?? undefined,
      clientPostalCode: billedTo.clientPostalCode ?? undefined,
      clientCountry: billedTo.clientCountry ?? undefined,
      attentionTo: attention || undefined,
      notes: notes || undefined,
      // The API defaults a missing status to draft; keep what it was
      status: (invoice?.status ?? "draft") as
        "draft" | "sent" | "paid" | "overdue",
      correctsId: correcting?.id,
      holdId: fromHold?.id,
      days: checked.billable,
      customExpenseEntries: checked.parsedExpenses.map((e, i) => ({
        // The schema wants an id; the server never stores it
        id: `new-${i}`,
        ...e,
        cost: Math.round(e.quantity * e.unitPrice * 100) / 100,
      })),
    };
    const done = (id: string) => {
      setSubmitted(true);
      forget();
      unsaved.finish(`/invoices/${id}`);
    };
    if (invoice) {
      updateInvoice.mutate(
        { id: invoice.id, data: payload },
        { onSuccess: () => done(invoice.id) },
      );
    } else {
      createInvoice.mutate(payload, { onSuccess: (data) => done(data.id) });
    }
  };

  const totalAmount = bill?.totalAmount ?? 0;
  const initialMonth = billable[0]?.date ?? invoiceDate;
  const selectedDay = selected
    ? stripDays.find((d) => d.date === selected)
    : undefined;
  const backHref = source
    ? `/invoices/${source.id}`
    : fromHold
      ? "/invoices/diary"
      : "/invoices";
  const backLabel = source ? source.showName : fromHold ? "Diary" : "Invoices";
  const actionLabel =
    saving || checking || submitted
      ? "Saving…"
      : invoice
        ? "Save changes"
        : correcting
          ? "Create and void original"
          : "Create invoice";
  const billedDays = billable.length;

  // Why the bill has nothing to show yet, in the order it'd be fixed
  const emptyBill =
    billedDays === 0 && parsedExpenses.length === 0
      ? {
          title: "No days yet",
          detail: clientId
            ? "Paint the job's days on the calendar and the bill follows."
            : "Pick a client and paint the job's days: the bill follows.",
        }
      : !bill
        ? {
            title: "Not priced yet",
            detail: !client
              ? "Pick a client: their rates price these days."
              : !terms
                ? "This client has no day rate yet."
                : (billingError ?? "These days can't be priced yet."),
          }
        : null;

  const showStillToDo = billedDays > 0 && stillToDo.length > 0;
  const showProblems = attempted && problems.length > 0;

  // Labels: "Client Required" on a desktop, a stacked label on a phone where
  // the three fields share one compact block
  const fieldRow =
    "max-md:border-border max-md:grid max-md:min-h-[3.125rem] max-md:grid-cols-[5.75rem_minmax(0,1fr)] max-md:items-center max-md:gap-x-2 max-md:pr-2 max-md:pl-4 max-md:not-first:border-t";
  const fieldLabel =
    "mb-1.5 block text-[0.8125rem] font-medium max-md:mb-0 max-md:text-[0.9375rem] max-md:leading-tight max-md:font-normal max-md:text-foreground-2";
  const required = (
    <span className="text-muted-foreground font-normal max-md:block max-md:text-[0.6875rem]">
      {" "}
      Required
    </span>
  );
  const quietOnPhone =
    "max-md:h-12 max-md:bg-transparent max-md:px-2 max-md:font-medium max-md:shadow-none";

  return (
    <div className="mx-auto w-full max-w-[78rem] px-4 pt-2 md:px-6 md:pt-8 lg:px-8 lg:pb-10">
      <header className="flex items-center gap-1 md:block">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2.5 max-md:size-11 max-md:px-0 md:mb-2"
          nativeButton={false}
          render={
            <Link href={backHref} transitionTypes={["back"]}>
              <HugeiconsIcon icon={ArrowLeft01Icon} />
              <span className="max-md:sr-only">{backLabel}</span>
            </Link>
          }
        />
        <div className="flex min-w-0 flex-1 items-baseline gap-3 md:block">
          <h1 className="md:text-title min-w-0 truncate text-[1.0625rem] font-semibold md:whitespace-normal">
            {invoice
              ? "Edit invoice"
              : correcting
                ? `Correct ${correcting.invoiceNumber}`
                : "New invoice"}
          </h1>
          {invoiceNumber && (
            <p className="text-muted-foreground ml-auto shrink-0 font-mono text-[0.8125rem] md:mt-1 md:ml-0">
              {invoiceNumber}
            </p>
          )}
        </div>
      </header>

      {restored && (
        <div
          role="status"
          className="text-foreground-2 mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm md:mt-3"
        >
          <span>Restored your unsaved invoice.</span>
          <button
            type="button"
            onClick={onStartAgain}
            className="text-foreground underline underline-offset-2"
          >
            Start again
          </button>
        </div>
      )}

      {/* Said before any work is done, and without a way to lose it: the
          profile opens in its own tab, and this one notices when you're back */}
      {(correcting || fromHold || gaps.length > 0) && (
        <div className="mt-3 space-y-2 md:mt-5">
          {correcting && (
            <Alert className={NOTICE}>
              <AlertTitle className="line-clamp-none">
                This replaces {correcting.invoiceNumber}, which will be voided
              </AlertTitle>
              <AlertDescription>
                The new invoice starts as a draft. {correcting.invoiceNumber}{" "}
                stays on record but stops counting, and can&apos;t be un-voided.
              </AlertDescription>
            </Alert>
          )}

          {fromHold && (
            <Alert className={NOTICE}>
              <AlertTitle className="line-clamp-none">
                Confirming {fromHold.showName}
              </AlertTitle>
              <AlertDescription>
                Its {fromHold.dates.length} pencilled date
                {fromHold.dates.length === 1 ? " is" : "s are"} painted as work
                days. Add any travel, dark days or overtime, then create the
                invoice to confirm the job.
              </AlertDescription>
            </Alert>
          )}

          {gaps.length > 0 && (
            <Alert className={NOTICE}>
              {/* Wraps rather than truncating: on a phone the end is the point */}
              <AlertTitle className="line-clamp-none text-pretty">
                Before your first invoice: add {shortGaps(gaps)}
              </AlertTitle>
              <AlertDescription>
                <p>
                  Every invoice carries them
                  {gaps.includes("bank")
                    ? ", and bank details are a sort code and account number, or an IBAN and SWIFT"
                    : ""}
                  .{" "}
                  <a
                    href="/profile"
                    target="_blank"
                    rel="noopener"
                    className="text-foreground underline underline-offset-2"
                  >
                    Open your profile
                  </a>{" "}
                  in a new tab: this invoice stays as it is, and this notice
                  clears when you come back.
                </p>
              </AlertDescription>
            </Alert>
          )}
        </div>
      )}

      {/* The job and its days on the left, the bill it makes on the right.
          On a phone: the job in one compact block, the calendar on the
          canvas, then the bill, with the total and the action in a bar */}
      <div className="mt-3 grid gap-4 md:mt-5 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_23.25rem]">
        <Card className="gap-0 py-0 max-md:rounded-none max-md:bg-transparent max-md:shadow-none">
          <section
            aria-label="Client and job"
            className="surface-section max-md:bg-card max-md:shadow-surface max-md:rounded-surface gap-4 max-md:p-0! md:grid md:grid-cols-[1.1fr_1.1fr_0.8fr]"
          >
            <div id="client-field" className={fieldRow}>
              <p id="client-label" className={fieldLabel}>
                Client{required}
              </p>
              <ClientSelector
                value={clientId ?? undefined}
                onSelect={(id) => {
                  setClientId(id);
                  // A new client brings its own attention line
                  setAttentionTo(undefined);
                }}
                onCreateNew={() => setShowCreateClient(true)}
                labelledBy="client-label"
                invalid={attempted && !clientId}
                describedBy={
                  attempted && !clientId ? "client-error" : undefined
                }
                className={cn(
                  "h-10 min-w-0 font-normal",
                  quietOnPhone,
                  "max-md:text-base",
                )}
              />
              {attempted && !clientId && (
                <p
                  id="client-error"
                  className="text-destructive mt-1.5 text-[0.75rem] max-md:col-start-2 max-md:mt-0 max-md:px-2 max-md:pb-2"
                >
                  Pick a client.
                </p>
              )}
            </div>
            <div className={fieldRow}>
              <label htmlFor="job-name" className={fieldLabel}>
                Job{required}
              </label>
              <Input
                id="job-name"
                value={showName}
                placeholder="e.g. Spring tour, week 2"
                aria-required="true"
                aria-invalid={attempted && !showName.trim() ? true : undefined}
                aria-describedby={
                  attempted && !showName.trim() ? "job-name-error" : undefined
                }
                onChange={(e) => setShowName(e.target.value)}
                className={cn("h-10", quietOnPhone)}
              />
              {attempted && !showName.trim() && (
                <p
                  id="job-name-error"
                  className="text-destructive mt-1.5 text-[0.75rem] max-md:col-start-2 max-md:mt-0 max-md:px-2 max-md:pb-2"
                >
                  Name the job.
                </p>
              )}
            </div>
            <div className={fieldRow}>
              <label htmlFor="invoice-date" className={fieldLabel}>
                Invoice date
              </label>
              <Input
                id="invoice-date"
                type="date"
                value={invoiceDate}
                required
                // An invoice always has a date: clearing the box keeps the last one
                onChange={(e) => {
                  if (e.target.value) setInvoiceDate(e.target.value);
                }}
                className={cn("h-10", quietOnPhone)}
              />
            </div>
          </section>

          <div className="surface-section max-md:border-t-0! max-md:px-0! max-md:pb-0!">
            <DayCalendar
              painted={painted}
              setPainted={setPainted}
              days={stripDays}
              selected={selected}
              onSelect={setSelected}
              initialMonth={initialMonth}
              revealMonth={revealMonth}
              travelWork={terms?.travelWork}
            />
          </div>

          {/* The day last tapped, straight under the calendar: always there,
              so where overtime goes is never a secret */}
          <div className="surface-section border-t-0! pt-0 max-md:px-0! max-md:pt-4! max-md:pb-0!">
            {selected ? (
              <DayDetails
                // Its own state is one day's half-typed overtime
                key={selected}
                date={selected}
                painted={painted}
                setPainted={setPainted}
                day={selectedDay}
                terms={terms}
              />
            ) : (
              <p className="text-muted-foreground text-[0.8125rem]">
                Pick a work day to add its overtime, or travel on the same day.
              </p>
            )}
          </div>
        </Card>

        <div className="lg:sticky lg:top-6 lg:col-start-2 lg:row-span-3 lg:row-start-1">
          <EditorBill
            summary={summary}
            days={stripDays}
            currency={currency}
            total={totalAmount}
            empty={emptyBill}
            actWideOnly={!showProblems && !showStillToDo}
            terms={
              // The client's terms, read-only: they never change per job
              client && (
                <p>
                  {terms ? ruleLine(terms, currency) : "No day rate set."}
                  {sameClient && source?.terms
                    ? " · as when this invoice was made"
                    : ""}
                  {" · "}
                  {/* A new tab, like the profile link: this invoice stays as
                      it is, and the rates are read again when you're back */}
                  <a
                    href={`/clients/${client.id}/edit`}
                    target="_blank"
                    rel="noopener"
                    className="text-foreground underline underline-offset-2"
                  >
                    Edit client
                  </a>
                </p>
              )
            }
          >
            <div aria-live="polite">
              {showProblems ? (
                <ul
                  id="invoice-problems"
                  className="text-destructive space-y-1 text-[0.8125rem]"
                >
                  {problems.map((problem) => (
                    <li key={problem}>
                      {problem}
                      {problem === profileProblem && (
                        <>
                          {" "}
                          <a
                            href="/profile"
                            target="_blank"
                            rel="noopener"
                            className="underline underline-offset-2"
                          >
                            Open your profile in a new tab
                          </a>
                        </>
                      )}
                      {problem.startsWith("This client") && client && (
                        <>
                          {" "}
                          <a
                            href={`/clients/${client.id}/edit`}
                            target="_blank"
                            rel="noopener"
                            className="underline underline-offset-2"
                          >
                            Add one in a new tab
                          </a>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                // Once there are days to bill, what stands between here and
                // Create invoice, before the click rather than after it
                showStillToDo && (
                  <p className="text-foreground-2 text-[0.8125rem] text-pretty">
                    Before you can {invoice ? "save" : "create"} it:{" "}
                    {stillToDo.join(", ")}.
                  </p>
                )
              )}
            </div>
            <div
              className={cn(
                "hidden lg:block",
                (showProblems || showStillToDo) && "lg:mt-3",
              )}
            >
              <div className="flex gap-2">
                {/* A link, so the leave guard asks before it goes */}
                <Button
                  variant="outline"
                  size="lg"
                  nativeButton={false}
                  render={<Link href={backHref}>Cancel</Link>}
                />
                <Button
                  type="button"
                  size="lg"
                  className="flex-1"
                  onClick={save}
                  disabled={saving || checking || submitted}
                >
                  {actionLabel}
                </Button>
              </div>
              <p className="text-muted-foreground mt-2.5 text-center text-[0.75rem]">
                {correcting
                  ? `Saved as a draft, and ${correcting.invoiceNumber} is voided.`
                  : "Saved as a draft. Nothing is sent."}
              </p>
            </div>
          </EditorBill>
        </div>

        <Card className="gap-0 py-0 lg:col-start-1">
          <ExpensesEditor
            expenses={expenses}
            setExpenses={setExpenses}
            currencySymbol={currencySymbol}
          />
          <div className="surface-section">
            <label htmlFor="editor-notes" className="text-heading block">
              Note on the invoice
            </label>
            <p
              id="editor-notes-help"
              className="text-muted-foreground mt-0.5 text-[0.8125rem]"
            >
              Printed on the PDF your client receives.
            </p>
            <Textarea
              id="editor-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add a note, like a PO number or payment terms"
              aria-describedby="editor-notes-help"
              className="mt-3 min-h-20"
            />
          </div>
        </Card>

        {/* The invoice as the client gets it: the review step, and where the
            number and the attention line are edited, in place */}
        <section aria-labelledby="paper-heading" className="mt-4 lg:col-start-1">
          <h2
            id="paper-heading"
            className="text-foreground-2 mb-3 text-[0.8125rem] font-medium"
          >
            The invoice ·{" "}
            <span className="pointer-coarse:hidden">click</span>
            <span className="hidden pointer-coarse:inline">tap</span> underlined
            text to edit
          </h2>
          <InvoicePaper
            invoice={paper}
            summary={summary}
            days={stripDays}
            overtime={overtime}
            edit={{
              set: (patch) => {
                if (patch.invoiceNumber !== undefined)
                  setInvoiceNumber(patch.invoiceNumber);
                if (patch.showName !== undefined) setShowName(patch.showName);
                if (patch.attentionTo !== undefined)
                  setAttentionTo(patch.attentionTo ?? "");
                if (patch.notes !== undefined) setNotes(patch.notes ?? "");
              },
              invoiceDate,
              setInvoiceDate,
            }}
          />
        </section>
      </div>

      {/* A phone's bar: the total and the action always in reach. In the
          page's flow (sticky), above the bottom nav, so at the end of the
          page it sits under the content instead of over it */}
      <div className="bg-background/94 border-border sticky bottom-[calc(61px+env(safe-area-inset-bottom))] z-30 -mx-4 mt-6 flex items-center gap-3 border-t px-4 py-2.5 backdrop-blur-[14px] md:bottom-0 md:-mx-6 md:px-6 lg:hidden">
        <div className="min-w-0 flex-1">
          {showProblems ? (
            <p className="text-destructive truncate text-[0.75rem]">
              {problems.length === 1
                ? problems[0]
                : `${problems.length} things to fix`}
            </p>
          ) : (
            <p className="text-muted-foreground text-[0.75rem]">
              Total
              {billedDays > 0
                ? `, ${billedDays} ${billedDays === 1 ? "day" : "days"}`
                : ""}
            </p>
          )}
          <Money
            amount={totalAmount}
            currency={currency}
            size="figure"
            className="block"
          />
        </div>
        <Button
          type="button"
          size="lg"
          className="shrink-0"
          onClick={save}
          disabled={saving || checking || submitted}
        >
          {actionLabel}
        </Button>
      </div>

      <AlertDialog
        open={unsaved.asking}
        onOpenChange={(open) => {
          if (!open) unsaved.keepEditing();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
            <AlertDialogDescription>
              The days and expenses on this invoice will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={unsaved.leave}>Leave</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CreateClientDialog
        open={showCreateClient}
        onOpenChange={setShowCreateClient}
        onClientCreated={(created: Client) => {
          setClientId(created.id);
          setAttentionTo(undefined);
        }}
      />
    </div>
  );
};
