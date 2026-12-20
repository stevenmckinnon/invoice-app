"use client";
import { useState } from "react";

import { ArrowLeft01Icon, Loading02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestPasswordReset } from "@/lib/auth-client";

import { AuthFooter, AuthHeading, FieldError } from "../auth-ui";

const BackToSignIn = () => (
  <AuthFooter>
    <Link
      href="/auth/signin"
      className="text-primary inline-flex items-center gap-1.5 font-medium underline-offset-4 hover:underline"
    >
      <HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" />
      Back to sign in
    </Link>
  </AuthFooter>
);

const ForgotPasswordPage = () => {
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const result = await requestPasswordReset({
        email,
        redirectTo: "/auth/reset-password",
      });

      if (result.error) {
        setError(
          result.error.message ||
            "The link wasn't sent. Try again in a moment.",
        );
        setIsLoading(false);
        return;
      }

      setEmailSent(true);
      setIsLoading(false);
    } catch (error) {
      console.error("Forgot password exception:", error);
      setError("The link wasn't sent. Check your connection and try again.");
      setIsLoading(false);
    }
  };

  if (emailSent) {
    return (
      <div role="status">
        <AuthHeading title="Check your email">
          If there&apos;s an account for{" "}
          <strong className="text-foreground font-medium">{email}</strong>,
          we&apos;ve sent it a link to reset the password. The link works for an
          hour; if it doesn&apos;t arrive, check spam.
        </AuthHeading>
        <BackToSignIn />
      </div>
    );
  }

  return (
    <>
      <AuthHeading title="Reset your password">
        Enter the email you signed up with and we&apos;ll send you a link to
        choose a new password.
      </AuthHeading>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(null);
            }}
            required
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={error ? "email-error" : undefined}
            className="h-11"
          />
          <FieldError id="email-error">{error}</FieldError>
        </div>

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
              Sending
            </>
          ) : (
            "Send reset link"
          )}
        </Button>
      </form>

      <BackToSignIn />
    </>
  );
};

export default ForgotPasswordPage;
