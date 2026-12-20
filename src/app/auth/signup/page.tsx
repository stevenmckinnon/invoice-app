"use client";
import { useState } from "react";

import { Loading02Icon, Mail01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signUp } from "@/lib/auth-client";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-policy";

import { AuthFooter, AuthHeading, FieldError, PasswordInput } from "../auth-ui";

type Errors = {
  email?: React.ReactNode;
  password?: string;
  form?: string;
};

export default function SignUpPage() {
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
  });
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  // Set once the account exists but its email still needs confirming
  const [sentTo, setSentTo] = useState<string | null>(null);

  const set =
    (field: keyof typeof formData) =>
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setFormData({ ...formData, [field]: e.target.value });
      // A field's error goes once it's being fixed
      if (field === "email" || field === "password") {
        setErrors((prev) => ({ ...prev, [field]: undefined, form: undefined }));
      }
    };

  const errorFor = (
    code: string | undefined,
    message: string | undefined,
  ): Errors => {
    switch (code) {
      case "USER_ALREADY_EXISTS":
      case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
        return {
          email: (
            <>
              There&apos;s already an account with this email.{" "}
              <Link
                href={`/auth/signin?email=${encodeURIComponent(formData.email)}`}
                className="font-medium underline underline-offset-4"
              >
                Sign in instead
              </Link>
            </>
          ),
        };
      case "DISPOSABLE_EMAIL":
        return {
          email:
            "Use an email address you'll keep. Temporary inboxes can't be used.",
        };
      case "INVALID_EMAIL":
      case "VALIDATION_ERROR":
        return { email: "Enter a full email address, like name@example.com." };
      case "PASSWORD_TOO_SHORT":
        return { password: `Use at least ${MIN_PASSWORD_LENGTH} characters.` };
      case "PASSWORD_TOO_LONG":
        return {
          password: "That password is too long. Use 128 characters or fewer.",
        };
      default:
        return {
          form:
            message || "Your account wasn't created. Try again in a moment.",
        };
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setIsLoading(true);

    try {
      const fullName = `${formData.firstName} ${formData.lastName}`.trim();

      const result = await signUp.email({
        email: formData.email,
        password: formData.password,
        name: fullName,
        firstName: formData.firstName,
        lastName: formData.lastName,
        fullName,
        // Where the verification link lands, signed in
        callbackURL: "/dashboard",
      });

      if (result.error) {
        setErrors(errorFor(result.error.code, result.error.message));
        setIsLoading(false);
        return;
      }

      // No session means the email has to be confirmed first (production)
      if (!result.data?.token) {
        setSentTo(formData.email);
        setIsLoading(false);
        return;
      }

      // A full load, so the new session cookie is read from the start
      window.location.href = "/dashboard";
    } catch (error) {
      console.error("Signup exception:", error);
      setErrors({
        form: "Your account wasn't created. Check your connection and try again.",
      });
      setIsLoading(false);
    }
  };

  if (sentTo) {
    return (
      <div role="status" className="space-y-3">
        <HugeiconsIcon
          icon={Mail01Icon}
          className="text-muted-foreground size-6"
          aria-hidden
        />
        <h1 className="text-title">Check your email</h1>
        <p className="text-foreground-2 text-sm text-pretty">
          We sent a link to{" "}
          <span className="text-foreground font-medium">{sentTo}</span>. Open it
          to confirm your email and you&rsquo;ll be signed in.
        </p>
        <p className="text-muted-foreground text-sm text-pretty">
          Nothing there? Check spam, or sign in to get a new link.
        </p>
      </div>
    );
  }

  return (
    <>
      <AuthHeading title="Create an account">
        For freelancers who bill by the day. Free while Caley is in beta.
      </AuthHeading>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-2 items-start gap-3">
          <div className="space-y-2">
            <Label htmlFor="firstName">First name</Label>
            <Input
              id="firstName"
              name="firstName"
              type="text"
              autoComplete="given-name"
              value={formData.firstName}
              onChange={set("firstName")}
              required
              className="h-11"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="lastName">Last name</Label>
            <Input
              id="lastName"
              name="lastName"
              type="text"
              autoComplete="family-name"
              value={formData.lastName}
              onChange={set("lastName")}
              required
              className="h-11"
            />
          </div>
        </div>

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
            aria-invalid={Boolean(errors.email) || undefined}
            aria-describedby={errors.email ? "email-error" : undefined}
            className="h-11"
          />
          <FieldError id="email-error">{errors.email}</FieldError>
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="new-password"
            value={formData.password}
            onChange={set("password")}
            required
            minLength={MIN_PASSWORD_LENGTH}
            shown={showPassword}
            onToggle={() => setShowPassword((prev) => !prev)}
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
              Creating your account
            </>
          ) : (
            "Create account"
          )}
        </Button>

        <p className="text-foreground-2 text-label text-pretty">
          Caley is built for freelancers in the UK for now, and works in the UK
          tax year (6 April to 5 April).
        </p>

        <p className="text-muted-foreground text-label text-pretty">
          By creating an account you agree to the{" "}
          <Link
            href="/terms"
            className="text-foreground underline underline-offset-4"
          >
            Terms
          </Link>{" "}
          and{" "}
          <Link
            href="/privacy"
            className="text-foreground underline underline-offset-4"
          >
            Privacy policy
          </Link>
          .
        </p>
      </form>

      <AuthFooter>
        <span className="text-foreground-2">Already have an account? </span>
        <Link
          href="/auth/signin"
          className="text-primary font-medium underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </AuthFooter>
    </>
  );
}
