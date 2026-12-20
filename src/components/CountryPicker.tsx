"use client";

import * as React from "react";

import { ArrowUpDownIcon, Tick01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import countries from "world-countries";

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
import { cn } from "@/lib/utils";

// Transform countries data
const countryOptions = countries
  .map((country) => ({
    value: country.name.common,
    label: country.name.common,
    flag: country.flag,
    code: country.cca2,
  }))
  .sort((a, b) => a.label.localeCompare(b.label));

interface CountryPickerProps {
  value?: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** Passed on by FormControl, so the field's label names the picker */
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

export function CountryPicker({
  value,
  onChange,
  disabled,
  ...control
}: CountryPickerProps) {
  const [open, setOpen] = React.useState(false);

  const selectedCountry = countryOptions.find(
    (country) => country.value === value,
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between px-3 font-normal has-[>svg]:px-3"
            disabled={disabled}
            {...control}
          />
        }
      >
        {selectedCountry ? (
          <span className="flex min-w-0 items-center gap-2">
            <span aria-hidden="true">{selectedCountry.flag}</span>
            <span className="truncate">{selectedCountry.label}</span>
          </span>
        ) : (
          <span className="text-muted-foreground">Select country…</span>
        )}
        <HugeiconsIcon
          icon={ArrowUpDownIcon}
          className="text-muted-foreground ml-2 size-4 shrink-0"
        />
      </PopoverTrigger>
      <PopoverContent className="w-full p-0" align="start">
        <Command>
          <CommandInput
            placeholder="Search countries…"
            aria-label="Search countries"
          />
          <CommandList>
            <CommandEmpty>No country found.</CommandEmpty>
            <CommandGroup>
              {countryOptions.map((country) => (
                <CommandItem
                  key={country.code}
                  value={country.label}
                  onSelect={() => {
                    onChange(country.value);
                    setOpen(false);
                  }}
                >
                  <HugeiconsIcon
                    icon={Tick01Icon}
                    className={cn(
                      "text-primary mr-2 size-4",
                      value === country.value ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="mr-2" aria-hidden="true">
                    {country.flag}
                  </span>
                  {country.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
