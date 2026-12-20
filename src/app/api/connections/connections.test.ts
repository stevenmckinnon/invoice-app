/**
 * Connected apps belong to the person who connected them: listing shows only
 * the caller's, disconnecting removes the caller's consent and tokens and
 * nobody else's, and someone else's id answers 404. A password change or
 * reset revokes them all (`revokeAllConnections`), and `hasConnection`, which
 * `/api/mcp` asks on every request, answers no straight after. Needs `TEST_DATABASE_URL`
 * (see invoice-tools.execute.test.ts); `getSession` is stubbed, which takes
 * `--experimental-test-module-mocks` (`pnpm test` passes it).
 */
import { NextRequest } from "next/server";
import assert from "node:assert/strict";
import { after, before, describe, it, mock } from "node:test";

import { connectionName, mergeGrants } from "@/lib/connections";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
// Must be set before anything pulls in db.ts, which reads it at module load
if (testDatabaseUrl) process.env.DATABASE_URL = testDatabaseUrl;

describe("connection list rules", () => {
  it("names a client by its name, else its host, else its id", () => {
    assert.equal(connectionName({ name: "Claude", clientId: "https://claude.ai/x" }), "Claude");
    assert.equal(connectionName({ name: " ", clientId: "https://claude.ai/oauth/meta" }), "claude.ai");
    assert.equal(connectionName({ name: null, clientId: "local-client" }), "local-client");
  });

  it("merges consents and tokens into one entry per client", () => {
    const merged = mergeGrants(
      [
        { clientId: "c1", createdAt: new Date("2026-03-02T00:00:00Z"), scopes: ["invoices:read"] },
        { clientId: "c1", createdAt: new Date("2026-03-01T00:00:00Z"), scopes: ["invoices:write", "invoices:read"] },
        { clientId: "c2", createdAt: new Date("2026-04-01T00:00:00Z"), scopes: ["openid"] },
      ],
      [
        { id: "row1", clientId: "c1", name: "Claude" },
        { id: "row2", clientId: "c2", name: null },
        { id: "row3", clientId: "c3", name: "Never granted" },
      ],
    );
    assert.deepEqual(merged, [
      { id: "row2", name: "c2", connectedAt: "2026-04-01T00:00:00.000Z", scopes: ["openid"] },
      {
        id: "row1",
        name: "Claude",
        connectedAt: "2026-03-01T00:00:00.000Z",
        scopes: ["invoices:read", "invoices:write"],
      },
    ]);
  });
});

/** Who the stubbed session says is signed in; null is signed out */
let sessionUser: string | null = null;

const load = async () => {
  mock.module("next/headers", {
    exports: { headers: async () => new Headers() },
  });
  mock.module("@/lib/auth", {
    exports: {
      auth: {
        api: {
          getSession: async () =>
            sessionUser ? { user: { id: sessionUser } } : null,
        },
      },
    },
  });
  const [{ prisma }, list, one, connections] = await Promise.all([
    import("@/lib/db"),
    import("@/app/api/connections/route"),
    import("@/app/api/connections/[id]/route"),
    import("@/lib/connections"),
  ]);
  return { prisma, list, one, connections };
};

describe(
  "connection routes",
  { skip: testDatabaseUrl ? false : "TEST_DATABASE_URL is not set" },
  () => {
    let mod: Awaited<ReturnType<typeof load>>;
    const tag = Date.now().toString(36);
    let mine: string;
    let theirs: string;
    const clientRowId = `conn-client-${tag}`;
    const clientId = `https://example.test/oauth/${tag}/metadata.json`;
    const otherClientRowId = `conn-other-${tag}`;
    const otherClientId = `other-client-${tag}`;

    const del = (id: string) =>
      mod.one.DELETE(
        new NextRequest(`http://localhost/api/connections/${id}`, { method: "DELETE" }),
        { params: Promise.resolve({ id }) },
      );
    const list = async () => {
      const res = await mod.list.GET();
      assert.equal(res.status, 200);
      return ((await res.json()) as {
        connections: { id: string; name: string; connectedAt: string; scopes: string[] }[];
      }).connections;
    };

    /** A consent, a refresh token and an access token for one user and client */
    const grant = async (userId: string, client: string, label: string) => {
      const now = new Date();
      const later = new Date(now.getTime() + 60 * 60 * 1000);
      await mod.prisma.oauthConsent.create({
        data: {
          id: `consent-${label}-${tag}`,
          clientId: client,
          userId,
          scopes: ["openid", "invoices:read"],
          resources: [],
          requestedUserInfoClaims: [],
          createdAt: now,
          updatedAt: now,
        },
      });
      const refresh = await mod.prisma.oauthRefreshToken.create({
        data: {
          id: `refresh-${label}-${tag}`,
          token: `refresh-value-${label}-${tag}`,
          clientId: client,
          userId,
          scopes: ["openid", "offline_access", "invoices:read", "invoices:write"],
          resources: [],
          requestedUserInfoClaims: [],
          expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
          createdAt: now,
        },
      });
      await mod.prisma.oauthAccessToken.create({
        data: {
          id: `access-${label}-${tag}`,
          token: `access-value-${label}-${tag}`,
          clientId: client,
          userId,
          refreshId: refresh.id,
          scopes: ["invoices:read"],
          resources: [],
          requestedUserInfoClaims: [],
          expiresAt: later,
          createdAt: now,
        },
      });
    };

    const rowsFor = async (userId: string, client: string) => {
      const where = { userId, clientId: client };
      const [c, r, a] = await Promise.all([
        mod.prisma.oauthConsent.count({ where }),
        mod.prisma.oauthRefreshToken.count({ where }),
        mod.prisma.oauthAccessToken.count({ where }),
      ]);
      return c + r + a;
    };

    before(async () => {
      mod = await load();
      mine = (await mod.prisma.user.create({ data: { email: `conn-mine-${tag}@example.test` } })).id;
      theirs = (await mod.prisma.user.create({ data: { email: `conn-theirs-${tag}@example.test` } })).id;
      await mod.prisma.oauthClient.create({
        data: {
          id: clientRowId,
          clientId,
          name: "Claude",
          scopes: [],
          contacts: [],
          redirectUris: [],
          postLogoutRedirectUris: [],
          grantTypes: [],
          responseTypes: [],
        },
      });
      await mod.prisma.oauthClient.create({
        data: {
          id: otherClientRowId,
          clientId: otherClientId,
          scopes: [],
          contacts: [],
          redirectUris: [],
          postLogoutRedirectUris: [],
          grantTypes: [],
          responseTypes: [],
        },
      });
      await grant(mine, clientId, "mine");
      await grant(theirs, clientId, "theirs");
      await grant(theirs, otherClientId, "theirs-other");
    });

    after(async () => {
      mock.reset();
      await mod.prisma.user.deleteMany({ where: { id: { in: [mine, theirs] } } });
      await mod.prisma.oauthClient.deleteMany({
        where: { id: { in: [clientRowId, otherClientRowId] } },
      });
      await mod.prisma.$disconnect();
    });

    it("refuses when signed out", async () => {
      sessionUser = null;
      assert.equal((await mod.list.GET()).status, 401);
      assert.equal((await del(clientRowId)).status, 401);
    });

    it("lists only the caller's connections, by client", async () => {
      sessionUser = mine;
      const connections = await list();
      assert.equal(connections.length, 1);
      const [c] = connections;
      assert.equal(c.id, clientRowId);
      assert.equal(c.name, "Claude");
      assert.ok(!Number.isNaN(Date.parse(c.connectedAt)));
      assert.deepEqual(c.scopes, ["invoices:read", "invoices:write", "offline_access", "openid"]);

      sessionUser = theirs;
      const theirList = await list();
      assert.deepEqual(theirList.map((x) => x.id).sort(), [clientRowId, otherClientRowId].sort());
      // Named by its client id when it gives no name and the id is no URL
      assert.equal(theirList.find((x) => x.id === otherClientRowId)?.name, otherClientId);
    });

    it("a live grant for the token's client lets its access token through", async () => {
      const { hasConnection } = mod.connections;
      assert.equal(await hasConnection(mine, clientId), true);
      // Another user's grant for a client doesn't count for this user
      assert.equal(await hasConnection(mine, otherClientId), false);
      assert.equal(await hasConnection(theirs, otherClientId), true);
    });

    it("answers 404 for an id that isn't one of the caller's", async () => {
      sessionUser = mine;
      // Exists, but only for someone else
      assert.equal((await del(otherClientRowId)).status, 404);
      assert.equal(await rowsFor(theirs, otherClientId), 3);
      // Doesn't exist at all
      assert.equal((await del(`no-such-client-${tag}`)).status, 404);
    });

    it("disconnecting removes the caller's consent and tokens and leaves the other user's", async () => {
      sessionUser = mine;
      const res = await del(clientRowId);
      assert.equal(res.status, 204);
      assert.equal(await rowsFor(mine, clientId), 0);
      assert.deepEqual(await list(), []);
      // The same client, for another user: untouched
      assert.equal(await rowsFor(theirs, clientId), 3);
      // So /api/mcp refuses this user's access token at once, and not theirs
      assert.equal(await mod.connections.hasConnection(mine, clientId), false);
      assert.equal(await mod.connections.hasConnection(theirs, clientId), true);
      // And again: nothing left, so 404
      assert.equal((await del(clientRowId)).status, 404);
    });

    it("revokeConnection ends the grant; a refresh token alone counts only while live", async () => {
      const { hasConnection, revokeConnection } = mod.connections;
      await grant(mine, clientId, "mine-revoke");
      assert.equal(await hasConnection(mine, clientId), true);
      assert.equal(await revokeConnection(mine, clientRowId), true);
      assert.equal(await hasConnection(mine, clientId), false);

      // No consent: a live refresh token is enough, a revoked or expired one isn't
      const now = new Date();
      const refresh = (label: string, extra: object) =>
        mod.prisma.oauthRefreshToken.create({
          data: {
            id: `refresh-${label}-${tag}`,
            token: `refresh-value-${label}-${tag}`,
            clientId,
            userId: mine,
            scopes: ["invoices:read"],
            resources: [],
            requestedUserInfoClaims: [],
            expiresAt: new Date(now.getTime() + 60_000),
            createdAt: now,
            ...extra,
          },
        });
      await refresh("revoked", { revoked: now });
      await refresh("expired", { expiresAt: new Date(now.getTime() - 60_000) });
      assert.equal(await hasConnection(mine, clientId), false);
      await refresh("live", {});
      assert.equal(await hasConnection(mine, clientId), true);
      assert.equal(await revokeConnection(mine, clientRowId), true);
      assert.equal(await hasConnection(mine, clientId), false);
    });

    it("revoking every connection (password change or reset) touches only that user", async () => {
      await grant(mine, otherClientId, "mine-again");
      await mod.connections.revokeAllConnections(theirs);
      assert.equal(await rowsFor(theirs, clientId), 0);
      assert.equal(await rowsFor(theirs, otherClientId), 0);
      assert.equal(await rowsFor(mine, otherClientId), 3);
    });
  },
);
