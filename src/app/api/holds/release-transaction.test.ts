/**
 * Releasing a pencil decides and writes in one transaction.
 *
 * The release reads the user's pencils, works out which 2nds move up, deletes
 * one and promotes the others. If the read is outside the transaction, two
 * releases at once can each decide from a list the other is about to change.
 * So the route and `releasePencil` (the assistant's and the connector's way
 * in) must do all three on the transaction's own client, and none of them on
 * the shared one.
 *
 * Needs a database, like holds.test.ts: set `TEST_DATABASE_URL`.
 */
import { NextRequest } from "next/server";
import assert from "node:assert/strict";
import { after, afterEach, before, describe, it, mock } from "node:test";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

// Must be set before anything pulls in db.ts, which reads it at module load
if (testDatabaseUrl) process.env.DATABASE_URL = testDatabaseUrl;

let requestHeaders = new Headers();

const load = async () => {
  mock.module("next/headers", {
    namedExports: { headers: async () => requestHeaders },
  });
  const [{ prisma }, { auth }, holdRoute, holdTools] = await Promise.all([
    import("@/lib/db"),
    import("@/lib/auth"),
    import("@/app/api/holds/[id]/route"),
    import("@/lib/hold-tools"),
  ]);
  return { prisma, auth, holdRoute, holdTools };
};

type Method = (...args: unknown[]) => unknown;

describe(
  "releasing a pencil in one transaction",
  { skip: testDatabaseUrl ? false : "TEST_DATABASE_URL is not set" },
  () => {
    let mod: Awaited<ReturnType<typeof load>>;
    let userId: string;
    let cookie: string;
    let clientId: string;
    let restore: (() => void)[] = [];

    /**
     * Counts what the release does on the shared client. Prisma's delegates
     * are proxies, which `mock.method` can't wrap, so they are swapped by hand.
     */
    const watch = () => {
      const seen = { transactions: [] as unknown[], outside: [] as string[] };
      const client = mod.prisma as unknown as Record<string, Method>;
      const hold = mod.prisma.hold as unknown as Record<string, Method>;
      const swap = (
        target: Record<string, Method>,
        name: string,
        note: (args: unknown[]) => void,
      ) => {
        const real = target[name]!;
        target[name] = (...args: unknown[]) => {
          note(args);
          return real.apply(target, args);
        };
        restore.push(() => {
          target[name] = real;
        });
      };
      swap(client, "$transaction", ([arg]) => seen.transactions.push(arg));
      for (const name of ["findMany", "delete", "updateMany"]) {
        swap(hold, name, () => seen.outside.push(name));
      }
      return seen;
    };

    /** A 1st pencil and a 2nd on the same date, so a release promotes */
    const firstAndSecond = async (date: string) => {
      const make = (showName: string, rank: number) =>
        mod.prisma.hold.create({
          data: { userId, clientId, showName, dates: [date], rank },
          select: { id: true },
        });
      const first = await make("First", 1);
      const second = await make("Second", 2);
      return { first: first.id, second: second.id };
    };

    const rankOf = async (id: string) =>
      (await mod.prisma.hold.findUnique({ where: { id } }))?.rank;

    const assertOneTransaction = (seen: ReturnType<typeof watch>) => {
      assert.equal(seen.transactions.length, 1, "one transaction");
      assert.equal(
        typeof seen.transactions[0],
        "function",
        "an interactive transaction, not a batch",
      );
      assert.deepEqual(seen.outside, [], "nothing on the shared client");
    };

    before(async () => {
      mod = await load();
      const { headers, response } = await mod.auth.api.signUpEmail({
        body: {
          email: `release-tx-${Date.now()}@example.test`,
          password: "test-password-123",
          name: "release-tx",
        },
        returnHeaders: true,
      });
      userId = response.user.id;
      cookie = headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; ");
      clientId = (
        await mod.prisma.client.create({
          data: { userId, name: "WWE", dayRate: 500 },
        })
      ).id;
    });

    afterEach(() => {
      for (const undo of restore) undo();
      restore = [];
    });

    after(async () => {
      if (!mod) return;
      if (userId) await mod.prisma.user.delete({ where: { id: userId } });
      await mod.prisma.$disconnect();
    });

    it("the route reads, deletes and promotes on the transaction", async () => {
      const { first, second } = await firstAndSecond("2027-03-01");
      const seen = watch();

      requestHeaders = new Headers({ cookie });
      const res = await mod.holdRoute.DELETE(
        new NextRequest(`http://localhost/api/holds/${first}`, {
          method: "DELETE",
        }),
        { params: Promise.resolve({ id: first }) },
      );

      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), { promoted: [second] });
      assertOneTransaction(seen);
      assert.equal(await rankOf(first), undefined);
      assert.equal(await rankOf(second), 1);
    });

    it("the route still answers 404 for a pencil that isn't there", async () => {
      requestHeaders = new Headers({ cookie });
      const res = await mod.holdRoute.DELETE(
        new NextRequest("http://localhost/api/holds/nope", {
          method: "DELETE",
        }),
        { params: Promise.resolve({ id: "nope" }) },
      );

      assert.equal(res.status, 404);
      assert.deepEqual(await res.json(), { error: "Not found" });
    });

    it("releasePencil reads, deletes and promotes on the transaction", async () => {
      const { first, second } = await firstAndSecond("2027-03-08");
      const seen = watch();

      const result = await mod.holdTools.releasePencil(userId, {
        id: first,
        confirmed: true,
      });

      assert.ok("success" in result && result.success);
      assertOneTransaction(seen);
      assert.equal(await rankOf(first), undefined);
      assert.equal(await rankOf(second), 1);
    });

    it("releasePencil changes nothing until it is confirmed", async () => {
      const { first, second } = await firstAndSecond("2027-03-15");

      const result = await mod.holdTools.releasePencil(userId, {
        id: first,
        confirmed: false,
      });

      assert.ok("needsConfirmation" in result && result.needsConfirmation);
      assert.equal(await rankOf(first), 1);
      assert.equal(await rankOf(second), 2);
    });
  },
);
