/**
 * Invoice numbers are unique per user, not across the whole database.
 *
 * Regression tests: with a global unique index, a second user saving INV-2601
 * failed with a Prisma error, which also revealed that the number existed in
 * someone else's account, and `generateNextInvoiceNumber` skipped numbers
 * other users had taken.
 *
 * Runs the real route handlers against real better-auth sessions, so it needs
 * `TEST_DATABASE_URL` (see authz.test.ts). Only `next/headers` is mocked.
 */
import { NextRequest } from "next/server";
import assert from "node:assert/strict";
import { after, before, describe, it, mock } from "node:test";

import { needsDatabase } from "@/test-support/database";
import { testInvoiceBody } from "@/test-support/invoice-body";
import { signUp } from "@/test-support/sign-up";

/** What the mocked `headers()` hands the route — set per request */
let requestHeaders = new Headers();

const load = async () => {
  mock.module("next/headers", {
    namedExports: { headers: async () => requestHeaders },
  });
  const [{ prisma }, { auth }, invoicesRoute, invoiceRoute, numbering] =
    await Promise.all([
      import("@/lib/db"),
      import("@/lib/auth"),
      import("@/app/api/invoices/route"),
      import("@/app/api/invoices/[id]/route"),
      import("@/lib/invoice-number"),
    ]);
  return { prisma, auth, invoicesRoute, invoiceRoute, numbering };
};

const params = (id: string) => ({ params: Promise.resolve({ id }) });

// Unique to this run, so leftovers from a crashed run can't collide
const run = Date.now().toString().slice(-6);
const shared = `SHARE-${run}-01`;

describe(
  "invoice numbers are unique per user",
  needsDatabase,
  () => {
    let mod: Awaited<ReturnType<typeof load>>;
    const userIds: string[] = [];
    let alice: { userId: string; cookie: string };
    let bob: { userId: string; cookie: string };
    /** Each user's client, by their cookie: days are priced at its rate */
    const clientIds = new Map<string, string>();

    /** Signs a user up with a client of their own */
    const signUpUser = async (label: string) => {
      const user = await signUp(mod.auth, `numbering-${label}`);
      userIds.push(user.userId);
      const client = await mod.prisma.client.create({
        data: { userId: user.userId, name: label, dayRate: 500 },
      });
      clientIds.set(user.cookie, client.id);
      return user;
    };

    const invoiceBody = (cookie: string, invoiceNumber: string) =>
      testInvoiceBody({ invoiceNumber, clientId: clientIds.get(cookie)! });

    const post = (cookie: string, invoiceNumber: string) => {
      requestHeaders = new Headers({ cookie });
      return mod.invoicesRoute.POST(
        new NextRequest("http://localhost/api/invoices", {
          method: "POST",
          body: JSON.stringify(invoiceBody(cookie, invoiceNumber)),
        }),
      );
    };

    const put = (cookie: string, id: string, invoiceNumber: string) => {
      requestHeaders = new Headers({ cookie });
      return mod.invoiceRoute.PUT(
        new NextRequest(`http://localhost/api/invoices/${id}`, {
          method: "PUT",
          body: JSON.stringify(invoiceBody(cookie, invoiceNumber)),
        }),
        params(id),
      );
    };

    before(async () => {
      mod = await load();
      alice = await signUpUser("alice");
      bob = await signUpUser("bob");
    });

    after(async () => {
      mock.reset();
      if (!mod) return;
      // Invoices and children cascade from the user
      await mod.prisma.user.deleteMany({ where: { id: { in: userIds } } });
    });

    it("lets two users each have the same number", async () => {
      assert.equal((await post(alice.cookie, shared)).status, 201);
      assert.equal((await post(bob.cookie, shared)).status, 201);

      const owners = await mod.prisma.invoice.findMany({
        where: { invoiceNumber: shared },
        select: { userId: true },
      });
      assert.deepEqual(
        owners.map((o) => o.userId).sort(),
        [alice.userId, bob.userId].sort(),
      );
    });

    it("refuses a user's second invoice with a number they've used", async () => {
      const res = await post(alice.cookie, shared);
      assert.equal(res.status, 400);
      assert.deepEqual(await res.json(), {
        error: `You already have an invoice numbered ${shared}.`,
      });
      assert.equal(
        await mod.prisma.invoice.count({
          where: { userId: alice.userId, invoiceNumber: shared },
        }),
        1,
      );
    });

    it("refuses renaming an invoice to a number the user already has", async () => {
      const other = `SHARE-${run}-02`;
      const created = await post(alice.cookie, other);
      const { id } = await created.json();

      const res = await put(alice.cookie, id, shared);
      assert.equal(res.status, 400);
      assert.deepEqual(await res.json(), {
        error: `You already have an invoice numbered ${shared}.`,
      });

      // The failed transaction must leave the invoice, its days and its
      // lines intact (a day invoice always has the five standard lines)
      const invoice = await mod.prisma.invoice.findUniqueOrThrow({
        where: { id },
        include: { items: true, days: true },
      });
      assert.equal(invoice.invoiceNumber, other);
      assert.equal(invoice.days.length, 1);
      assert.equal(invoice.items.length, 5);
    });

    it("lets a user rename an invoice to a number only someone else has", async () => {
      const bobOnly = `BOB-${run}-01`;
      assert.equal((await post(bob.cookie, bobOnly)).status, 201);

      const created = await post(alice.cookie, `ALICE-${run}-01`);
      const { id } = await created.json();
      assert.equal((await put(alice.cookie, id, bobOnly)).status, 200);
    });

    it("numbers from the user's own invoices, ignoring other accounts", async () => {
      const carol = await signUpUser("carol");
      const dave = await signUpUser("dave");
      assert.equal((await post(carol.cookie, `NUM-${run}-01`)).status, 201);
      // Dave already holds the number Carol would get next
      assert.equal((await post(dave.cookie, `NUM-${run}-02`)).status, 201);

      assert.equal(
        await mod.numbering.generateNextInvoiceNumber(carol.userId),
        `NUM-${run}-02`,
      );
    });
  },
);
