/**
 * Deleting an account takes the abuse counters with it: they are keyed by
 * email address and user id, with no relation for the cascade to follow.
 *
 * Needs a database, like authz.test.ts: set `TEST_DATABASE_URL`.
 */
import { NextRequest } from "next/server";
import assert from "node:assert/strict";
import { after, before, describe, it, mock } from "node:test";

import { SIGNIN_EMAIL_RATE_LIMITS } from "@/lib/signup-guard";
import { needsDatabase } from "@/test-support/database";
import { signUp } from "@/test-support/sign-up";

let requestHeaders = new Headers();

const load = async () => {
  mock.module("next/headers", {
    namedExports: { headers: async () => requestHeaders },
  });
  const [{ prisma }, { auth }, { checkRateLimit }, route] = await Promise.all([
    import("@/lib/db"),
    import("@/lib/auth"),
    import("@/lib/rate-limit"),
    import("@/app/api/account/delete/route"),
  ]);
  return { prisma, auth, checkRateLimit, route };
};

describe("deleting an account", needsDatabase, () => {
  let mod: Awaited<ReturnType<typeof load>>;

  before(async () => {
    mod = await load();
  });

  after(async () => {
    await mod.prisma.user.deleteMany({
      where: { email: { startsWith: "delacc" } },
    });
    await mod.prisma.rateLimit.deleteMany({
      where: { key: { contains: ":delacc" } },
    });
    await mod.prisma.$disconnect();
  });

  const remove = (cookie: string, password: string) => {
    requestHeaders = new Headers({ cookie });
    return mod.route.POST(
      new NextRequest("http://localhost/api/account/delete", {
        method: "POST",
        body: JSON.stringify({ password, confirmation: "DELETE MY ACCOUNT" }),
      }),
    );
  };

  it("removes the counters that name the person, and only theirs", async () => {
    const gone = await signUp(mod.auth, "delacc-gone");
    const kept = await signUp(mod.auth, "delacc-kept");
    const emailOf = async (id: string) =>
      (await mod.prisma.user.findUniqueOrThrow({ where: { id } })).email;
    const goneEmail = await emailOf(gone.userId);
    const keptEmail = await emailOf(kept.userId);
    // As auth.ts counts a sign-in in production
    for (const email of [goneEmail, keptEmail]) {
      await mod.checkRateLimit(`email:${email}`, SIGNIN_EMAIL_RATE_LIMITS);
    }
    const counters = (text: string) =>
      mod.prisma.rateLimit.count({ where: { key: { contains: text } } });

    // A wrong password deletes nothing, counters included
    assert.equal((await remove(gone.cookie, "wrong")).status, 401);
    assert.equal(await counters(goneEmail), 1);
    assert.equal(await counters(gone.userId), 1);

    assert.equal((await remove(gone.cookie, "test-password-123")).status, 200);
    assert.equal(
      await mod.prisma.user.count({ where: { id: gone.userId } }),
      0,
    );
    assert.equal(await counters(goneEmail), 0);
    assert.equal(await counters(gone.userId), 0);
    assert.equal(await counters(keptEmail), 1);
  });
});
