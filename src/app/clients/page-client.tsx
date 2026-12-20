"use client";

import { useMemo, useState } from "react";

import {
  Add01Icon,
  Delete02Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { type Client } from "@/components/ClientSelector";
import { CreateClientDialog } from "@/components/CreateClientDialog";
import { EmptyState } from "@/components/EmptyState";
import { LoadError } from "@/components/LoadError";
import { Money } from "@/components/Money";
import { PageHeader } from "@/components/PageHeader";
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
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useClients, useDeleteClient } from "@/hooks/use-clients";
import { useHolds } from "@/hooks/use-holds";
import { clientDeleteWarning, holdsForClient } from "@/lib/settings-copy";
import { cn } from "@/lib/utils";

/** "Leeds, United Kingdom", or nothing: an absent place is left empty */
const placeOf = (client: Client) =>
  [client.city, client.country].filter(Boolean).join(", ");

const hasRates = (client: Client) =>
  Boolean(
    Number(client.dayRate) ||
    Number(client.perDiemWork) ||
    Number(client.perDiemTravel),
  );

/** A rate in ink, or an empty cell when the client has none */
const Rate = ({ value }: { value: Client["dayRate"] }) =>
  Number(value) ? <Money amount={Number(value)} /> : null;

const COLUMNS = (
  <TableRow>
    <TableHead className="w-[32%] pl-6">Name</TableHead>
    <TableHead className="w-[26%]">Location</TableHead>
    <TableHead className="text-right">Day rate</TableHead>
    <TableHead className="text-right">Work per diem</TableHead>
    <TableHead className="text-right">Travel per diem</TableHead>
    <TableHead className="w-16 pr-4">
      <span className="sr-only">Actions</span>
    </TableHead>
  </TableRow>
);

export default function ClientsPage() {
  const router = useRouter();
  const {
    data: clients = [],
    isLoading: loading,
    isError,
    refetch,
    isRefetching,
  } = useClients();
  // Deleting a client deletes its pencils (they cascade), so the
  // confirmation counts them from the Diary's own list
  const { data: holds } = useHolds();
  const deleteClientMutation = useDeleteClient();
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [clientToDelete, setClientToDelete] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const prefersReducedMotion = useReducedMotion();

  // Motion variants and per-row transition
  const rowVariants = useMemo(
    () => ({
      hidden: prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 },
      show: prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 },
      exit: prefersReducedMotion
        ? { opacity: 0 }
        : { opacity: 0, y: -4, transition: { duration: 0.18 } },
    }),
    [prefersReducedMotion],
  );

  // Rows present on first render skip their entrance (AnimatePresence
  // initial={false}), so this only runs for a client added or removed while
  // the list is on screen. No per-index delay: a new row lands at the end,
  // and an index stagger would hold it back by up to half a second.
  const rowTransition = prefersReducedMotion
    ? { duration: 0 }
    : ({ type: "spring", duration: 0.3, bounce: 0 } as const);

  const handleConfirmDelete = () => {
    if (!clientToDelete) return;
    deleteClientMutation.mutate(clientToDelete.id, {
      onSettled: () => setClientToDelete(null),
    });
  };

  const handleClientCreated = () => {
    setShowCreateDialog(false);
  };

  const askToDelete = (client: Client) =>
    setClientToDelete({ id: client.id, name: client.name });

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-6 p-6 py-10 md:pb-8">
      <PageHeader
        title="Clients"
        subtitle={
          !loading && !isError && clients.length > 0
            ? `${clients.length} client${clients.length === 1 ? "" : "s"}`
            : undefined
        }
        actions={
          <Button onClick={() => setShowCreateDialog(true)}>
            <HugeiconsIcon icon={Add01Icon} />
            Add client
          </Button>
        }
      />

      <Card className="gap-0 overflow-hidden py-0">
        {loading ? (
          <>
            <div className="hidden md:block">
              <Table className="table-fixed">
                <TableHeader>{COLUMNS}</TableHeader>
                <TableBody>
                  {[1, 2, 3, 4].map((i) => (
                    <TableRow key={i}>
                      <TableCell className="pl-6">
                        <Skeleton className="h-4 w-40" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-4 w-28" />
                      </TableCell>
                      {[1, 2, 3].map((j) => (
                        <TableCell key={j}>
                          <Skeleton className="ml-auto h-4 w-16" />
                        </TableCell>
                      ))}
                      <TableCell className="pr-4" />
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {/* Phone skeleton: mirrors the row shape below */}
            <ul className="divide-y md:hidden">
              {[1, 2, 3, 4].map((i) => (
                <li key={i} className="flex items-center gap-3 px-4 py-3.5">
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                  <Skeleton className="h-4 w-16" />
                </li>
              ))}
            </ul>
          </>
        ) : isError ? (
          <LoadError
            title="Couldn't load your clients"
            detail="Check your connection and try again."
            onRetry={() => void refetch()}
            retrying={isRefetching}
          />
        ) : clients.length === 0 ? (
          <EmptyState
            icon={UserGroupIcon}
            title="No clients yet"
            description="Add a client to pre-fill their details on invoices."
            action={
              <Button onClick={() => setShowCreateDialog(true)}>
                <HugeiconsIcon icon={Add01Icon} />
                Add client
              </Button>
            }
          />
        ) : (
          <>
            {/* Desktop table: the whole row opens the client */}
            <div className="hidden md:block">
              <Table label="Clients" className="table-fixed">
                <TableHeader>{COLUMNS}</TableHeader>
                <TableBody>
                  <AnimatePresence initial={false}>
                    {clients.map((client) => (
                      <motion.tr
                        key={client.id}
                        variants={rowVariants}
                        initial="hidden"
                        animate="show"
                        exit="exit"
                        transition={rowTransition}
                        onClick={() =>
                          router.push(`/clients/${client.id}/edit`)
                        }
                        className="hover:bg-hover cursor-pointer border-b transition-colors duration-120"
                      >
                        <TableCell className="max-w-0 pl-6 font-medium">
                          <Link
                            href={`/clients/${client.id}/edit`}
                            transitionTypes={["forward"]}
                            onClick={(e) => e.stopPropagation()}
                            className="focus-visible:ring-ring block truncate rounded-sm outline-none hover:underline focus-visible:ring-2"
                          >
                            {client.name}
                          </Link>
                        </TableCell>
                        <TableCell className="text-foreground-2 max-w-0 truncate">
                          {placeOf(client)}
                        </TableCell>
                        {hasRates(client) ? (
                          <>
                            <TableCell className="text-right">
                              <Rate value={client.dayRate} />
                            </TableCell>
                            <TableCell className="text-right">
                              <Rate value={client.perDiemWork} />
                            </TableCell>
                            <TableCell className="text-right">
                              <Rate value={client.perDiemTravel} />
                            </TableCell>
                          </>
                        ) : (
                          <TableCell
                            colSpan={3}
                            className="text-muted-foreground text-right"
                          >
                            No rates yet
                          </TableCell>
                        )}
                        <TableCell
                          className="pr-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Tooltip>
                            <TooltipTrigger
                              render={
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  className="text-muted-foreground hover:text-destructive"
                                  onClick={() => askToDelete(client)}
                                  disabled={deleteClientMutation.isPending}
                                  aria-label={`Delete ${client.name}`}
                                />
                              }
                            >
                              <HugeiconsIcon icon={Delete02Icon} />
                            </TooltipTrigger>
                            <TooltipContent>Delete client</TooltipContent>
                          </Tooltip>
                        </TableCell>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </TableBody>
              </Table>
            </div>

            {/* Phone rows: name and place on the left, the day rate in ink
                on the right, then the per diems */}
            <ul className="divide-y md:hidden" aria-label="Clients">
              {clients.map((client) => {
                const perDiems = [
                  Number(client.perDiemWork) ? (
                    <span key="w">
                      <Money amount={Number(client.perDiemWork)} /> work
                    </span>
                  ) : null,
                  Number(client.perDiemTravel) ? (
                    <span key="t">
                      <Money amount={Number(client.perDiemTravel)} /> travel
                    </span>
                  ) : null,
                ].filter(Boolean);
                return (
                  <li
                    key={client.id}
                    onClick={() => router.push(`/clients/${client.id}/edit`)}
                    className="active:bg-hover flex cursor-pointer items-start gap-2 py-3 pr-1 pl-4 transition-colors duration-120"
                  >
                    <div className="min-w-0 flex-1 py-0.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <Link
                          href={`/clients/${client.id}/edit`}
                          transitionTypes={["forward"]}
                          onClick={(e) => e.stopPropagation()}
                          className="truncate font-medium"
                        >
                          {client.name}
                        </Link>
                        {Number(client.dayRate) ? (
                          <span className="shrink-0 text-sm">
                            <Money amount={Number(client.dayRate)} />
                            <span className="text-muted-foreground">
                              {" "}
                              a day
                            </span>
                          </span>
                        ) : null}
                      </div>
                      <p className="text-muted-foreground text-label mt-0.5 flex flex-wrap gap-x-3">
                        {placeOf(client) && (
                          <span className="truncate">{placeOf(client)}</span>
                        )}
                        {hasRates(client) ? (
                          perDiems.length > 0 && (
                            <span className="[&_[data-slot=money]]:text-foreground-2 [&_[data-slot=money]]:font-medium">
                              Per diem{" "}
                              {perDiems.map((p, i) => (
                                <span key={i}>
                                  {i > 0 && ", "}
                                  {p}
                                </span>
                              ))}
                            </span>
                          )
                        ) : (
                          <span>No rates yet</span>
                        )}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground hover:text-destructive size-11 shrink-0"
                      onClick={(e) => {
                        e.stopPropagation();
                        askToDelete(client);
                      }}
                      disabled={deleteClientMutation.isPending}
                      aria-label={`Delete ${client.name}`}
                    >
                      <HugeiconsIcon icon={Delete02Icon} />
                    </Button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Card>

      <CreateClientDialog
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
        onClientCreated={handleClientCreated}
      />

      <AlertDialog
        open={!!clientToDelete}
        onOpenChange={(open) => {
          if (!open) setClientToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {clientToDelete?.name ?? "this client"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {clientDeleteWarning(
                clientToDelete
                  ? holdsForClient(holds, clientToDelete.id)
                  : null,
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                // Keep the dialog open while the mutation runs
                e.preventDefault();
                handleConfirmDelete();
              }}
              disabled={deleteClientMutation.isPending}
              className={cn(
                buttonVariants({ variant: "destructive" }),
                "active:bg-destructive-hover",
              )}
            >
              {deleteClientMutation.isPending ? "Deleting…" : "Delete client"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
