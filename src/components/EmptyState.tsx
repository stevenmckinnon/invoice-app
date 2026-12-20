import { HugeiconsIcon, IconSvgElement } from "@hugeicons/react";

interface EmptyStateProps {
  icon?: IconSvgElement;
  title: string;
  description?: string;
  /** Optional call to action, e.g. a create button */
  action?: React.ReactNode;
}

/**
 * Standard empty state for lists and cards: consistent copy hierarchy and
 * action placement everywhere data can be empty. Sits inside a surface; the
 * optional icon is drawn plain, in the meta colour, never in a tinted chip.
 */
export const EmptyState = ({
  icon: Icon,
  title,
  description,
  action,
}: EmptyStateProps) => (
  <div className="flex flex-col items-center px-4 py-10 text-center">
    {Icon && (
      <HugeiconsIcon
        icon={Icon}
        aria-hidden="true"
        className="text-muted-foreground mb-4 size-6"
      />
    )}
    <h3 className="text-heading">{title}</h3>
    {description && (
      <p className="text-foreground-2 mt-1 max-w-[34ch] text-sm text-pretty">
        {description}
      </p>
    )}
    {action && <div className="mt-4">{action}</div>}
  </div>
);
