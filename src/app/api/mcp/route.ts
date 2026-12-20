import { requireMcpAuth } from "@better-auth/mcp";
import { createMcpHandler } from "@modelcontextprotocol/server";

import { MCP_RESOURCE, auth } from "@/lib/auth";
import { hasConnection } from "@/lib/connections";
import { createCaleyMcpServer } from "@/lib/mcp-tools";

const AUTH_OPTIONS = {
  resource: MCP_RESOURCE,
  // Reading is the floor; writing is asked for too, so a new connection is
  // offered both at once
  requiredScopes: ["invoices:read"],
  challengeScopes: ["invoices:read", "invoices:write"],
};

/**
 * The answer to a request with no token: 401 with the `WWW-Authenticate`
 * challenge that points Claude at the resource metadata. Built by the same
 * middleware from a copy of the request without its credentials, so a token
 * whose connection is gone gets exactly what a signed-out request gets.
 */
const challenge = (request: Request) =>
  requireMcpAuth(
    auth,
    () => new Response(null, { status: 500 }),
    AUTH_OPTIONS,
  )(new Request(request.url, { method: "POST" }));

/**
 * Caley's MCP endpoint, for Claude on the phone and laptop. `requireMcpAuth`
 * checks the OAuth access token (signature, issuer, audience, expiry, an
 * `azp` and the scope) and hands over its claims; `sub` is the user the token
 * belongs to, so every tool runs as them and nobody else.
 *
 * A signed token stays valid for its hour whatever happens to the connection,
 * so each request also checks that the user still has a grant for the token's
 * client (`hasConnection`): after Disconnect in Settings, or a password
 * change, the next request is refused with the challenge and Claude offers
 * to reconnect.
 *
 * The default `legacy: "stateless"` also answers clients still speaking the
 * 2025 protocol, which is what Claude's apps may send.
 */
export const POST = requireMcpAuth(
  auth,
  async (request, claims) => {
    const userId = claims.sub;
    if (!userId) return new Response("Unauthorized", { status: 401 });
    // better-auth puts the client's client_id in `azp` (required above)
    const clientId = claims.azp ?? claims.client_id;
    if (typeof clientId !== "string" || !clientId) return challenge(request);
    if (!(await hasConnection(userId, clientId))) return challenge(request);
    // The scope claim is a space-separated string
    const scopes = String(claims.scope ?? "").split(" ");
    return createMcpHandler(() => createCaleyMcpServer(userId, scopes)).fetch(
      request,
    );
  },
  AUTH_OPTIONS,
);
