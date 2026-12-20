"use client";

import { useState } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { LoadError } from "@/components/LoadError";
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
import { Skeleton } from "@/components/ui/skeleton";
import { scopeDescriptions, shortDate } from "@/lib/settings-copy";

/** One app connected through OAuth, as `GET /api/connections` lists it */
type Connection = {
  id: string;
  name: string;
  connectedAt: string;
  scopes: string[];
};

const errorOf = async (res: Response, fallback: string) => {
  const body = await res.json().catch(() => null);
  return new Error(body?.error ?? fallback);
};

const useConnections = () =>
  useQuery({
    queryKey: ["connections"],
    queryFn: async (): Promise<Connection[]> => {
      const res = await fetch("/api/connections");
      if (!res.ok) throw await errorOf(res, "Failed to load connected apps");
      const body: { connections: Connection[] } = await res.json();
      return body.connections;
    },
  });

const useDisconnect = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (connection: Connection) => {
      const res = await fetch(
        `/api/connections/${encodeURIComponent(connection.id)}`,
        { method: "DELETE" },
      );
      // 404: it was already disconnected (another tab, say); the row goes too
      if (!res.ok && res.status !== 404) {
        throw await errorOf(res, "Try again in a moment.");
      }
    },
    onSuccess: (_, connection) => {
      queryClient.setQueryData<Connection[]>(["connections"], (list) =>
        list?.filter((c) => c.id !== connection.id),
      );
      toast.success(`${connection.name} disconnected`);
    },
    onError: (error: Error, connection) => {
      toast.error(`Couldn't disconnect ${connection.name}`, {
        description: error.message,
      });
    },
  });
};

/**
 * Apps connected to Caley through its connector (Claude, for now): what each
 * can do, and a way to cut it off.
 */
export const ConnectedApps = () => {
  const { data, isLoading, isError, refetch, isRefetching } = useConnections();
  const disconnect = useDisconnect();
  const [confirming, setConfirming] = useState<Connection | null>(null);

  if (isLoading) return <Skeleton className="h-12 w-full" />;

  if (isError) {
    return (
      <LoadError
        title="Couldn't load your connected apps"
        detail="Check your connection and try again."
        onRetry={() => void refetch()}
        retrying={isRefetching}
      />
    );
  }

  const connections = data ?? [];

  return (
    <>
      {connections.length === 0 ? (
        <p className="text-foreground-2 text-sm text-pretty">
          No apps are connected. To use Caley from Claude, open Claude&apos;s
          Settings, then Connectors, and add{" "}
          <span className="text-foreground font-mono text-[0.8125rem] break-all">
            https://caley.app/api/mcp
          </span>
          .
        </p>
      ) : (
        <ul className="-my-3 divide-y">
          {connections.map((connection) => (
            <li
              key={connection.id}
              className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 py-3"
            >
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words">{connection.name}</p>
                <p className="text-muted-foreground text-label mt-0.5">
                  Connected {shortDate(connection.connectedAt)}
                </p>
                <ul className="text-foreground-2 text-label marker:text-muted-foreground mt-2 list-disc space-y-0.5 pl-4">
                  {scopeDescriptions(connection.scopes).map((words) => (
                    <li key={words}>{words}</li>
                  ))}
                </ul>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="max-sm:h-11"
                aria-label={`Disconnect ${connection.name}`}
                onClick={() => setConfirming(connection)}
                disabled={
                  disconnect.isPending &&
                  disconnect.variables?.id === connection.id
                }
              >
                Disconnect
              </Button>
            </li>
          ))}
        </ul>
      )}

      <AlertDialog
        open={confirming !== null}
        onOpenChange={(open) => !open && setConfirming(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect {confirming?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              It will stop working until you connect it again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirming) disconnect.mutate(confirming);
                setConfirming(null);
              }}
            >
              Disconnect
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
