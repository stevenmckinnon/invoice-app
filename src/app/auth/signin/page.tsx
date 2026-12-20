"use client";
import { Suspense, useState } from "react";

import { Loading02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signIn } from "@/lib/auth-client";
import { safeCallbackUrl } from "@/lib/utils";

import {
  AuthFooter,
  AuthHeading,
  AuthNotice,
  FieldError,
  PasswordInput,
} from "../auth-ui";

const SignInForm = () => {
  const searchParams = useSearchParams();
  const rawCallback = searchParams.get("callbackUrl");
  const callbackUrl = safeCallbackUrl(rawCallback);

  const [formData, setFormData] = useState({
    // Sign-up's "Sign in instead" carries the address over
    email: searchParams.get("email") ?? "",
    password: "",
  });
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set when the account exists but its email isn't confirmed yet
  const [unverified, setUnverified] = useState<string | null>(null);

  const set =
    (field: keyof typeof formData) =>
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setFormData({ ...formData, [field]: e.target.value });
      setError(null);
    };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setUnverified(null);
    setIsLoading(true);

    try {
      const result = await signIn.email({
        email: formData.email,
        password: formData.password,
      });

      if (result.error?.code === "EMAIL_NOT_VERIFIED") {
        // better-auth has just sent a fresh link (sendOnSignIn)
        setUnverified(formData.email);
        setIsLoading(false);
        return;
      }

      if (result.error) {
        setError(
          result.error.code === "SIGNIN_RATE_LIMITED"
            ? "Too many attempts. Try again in a few minutes."
            : result.error.code === "INVALID_EMAIL_OR_PASSWORD" ||
                result.error.status === 401
              ? "That email and password don't match an account. Check both and try again."
              : result.error.message ||
                "You weren't signed in. Try again in a moment.",
        );
        setIsLoading(false);
        return;
      }

      // Signing in to authorize a connector returns where that flow resumes
      const data = result.data as { redirect?: boolean; url?: string } | null;
      // A full load, so the new session cookie is read from the start
      window.location.href =
        data?.redirect && data.url ? data.url : callbackUrl;
    } catch (error) {
      console.error("Signin exception:", error);
      setError("You weren't signed in. Check your connection and try again.");
      setIsLoading(false);
    }
  };

  return (
    <>
      <AuthHeading title="Sign in">
        {searchParams.get("reset")
          ? "Your password has been changed. Sign in with the new one."
          : rawCallback
            ? "Sign in to carry on where you were."
            : null}
      </AuthHeading>

      {unverified ? (
        <AuthNotice title="Confirm your email first">
          <p>
            We&apos;ve sent a new link to{" "}
            <span className="text-foreground font-medium">{unverified}</span>.
            Open it and you&apos;ll be signed in.
          </p>
        </AuthNotice>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            value={formData.email}
            onChange={set("email")}
            required
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={error ? "form-error" : undefined}
            className="h-11"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link
              href="/auth/forgot-password"
              className="text-primary focus-visible:ring-ring rounded-sm text-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-2"
            >
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            value={formData.password}
            onChange={set("password")}
            required
            shown={showPassword}
            onToggle={() => setShowPassword((prev) => !prev)}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={error ? "form-error" : undefined}
          />
        </div>

        <FieldError id="form-error">{error}</FieldError>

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
              Signing in
            </>
          ) : (
            "Sign in"
          )}
        </Button>
      </form>

      <AuthFooter>
        <span className="text-foreground-2">New to Caley? </span>
        <Link
          href="/auth/signup"
          className="text-primary font-medium underline-offset-4 hover:underline"
        >
          Create an account
        </Link>
      </AuthFooter>
    </>
  );
};

export default function SignInPage() {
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
      <SignInForm />
    </Suspense>
  );
}
