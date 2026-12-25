import { headers } from "next/headers";

import { auth } from "@/lib/auth";

/**
 * better-auth serves the session, the user's name and photo included, from a
 * signed cookie for up to five minutes. After writing to `User` directly,
 * pass the response through here so it carries a fresh one. An app signed in
 * by bearer token has no such cookie, so its response is left alone.
 */
export const refreshSessionCookie = async <T extends Response>(
  response: T,
): Promise<T> => {
  const requestHeaders = await headers();
  if (!requestHeaders.has("cookie")) return response;
  const { headers: fresh } = await auth.api.getSession({
    headers: requestHeaders,
    query: { disableCookieCache: true },
    returnHeaders: true,
  });
  for (const cookie of fresh.getSetCookie()) {
    response.headers.append("set-cookie", cookie);
  }
  return response;
};
