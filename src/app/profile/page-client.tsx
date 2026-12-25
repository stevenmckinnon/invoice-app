"use client";
import { useEffect, useRef } from "react";

import { zodResolver } from "@hookform/resolvers/zod";
import { Calendar01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { format, parseISO } from "date-fns";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { AddressFields } from "@/components/AddressFields";
import { FormSection, RequiredMark } from "@/components/FormSection";
import { LoadError } from "@/components/LoadError";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardSection } from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { type Profile, useProfile, useUpdateProfile } from "@/hooks/use-profile";
import { keepTyped } from "@/lib/profile-form";
import { hasBankDetails } from "@/lib/profile-readiness";

const CURRENCY_ITEMS = [
  { value: "GBP", label: "GBP (£)" },
  { value: "USD", label: "USD ($)" },
  { value: "EUR", label: "EUR (€)" },
  { value: "CAD", label: "CAD ($)" },
  { value: "AUD", label: "AUD ($)" },
];

/** One column for every state of the page, capped so fields don't stretch */
const COLUMN =
  "mx-auto grid w-full max-w-4xl grid-cols-1 gap-6 p-6 py-10 md:pb-8";

const profileSchema = z
  .object({
    firstName: z.string().min(1, "First name is required"),
    lastName: z.string().min(1, "Last name is required"),
    email: z.email(),
    addressLine1: z.string().min(1, "Add the first line of your address."),
    addressLine2: z.string().optional(),
    city: z.string().min(1, "Add your town or city."),
    state: z.string().optional(),
    postalCode: z.string().min(1, "Add your postcode."),
    country: z.string().min(1, "Pick your country."),
    dateOfBirth: z.string().optional(),
    iban: z.string().optional(),
    swiftBic: z.string().optional(),
    accountNumber: z.string().optional(),
    sortCode: z.string().optional(),
    bankAddress: z.string().optional(),
    currency: z.string().optional(),
  })
  // One whole pair, as invoices need (hasBankDetails). The message goes on
  // the half-filled field, or on sort code when nothing is filled in.
  .superRefine((values, ctx) => {
    if (hasBankDetails(values)) return;
    const half = (
      [
        ["sortCode", "accountNumber"],
        ["accountNumber", "sortCode"],
        ["iban", "swiftBic"],
        ["swiftBic", "iban"],
      ] as const
    ).find(
      ([filled, empty]) => values[filled]?.trim() && !values[empty]?.trim(),
    );
    ctx.addIssue({
      code: "custom",
      path: [half ? half[1] : "sortCode"],
      message: half
        ? "Fill this in too: it goes with the one beside it."
        : "Add a sort code and account number, or an IBAN and SWIFT/BIC.",
    });
  });

type ProfileFormValues = z.infer<typeof profileSchema>;

const NO_DETAILS: ProfileFormValues = {
  firstName: "",
  lastName: "",
  email: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  postalCode: "",
  country: "",
  dateOfBirth: "",
  iban: "",
  swiftBic: "",
  accountNumber: "",
  sortCode: "",
  bankAddress: "",
  currency: "GBP",
};

const formValues = (profile: Profile): ProfileFormValues => ({
  firstName: profile.firstName || "",
  lastName: profile.lastName || "",
  email: profile.email || "",
  addressLine1: profile.addressLine1 || "",
  addressLine2: profile.addressLine2 || "",
  city: profile.city || "",
  state: profile.state || "",
  postalCode: profile.postalCode || "",
  country: profile.country || "",
  dateOfBirth: profile.dateOfBirth
    ? new Date(profile.dateOfBirth).toISOString().slice(0, 10)
    : "",
  iban: profile.iban || "",
  swiftBic: profile.swiftBic || "",
  accountNumber: profile.accountNumber || "",
  sortCode: profile.sortCode || "",
  bankAddress: profile.bankAddress || "",
  currency: profile.currency || "GBP",
});

export default function ProfilePage() {
  const {
    data: profile,
    isLoading: loading,
    isError,
    refetch,
    isRefetching,
  } = useProfile();
  const updateProfileMutation = useUpdateProfile();
  const saving = updateProfileMutation.isPending;

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: NO_DETAILS,
  });

  // What the form last matched: the copy it loaded, or what was saved. A
  // field that differs from it has been typed in since
  const matched = useRef<ProfileFormValues>(NO_DETAILS);

  useEffect(() => {
    if (!profile) return;
    const fresh = formValues(profile);
    form.reset(
      keepTyped({ fresh, base: matched.current, current: form.getValues() }),
    );
    matched.current = fresh;
  }, [profile, form]);

  const onSubmit = (values: ProfileFormValues) => {
    // Combine firstName and lastName to create fullName
    const fullName = `${values.firstName} ${values.lastName}`.trim();

    updateProfileMutation.mutate(
      { ...values, name: fullName, fullName: fullName },
      // The saved copy is read back next, and may come with more typed since
      { onSuccess: () => (matched.current = values) },
    );
  };

  if (loading) {
    return (
      <div className={COLUMN}>
        <div className="flex items-end md:min-h-16">
          <Skeleton className="h-8 w-48" />
        </div>
        <Card className="gap-0 py-0">
          {[1, 2, 3].map((i) => (
            <CardSection
              key={i}
              className="grid gap-4 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-8"
            >
              <Skeleton className="h-5 w-24" />
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <Skeleton className="h-9.5 w-full" />
                  <Skeleton className="h-9.5 w-full" />
                </div>
                <Skeleton className="h-9.5 w-full" />
              </div>
            </CardSection>
          ))}
        </Card>
      </div>
    );
  }

  // No form until the profile has loaded: saving an empty one would write
  // blanks over the real details (PUT /api/profile writes every field)
  if (isError || !profile) {
    return (
      <div className={COLUMN}>
        <PageHeader title="Your details" />
        <Card className="gap-0 py-0">
          <LoadError
            title="Couldn't load your details"
            detail="Check your connection and try again. Nothing has been changed."
            onRetry={() => void refetch()}
            retrying={isRefetching}
          />
        </Card>
      </div>
    );
  }

  return (
    <div className={COLUMN}>
      <PageHeader title="Your details" />

      <Form {...form}>
        <form onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}>
          {/* One surface, a hairlined section per group, the save in the
              quiet band at the foot */}
          <Card className="gap-0 py-0">
            <FormSection title="About you">
              <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
                <FormField
                  control={form.control}
                  name="firstName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        First name
                        <RequiredMark />
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="John"
                          autoComplete="given-name"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="lastName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Last name
                        <RequiredMark />
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Doe"
                          autoComplete="family-name"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        placeholder="john@example.com"
                        {...field}
                        disabled
                      />
                    </FormControl>
                    <FormDescription>
                      Your email can&apos;t be changed here.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="dateOfBirth"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Date of birth</FormLabel>
                    <Popover>
                      <PopoverTrigger
                        render={
                          <FormControl>
                            <Button
                              variant="outline"
                              className="w-full justify-start px-3 text-left font-normal has-[>svg]:px-3 md:w-64"
                            >
                              <HugeiconsIcon
                                icon={Calendar01Icon}
                                className="text-muted-foreground"
                              />
                              {field.value ? (
                                format(parseISO(field.value), "d MMM yyyy")
                              ) : (
                                <span className="text-muted-foreground">
                                  Select date
                                </span>
                              )}
                            </Button>
                          </FormControl>
                        }
                      />
                      <PopoverContent className="w-auto p-0">
                        <Calendar
                          mode="single"
                          captionLayout="dropdown"
                          startMonth={
                            new Date(new Date().getFullYear() - 100, 0)
                          }
                          endMonth={new Date()}
                          disabled={{ after: new Date() }}
                          selected={
                            field.value ? parseISO(field.value) : undefined
                          }
                          onSelect={(date) =>
                            field.onChange(
                              date ? format(date, "yyyy-MM-dd") : "",
                            )
                          }
                          autoFocus
                        />
                      </PopoverContent>
                    </Popover>
                    <FormDescription>
                      Optional. Some clients ask for it on international
                      payments.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </FormSection>

            <FormSection title="Address">
              <AddressFields control={form.control} required />
            </FormSection>

            {/* Either pair is enough: a UK client pays by sort code, one abroad by IBAN */}
            <FormSection
              title="Bank details"
              description="Add a sort code and account number, an IBAN and SWIFT/BIC, or both. Invoices show whichever you fill in."
            >
              <FormField
                control={form.control}
                name="currency"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Currency
                      <RequiredMark />
                    </FormLabel>
                    <Select
                      items={CURRENCY_ITEMS}
                      onValueChange={field.onChange}
                      defaultValue={field.value}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full md:w-64">
                          <SelectValue placeholder="Select currency" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {CURRENCY_ITEMS.map(({ value, label }) => (
                          <SelectItem key={value} value={value}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* items-start on every row: an error line under one field
                  would otherwise stretch its neighbour and push its input down */}
              <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
                <FormField
                  control={form.control}
                  name="sortCode"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Sort code</FormLabel>
                      <FormControl>
                        <Input placeholder="12-34-56" {...field} />
                      </FormControl>
                      <FormDescription>For UK payments</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="accountNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Account number</FormLabel>
                      <FormControl>
                        <Input placeholder="12345678" {...field} />
                      </FormControl>
                      <FormDescription>For UK payments</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
                <FormField
                  control={form.control}
                  name="iban"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>IBAN</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="GB29 NWBK 6016 1331 9268 19"
                          {...field}
                        />
                      </FormControl>
                      <FormDescription>
                        For international payments
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="swiftBic"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>SWIFT/BIC</FormLabel>
                      <FormControl>
                        <Input placeholder="NWBKGB2L" {...field} />
                      </FormControl>
                      <FormDescription>Goes with the IBAN</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="bankAddress"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Bank address</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Bank branch address (optional)"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </FormSection>

            <CardSection
              tone="sub"
              className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"
            >
              <Button
                type="button"
                variant="outline"
                nativeButton={false}
                render={<Link href="/dashboard">Cancel</Link>}
              />
              <Button type="submit" disabled={saving}>
                {saving ? "Saving…" : "Save details"}
              </Button>
            </CardSection>
          </Card>
        </form>
      </Form>
    </div>
  );
}
