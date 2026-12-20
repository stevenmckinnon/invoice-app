/**
 * Cross-site request forgery guard for the API, used by `src/proxy.ts`.
 *
 * The session cookie is SameSite=Lax, which stops a form on another site from
 * carrying it, but not one on a same-site origin (a subdomain, a preview
 * deployment sharing the cookie). So a cookie-authenticated request that
 * changes something must come from the app's own origin. Pure, so the rule is
 * tested without a server.
 *
 * Let through:
 * - safe methods (GET, HEAD, OPTIONS)
 * - better-auth's own routes (`/api/auth/**`), which check Origin themselves
 * - the MCP endpoint, which takes only an OAuth bearer token
 * - any request with `Authorization: Bearer …` (the iOS app, which sends no
 *   cookies): a browser on another site can't attach that header without a
 *   CORS preflight, which this app never grants
 * - requests with no Origin header (curl, native clients, old browsers on a
 *   same-origin GET-turned-POST); browsers always send one on a cross-site
 *   POST, PUT, PATCH or DELETE
 * - an Origin equal to the request's own origin or one of `allowedOrigins`
 */

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export interface OriginCheckInput {
  method: string;
  pathname: string;
  /** The Origin header, if any */
  origin: string | null;
  /** The Authorization header, if any */
  authorization: string | null;
  /** The origin the request was addressed to (scheme://host[:port]) */
  requestOrigin: string;
  /** The app's public origins (BETTER_AUTH_URL and friends) */
  allowedOrigins: readonly string[];
}

const normalise = (origin: string) => {
  try {
    return new URL(origin).origin;
  } catch {
    return null;
  }
};

/** True when the request may go ahead; false means answer 403 */
export const isAllowedApiOrigin = ({
  method,
  pathname,
  origin,
  authorization,
  requestOrigin,
  allowedOrigins,
}: OriginCheckInput): boolean => {
  if (!MUTATING.has(method.toUpperCase())) return true;
  if (!pathname.startsWith("/api/")) return true;
  if (pathname.startsWith("/api/auth/") || pathname === "/api/mcp") return true;
  if (/^Bearer\s+\S/i.test(authorization ?? "")) return true;
  if (origin === null) return true;

  // "null" (a sandboxed frame, a file:// page) is present and not ours
  const sent = normalise(origin);
  if (!sent) return false;
  return [requestOrigin, ...allowedOrigins]
    .map(normalise)
    .some((allowed) => allowed === sent);
};

export const CROSS_ORIGIN_MESSAGE =
  "This request came from another site, so it was refused.";

/** The app's own public origins, from the environment */
export const appOrigins = (): string[] =>
  [
    process.env.BETTER_AUTH_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
    process.env.NODE_ENV === "development"
      ? "http://localhost:3000"
      : undefined,
  ].filter((origin): origin is string => Boolean(origin));
