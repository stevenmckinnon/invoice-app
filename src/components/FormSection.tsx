import { useId } from "react";

import { cn } from "@/lib/utils";

interface FormSectionProps {
  title: string;
  /** One short line under the heading: what the section is for */
  description?: React.ReactNode;
  /** "aside" puts the heading in a left column from md up (pages);
      "stacked" keeps it above the fields (dialogs, narrow columns) */
  layout?: "aside" | "stacked";
  /** Right of the heading on stacked sections, or under it on aside ones */
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/**
 * One group of a form, as a section of a surface: sections sit side by side
 * inside one `<Card className="gap-0 py-0">` and are divided by hairlines
 * (the `surface-section` utility), never stacked as separate cards. On a
 * page the heading takes a left column so every field starts on the same
 * line; in a dialog it sits above the fields.
 */
export const FormSection = ({
  title,
  description,
  layout = "aside",
  action,
  className,
  children,
}: FormSectionProps) => {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        "surface-section",
        layout === "aside" &&
          "grid gap-4 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-8",
        layout === "stacked" && "space-y-4",
        className,
      )}
    >
      <div
        className={cn(
          layout === "stacked" && "flex items-start justify-between gap-4",
        )}
      >
        <div className="min-w-0">
          <h2 id={headingId} className="text-heading">
            {title}
          </h2>
          {description && (
            <p className="text-muted-foreground text-label mt-1 text-pretty">
              {description}
            </p>
          )}
        </div>
        {action && (
          <div className={cn(layout === "aside" && "mt-3")}>{action}</div>
        )}
      </div>
      <div className="min-w-0 space-y-4">{children}</div>
    </section>
  );
};

/** The muted "Required" after a field's label, as the design writes it */
export const RequiredMark = () => (
  <span className="text-muted-foreground font-normal">Required</span>
);
