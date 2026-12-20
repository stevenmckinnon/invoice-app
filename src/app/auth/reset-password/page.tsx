"use client";
import { Suspense, useState } from "react";

import { Loading02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { resetPassword } from "@/lib/auth-client";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-policy";

import { AuthFooter, AuthHeading, FieldError, PasswordInput } from "../auth-ui";

type Errors = { password?: string; confirm?: string; form?: string };

const ResetPasswordForm = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [shown, setShown] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Errors>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password.length < MIN_PASSWORD_LENGTH) {
      setErrors({
        password: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
      });
      return;
    }
    if (password !== confirmPassword) {
      setErrors({ confirm: "The two passwords don't match." });
      return;
    }

    setErrors({});
    setIsLoading(true);

    try {
      const result = await resetPassword({
        newPassword: password,
        token: token!,
      });

      if (result.error) {
        setErrors({
          form:
            result.error.code === "INVALID_TOKEN"
              ? "This link has expired or has already been used. Ask for a new one."
              : result.error.message ||
                "Your password wasn't changed. Try again in a moment.",
        });
        setIsLoading(false);
        return;
      }

      // Every session ends on a reset, so the next step is signing in
      router.push("/auth/signin?reset=1");
    } catch (error) {
      console.error("Reset password exception:", error);
      setErrors({
        form: "Your password wasn't changed. Check your connection and try again.",
      });
      setIsLoading(false);
    }
  };

  if (!token) {
    return (
      <>
        <AuthHeading title="This link doesn't work">
          A reset link works once, for an hour. Ask for a new one and use the
          latest email.
        </AuthHeading>
        <Button
          className="h-11 w-full font-medium"
          size="lg"
          nativeButton={false}
          render={<Link href="/auth/forgot-password">Send a new link</Link>}
        />
      </>
    );
  }

  return (
    <>
      <AuthHeading title="Choose a new password" />

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="password">New password</Label>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setErrors({});
            }}
            required
            minLength={MIN_PASSWORD_LENGTH}
            shown={shown}
            onToggle={() => setShown((prev) => !prev)}
            aria-invalid={Boolean(errors.password) || undefined}
            aria-describedby={
              errors.password ? "password-error password-hint" : "password-hint"
            }
          />
          <FieldError id="password-error">{errors.password}</FieldError>
          <p id="password-hint" className="text-muted-foreground text-label">
            At least {MIN_PASSWORD_LENGTH} characters
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="confirmPassword">Type it again</Label>
          <PasswordInput
            id="confirmPassword"
            name="confirmPassword"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              setErrors({});
            }}
            required
            minLength={MIN_PASSWORD_LENGTH}
            shown={shown}
            onToggle={() => setShown((prev) => !prev)}
            aria-invalid={Boolean(errors.confirm) || undefined}
            aria-describedby={errors.confirm ? "confirm-error" : undefined}
          />
          <FieldError id="confirm-error">{errors.confirm}</FieldError>
        </div>

        <FieldError id="form-error">{errors.form}</FieldError>

        <Button
          type="submit"
          className="h-11 w-full font-medium"
          size="lg"
          disabled={isLoading}
        >
          {isLoading ? (
            <>
              <HugeiconsIcon
                icon={Loading02Icon}
                className="animate-spin motion-reduce:animate-none"
              />
              Saving
            </>
          ) : (
            "Save new password"
          )}
        </Button>
      </form>

      <AuthFooter>
        <span className="text-foreground-2">Remembered it? </span>
        <Link
          href="/auth/signin"
          className="text-primary font-medium underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </AuthFooter>
    </>
  );
};

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-12">
          <HugeiconsIcon
            icon={Loading02Icon}
            className="text-muted-foreground size-6 animate-spin motion-reduce:animate-none"
            aria-label="Loading"
          />
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
