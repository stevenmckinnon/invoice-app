import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import { RequestError } from "@/lib/route-error";

/**
 * The signed-in session, from the web's cookie or the iOS app's bearer
 * token. Without one it throws a 401, so call it inside the `try` whose
 * `catch` ends in `routeError`; anywhere else it would answer 500.
 */
export const requireSession = async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) throw new RequestError("Unauthorized", 401);
  return session;
};
