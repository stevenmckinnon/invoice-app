import Link from "next/link";

import CaleyLogo from "@/components/CaleyLogo";

/**
 * One frame for sign up, sign in, forgot and reset password: the logo, then
 * one calm surface holding the form, centred on the canvas. The dark side
 * panel that used to fill the left half is gone: on the warm canvas it was a
 * second, louder brand, and its picture of an older invoice no longer matched
 * the product. What Caley is lives on the home page the logo links to.
 */
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh w-full flex-col items-center px-4 py-10 sm:justify-center sm:px-6 sm:py-16">
      <Link
        href="/"
        className="focus-visible:ring-ring rounded-control mb-6 flex w-fit items-center gap-2 outline-none focus-visible:ring-2"
        aria-label="Caley home"
      >
        <CaleyLogo className="size-7" />
        <span className="text-[1.0625rem] font-semibold tracking-[-0.015em]">
          Caley
        </span>
      </Link>
      <div className="bg-card rounded-surface shadow-surface w-full max-w-[25rem] overflow-hidden p-6 sm:p-8">
        {children}
      </div>
    </div>
  );
}
