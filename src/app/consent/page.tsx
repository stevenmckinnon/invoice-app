import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";

import { ConsentForm } from "@/app/consent/consent-form";
import CaleyLogo from "@/components/CaleyLogo";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const metadata = { title: "Connect to Caley" };

/** What each scope lets the app do, in words a person would use */
const SCOPE_TEXT: Record<string, string> = {
  "invoices:read": "See your clients and invoices, including amounts",
  "invoices:write":
    "Create and edit draft invoices, and pencil or release dates in your Diary",
  offline_access: "Stay connected until you disconnect it",
  openid: "Know which Caley account this is",
  profile: "Know your name",
};

const Page = async ({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) => {
  const params = await searchParams;
  const query = new URLSearchParams();
  // The signed query repeats some keys (ba_param), so keep every value
  for (const [key, value] of Object.entries(params)) {
    for (const item of [value].flat()) {
      if (item !== undefined) query.append(key, item);
    }
  }

  // The query is signed by the authorization server: a changed or stale one
  // would let a link choose which scopes get approved
  const { secret } = await auth.$context;
  const valid = await verifyOAuthQueryParams(query.toString(), secret);

  const clientId = query.get("client_id") ?? "";
  const client = valid
    ? await prisma.oauthClient.findUnique({
        where: { clientId },
        select: { name: true, uri: true },
      })
    : null;
  const scopes = (query.get("scope") ?? "").split(" ").filter(Boolean);

  // A client's name is whatever it says it is; the address it's at is not
  let host = clientId;
  try {
    host = new URL(clientId).host;
  } catch {
    // Not a URL: show it as given
  }

  // ConditionalLayout already wraps this route in <main>. Same frame as the
  // sign-in pages: the logo, then one surface on the canvas
  return (
    <div className="flex min-h-dvh w-full flex-col items-center px-4 py-10 sm:justify-center sm:px-6 sm:py-16">
      <div className="mb-6 flex items-center gap-2">
        <CaleyLogo className="size-7" />
        <span className="text-[1.0625rem] font-semibold tracking-[-0.015em]">
          Caley
        </span>
      </div>
      <div className="bg-card rounded-surface shadow-surface w-full max-w-[28rem] overflow-hidden">
        {valid ? (
          <>
            <div className="p-6 sm:p-8">
              <h1 className="text-title text-balance">
                Connect {client?.name ?? host} to Caley?
              </h1>
              {client?.name && client.name !== host && (
                <p className="text-muted-foreground mt-1.5 font-mono text-[0.8125rem]">
                  {host}
                </p>
              )}
              <p className="text-foreground-2 mt-6 text-sm">
                It will be able to:
              </p>
              <ul className="mt-2 divide-y border-y text-sm">
                {scopes.map((scope) => (
                  <li key={scope} className="flex gap-2.5 py-2.5">
                    <span
                      aria-hidden
                      className="bg-primary mt-[7px] size-[5px] shrink-0 rounded-full"
                    />
                    {SCOPE_TEXT[scope] ?? scope}
                  </li>
                ))}
              </ul>
              <p className="text-muted-foreground text-label mt-4 text-pretty">
                {scopes.includes("invoices:write")
                  ? "It can't send an invoice, mark one paid or delete one: drafts are for you to review and send."
                  : "It can't change or delete anything."}{" "}
                You can disconnect it at any time in Settings, under Connected
                apps.
              </p>
            </div>
            <ConsentForm />
          </>
        ) : (
          <div className="p-6 sm:p-8">
            <h1 className="text-title">This link has expired</h1>
            <p className="text-foreground-2 mt-2 text-sm text-pretty">
              Start the connection again from the app you were setting up.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Page;
