import {
  Loading02Icon,
  ViewIcon,
  ViewOffIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** The heading block every auth page opens with */
export const AuthHeading = ({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) => (
  <div className="mb-6 space-y-1.5">
    <h1 className="text-title text-balance">{title}</h1>
    {children ? (
      <p className="text-foreground-2 text-sm text-pretty">{children}</p>
    ) : null}
  </div>
);

/** The quiet band at the foot of the surface: the way to the other form */
export const AuthFooter = ({ children }: { children: React.ReactNode }) => (
  <p className="bg-surface-sub -mx-6 mt-8 -mb-6 border-t px-6 py-4 text-center text-sm sm:-mx-8 sm:-mb-8 sm:px-8">
    {children}
  </p>
);

/** A notice inside the form: neither an error nor a success, just news */
export const AuthNotice = ({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) => (
  <div
    role="alert"
    className="bg-surface-sub rounded-panel mb-6 space-y-1 px-4 py-3 text-sm shadow-[0_0_0_1px_var(--border)]"
  >
    <p className="font-medium">{title}</p>
    {children ? <div className="text-foreground-2">{children}</div> : null}
  </div>
);

/** An error under the field (or form) it belongs to, read out when it appears */
export const FieldError = ({
  id,
  children,
}: {
  id: string;
  children?: React.ReactNode;
}) =>
  children ? (
    <p id={id} role="alert" className="text-destructive text-label">
      {children}
    </p>
  ) : null;

/** A password input with a show/hide toggle */
export const PasswordInput = ({
  shown,
  onToggle,
  ...props
}: React.ComponentProps<typeof Input> & {
  shown: boolean;
  onToggle: () => void;
}) => (
  <div className="relative">
    <Input
      {...props}
      type={shown ? "text" : "password"}
      className="h-11 pr-11"
    />
    <button
      type="button"
      onClick={onToggle}
      className="text-muted-foreground hover:text-foreground focus-visible:ring-ring rounded-control absolute inset-y-0 right-0 flex w-11 items-center justify-center transition-colors duration-120 outline-none focus-visible:ring-2"
      aria-label={shown ? "Hide password" : "Show password"}
    >
      <HugeiconsIcon icon={shown ? ViewOffIcon : ViewIcon} className="size-4" />
    </button>
  </div>
);

/** The form's one action, with its working label while the request runs */
export const SubmitButton = ({
  loading,
  loadingLabel,
  children,
}: {
  loading: boolean;
  loadingLabel: string;
  children: React.ReactNode;
}) => (
  <Button
    type="submit"
    className="h-11 w-full font-medium"
    size="lg"
    disabled={loading}
  >
    {loading ? (
      <>
        <HugeiconsIcon
          icon={Loading02Icon}
          className="animate-spin motion-reduce:animate-none"
        />
        {loadingLabel}
      </>
    ) : (
      children
    )}
  </Button>
);

/** Shown while a form that reads the address bar is still loading */
export const AuthLoading = () => (
  <div className="flex justify-center py-12">
    <HugeiconsIcon
      icon={Loading02Icon}
      className="text-muted-foreground size-6 animate-spin motion-reduce:animate-none"
      aria-label="Loading"
    />
  </div>
);
