/**
 * Apps connected to Caley through OAuth (the MCP connector: Claude on the
 * phone or laptop). better-auth's oauth-provider keeps three kinds of row per
 * user and client: `oauthConsent` (the user said yes), `oauthRefreshToken`
 * (30 days, rotated on every use, so an active connector stays connected
 * indefinitely) and `oauthAccessToken` (opaque access tokens only; the
 * connector's tokens for `/api/mcp` are JWTs, which aren't stored).
 *
 * The plugin's own `/oauth2/delete-consent` removes only the consent row and
 * leaves the tokens working, so revoking is done here, through Prisma, always
 * scoped to one user. Deleting the refresh tokens is what ends a connection:
 * the refresh grant looks the token up by value and answers `invalid_grant`
 * when the row is gone. An access token already issued is a signed JWT, so
 * its signature stays good until it expires (an hour at most); `/api/mcp`
 * therefore also asks `hasConnection` on every request, and a disconnected
 * app's token is refused at once.
 */
import { prisma } from "@/lib/db";

export interface Connection {
  /** The OAuth client's row id (not its client_id, which can be a URL) */
  id: string;
  name: string;
  connectedAt: string;
  scopes: string[];
}

/** What a client calls itself, else the host of its client_id, else the id */
export const connectionName = (client: {
  name: string | null;
  clientId: string;
}) => {
  const name = client.name?.trim();
  if (name) return name;
  try {
    const host = new URL(client.clientId).host;
    if (host) return host;
  } catch {
    // Not a URL: a client registered by hand
  }
  return client.clientId;
};

interface Grant {
  clientId: string;
  createdAt: Date;
  scopes: string[];
}

/**
 * One connection per client, from the user's consents and live tokens: the
 * earliest grant is when it was connected, and the scopes are everything
 * granted. Pure, so the merge can be tested without a database.
 */
export const mergeGrants = (
  grants: Grant[],
  clients: { id: string; clientId: string; name: string | null }[],
): Connection[] => {
  const byClient = new Map<string, { first: Date; scopes: Set<string> }>();
  for (const grant of grants) {
    const entry = byClient.get(grant.clientId);
    if (!entry) {
      byClient.set(grant.clientId, {
        first: grant.createdAt,
        scopes: new Set(grant.scopes),
      });
      continue;
    }
    if (grant.createdAt < entry.first) entry.first = grant.createdAt;
    for (const scope of grant.scopes) entry.scopes.add(scope);
  }

  const connections: Connection[] = [];
  for (const client of clients) {
    const entry = byClient.get(client.clientId);
    if (!entry) continue;
    connections.push({
      id: client.id,
      name: connectionName(client),
      connectedAt: entry.first.toISOString(),
      scopes: [...entry.scopes].sort(),
    });
  }
  // Newest first, as the sessions list is
  return connections.sort((a, b) => b.connectedAt.localeCompare(a.connectedAt));
};

/** Every app this user has granted access to, by consent or a live token */
export const listConnections = async (
  userId: string,
  now = new Date(),
): Promise<Connection[]> => {
  const live = { userId, revoked: null, expiresAt: { gt: now } };
  const select = { clientId: true, createdAt: true, scopes: true } as const;
  const [consents, refreshTokens, accessTokens] = await Promise.all([
    prisma.oauthConsent.findMany({ where: { userId }, select }),
    prisma.oauthRefreshToken.findMany({ where: live, select }),
    prisma.oauthAccessToken.findMany({ where: live, select }),
  ]);
  const grants = [...consents, ...refreshTokens, ...accessTokens];
  if (grants.length === 0) return [];
  const clients = await prisma.oauthClient.findMany({
    where: { clientId: { in: [...new Set(grants.map((g) => g.clientId))] } },
    select: { id: true, clientId: true, name: true },
  });
  return mergeGrants(grants, clients);
};

/**
 * Whether this user still has a live grant for this OAuth client (its
 * `client_id`, the access token's `azp`): a consent, or a refresh token that
 * is neither revoked nor expired. Disconnecting, or a password change, deletes
 * both, so `/api/mcp` refuses an access token issued before. Usually one
 * indexed query: the consent is there for as long as the app is connected.
 */
export const hasConnection = async (
  userId: string,
  clientId: string,
  now = new Date(),
): Promise<boolean> => {
  const consent = await prisma.oauthConsent.findFirst({
    where: { userId, clientId },
    select: { id: true },
  });
  if (consent) return true;
  const refreshToken = await prisma.oauthRefreshToken.findFirst({
    where: { userId, clientId, revoked: null, expiresAt: { gt: now } },
    select: { id: true },
  });
  return refreshToken !== null;
};

/**
 * Removes one client's access for this user: its consent, refresh tokens and
 * stored access tokens. Answers false when the user has no connection with
 * that client (or it doesn't exist), so the route can answer 404 without
 * saying whether it exists for someone else.
 */
export const revokeConnection = async (
  userId: string,
  id: string,
): Promise<boolean> => {
  const client = await prisma.oauthClient.findUnique({
    where: { id },
    select: { clientId: true },
  });
  if (!client) return false;
  const where = { userId, clientId: client.clientId };
  const [accessTokens, refreshTokens, consents] = await prisma.$transaction([
    prisma.oauthAccessToken.deleteMany({ where }),
    prisma.oauthRefreshToken.deleteMany({ where }),
    prisma.oauthConsent.deleteMany({ where }),
  ]);
  // Nothing of this user's was there: the same answer as an unknown id
  return accessTokens.count + refreshTokens.count + consents.count > 0;
};

/**
 * Removes every app's access for this user. Run on a password change or
 * reset, which is what someone does when they think their account has been
 * taken: whoever approved a connector in their browser loses it too.
 */
export const revokeAllConnections = async (userId: string) => {
  const where = { userId };
  await prisma.$transaction([
    prisma.oauthAccessToken.deleteMany({ where }),
    prisma.oauthRefreshToken.deleteMany({ where }),
    prisma.oauthConsent.deleteMany({ where }),
  ]);
};
