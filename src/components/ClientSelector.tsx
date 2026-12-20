"use client";

import { useId, useState } from "react";

import { Add01Icon, ArrowUpDownIcon, Tick01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useClients } from "@/hooks/use-clients";
import { cn } from "@/lib/utils";

export interface Client {
  id: string;
  name: string;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
  attentionTo?: string | null;
  dayRate?: number | null;
  perDiemWork?: number | null;
  perDiemTravel?: number | null;
  /** Tiered overtime terms — see `clientOvertimeRule` */
  overtimeTierHours?: number | string | null;
  overtimeFirstRate?: string | null;
  overtimeAfterRate?: string | null;
  /** How a work day that also had travel bills — see `termsFromClient` */
  travelWorkBill?: "both" | "work" | "travel";
  travelWorkPerDiem?: "travel" | "work";
}

interface ClientSelectorProps {
  value?: string;
  onSelect: (clientId: string | null) => void;
  onClientData?: (client: Client | null) => void;
  onCreateNew?: () => void;
  /** Marks the picker invalid, for a form that needs a client and has none */
  invalid?: boolean;
  /** The id of the message that says what's wrong */
  describedBy?: string;
  /** The id of the visible label; without one the picker is named "Client" */
  labelledBy?: string;
  /** Extra classes for the trigger, for a form that lays it out its own way */
  className?: string;
}

export const ClientSelector = ({
  value,
  onSelect,
  onClientData,
  onCreateNew,
  invalid,
  describedBy,
  labelledBy,
  className,
}: ClientSelectorProps) => {
  const [open, setOpen] = useState(false);
  const triggerId = useId();
  const fallbackLabelId = useId();
  const { data: clients = [] } = useClients();

  const selectedClient = clients.find((c) => c.id === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {!labelledBy && (
        <span id={fallbackLabelId} hidden>
          Client
        </span>
      )}
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-invalid={invalid ? true : undefined}
            aria-describedby={describedBy}
            id={triggerId}
            // Named by its label, then what it shows: "Client, Mallard Productions"
            aria-labelledby={`${labelledBy ?? fallbackLabelId} ${triggerId}`}
            // bg-transparent overrides the outline variant's bg-background: this
            // is a form control and must match the inputs beside it, which let
            // the card show through. --background is the cream canvas, not white.
            className={cn("w-full justify-between bg-transparent", className)}
          />
        }
      >
        {/* Truncates, so a long name or the prompt never pushes the icon out */}
        <span className="min-w-0 truncate">
          {value
            ? selectedClient
              ? selectedClient.name
              : "Select a client…"
            : onCreateNew
              ? "Select client or create new…"
              : "Select a client…"}
        </span>
        <HugeiconsIcon icon={ArrowUpDownIcon} className="ml-2 h-4 w-4 shrink-0 opacity-50" />
      </PopoverTrigger>
      <PopoverContent className="w-full p-0" align="start">
        <Command>
          <CommandInput placeholder="Search clients…" aria-label="Search clients" />
          <CommandList>
            <CommandEmpty>
              {onCreateNew ? (
                <div className="p-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      setOpen(false);
                      onCreateNew();
                    }}
                  >
                    <HugeiconsIcon icon={Add01Icon} className="mr-2 h-4 w-4" />
                    New client
                  </Button>
                </div>
              ) : (
                "No clients found."
              )}
            </CommandEmpty>
            <CommandGroup>
              {onCreateNew && (
                <CommandItem
                  onSelect={() => {
                    setOpen(false);
                    onCreateNew();
                  }}
                  className="cursor-pointer"
                >
                  <HugeiconsIcon icon={Add01Icon} className="mr-2 h-4 w-4" />
                  New client
                </CommandItem>
              )}
              {clients.map((client) => (
                <CommandItem
                  key={client.id}
                  value={client.id}
                  // Searched by name; the id only keeps two of the same name apart
                  keywords={[client.name]}
                  onSelect={() => {
                    onSelect(client.id);
                    onClientData?.(client);
                    setOpen(false);
                  }}
                  className="cursor-pointer"
                >
                  <HugeiconsIcon icon={Tick01Icon} className={cn(
                                            "mr-2 h-4 w-4",
                                            value === client.id ? "opacity-100" : "opacity-0",
                                          )} />
                  {client.name}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};
