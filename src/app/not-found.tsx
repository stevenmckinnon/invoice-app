import { cookies } from "next/headers";
import Link from "next/link";

import { Button } from "@/components/ui/button";

import type { Metadata } from "next";

export const metadata: Metadata = { title: "Page not found" };

// The session cookie's names, as src/proxy.ts reads them (production adds a
// `__Secure-` prefix). Only its presence matters: it picks the way back.
const SESSION_COOKIES = [
  "better-auth.session_token",
  "__Secure-better-auth.session_token",
];

export default async function NotFound() {
  const jar = await cookies();
  const signedIn = SESSION_COOKIES.some((name) => jar.has(name));

  return (
    <div className="flex items-center justify-center px-4 pt-20 pb-16 sm:px-6 sm:pt-28">
      <div className="bg-card rounded-surface shadow-surface w-full max-w-md p-6 sm:p-8">
        <p className="text-muted-foreground font-mono text-[0.8125rem]">404</p>
        <h1 className="text-title mt-1.5">Page not found</h1>
        <p className="text-foreground-2 mt-2 text-sm text-pretty">
          There&apos;s nothing at this address. The link may be wrong, or the
          page may have moved.
        </p>
        <div className="mt-6">
          <Button
            className="max-sm:h-11"
            nativeButton={false}
            render={
              signedIn ? (
                <Link href="/dashboard">Go to your dashboard</Link>
              ) : (
                <Link href="/">Go to the home page</Link>
              )
            }
          />
        </div>
      </div>
    </div>
  );
}
