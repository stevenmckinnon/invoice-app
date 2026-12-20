/**
 * The full data export holds the caller's own rows and nothing else: none of
 * another user's ids, and no key that looks like a password, token, secret
 * or hash anywhere in the document. Needs `TEST_DATABASE_URL` (see
 * invoice-tools.execute.test.ts); `getSession` is stubbed, which takes
 * `--experimental-test-module-mocks` (`pnpm test` passes it).
 */
import assert from "node:assert/strict";
import { after, before, describe, it, mock } from "node:test";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
// Must be set before anything pulls in db.ts, which reads it at module load
if (testDatabaseUrl) process.env.DATABASE_URL = testDatabaseUrl;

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
  const [{ prisma }, route] = await Promise.all([
    import("@/lib/db"),
    import("@/app/api/account/export/route"),
  ]);
  return { prisma, route };
};

/** Every key anywhere in a JSON value */
const keysOf = (value: unknown, into: string[] = []): string[] => {
  if (Array.isArray(value)) value.forEach((v) => keysOf(v, into));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      into.push(k);
      keysOf(v, into);
    }
  }
  return into;
};

describe(
  "account export",
  { skip: testDatabaseUrl ? false : "TEST_DATABASE_URL is not set" },
  () => {
    let mod: Awaited<ReturnType<typeof load>>;
    const tag = Date.now().toString(36);
    type Seeded = { user: string; client: string; invoice: string; pencil: string; chat: string };
    let a: Seeded;
    let b: Seeded;

    /** A user with a password, a session, a client, an invoice, a pencil and a chat */
    const seed = async (label: string): Promise<Seeded> => {
      const user = await mod.prisma.user.create({
        data: {
          email: `export-${label}-${tag}@example.test`,
          name: `Export ${label}`,
          fullName: `Export ${label} Person`,
          sortCode: "12-34-56",
          accountNumber: "12345678",
        },
      });
      await mod.prisma.account.create({
        data: {
          userId: user.id,
          accountId: user.id,
          providerId: "credential",
          password: `scrypt-hash-${label}`,
        },
      });
      await mod.prisma.session.create({
        data: {
          userId: user.id,
          token: `session-token-${label}-${tag}`,
          expiresAt: new Date(Date.now() + 86_400_000),
        },
      });
      const client = await mod.prisma.client.create({
        data: { userId: user.id, name: `Client ${label}`, dayRate: "450.00" },
      });
      const invoice = await mod.prisma.invoice.create({
        data: {
          userId: user.id,
          clientId: client.id,
          invoiceNumber: `EXP-${label}-${tag}`,
          invoiceDate: new Date("2026-11-02T00:00:00Z"),
          showName: `Job ${label}`,
          fullName: `Export ${label} Person`,
          email: `export-${label}-${tag}@example.test`,
          addressLine1: "1 Street",
          city: "London",
          postalCode: "N1 1AA",
          country: "UK",
          iban: "",
          swiftBic: "",
          regularRate: 0,
          overtimeRate: 0,
          perDiemRate: 0,
          travelDayRate: 0,
          subtotalLabor: 0,
          subtotalPerDiem: 0,
          subtotalTravel: 0,
          totalAmount: "900.00",
          items: {
            create: [{ description: "Work Days", quantity: 2, unitPrice: "450.00", cost: "900.00" }],
          },
          days: {
            create: [
              { date: new Date("2026-11-01T00:00:00Z"), type: "work" },
              { date: new Date("2026-11-02T00:00:00Z"), type: "work", overtimeHours: "1.5" },
            ],
          },
        },
      });
      const pencil = await mod.prisma.hold.create({
        data: { userId: user.id, clientId: client.id, showName: `Pencil ${label}`, dates: ["2027-01-10"] },
      });
      const chat = await mod.prisma.chatConversation.create({
        data: {
          id: `export-chat-${label}-${tag}`,
          userId: user.id,
          title: `Chat ${label}`,
          messages: [{ id: "m1", role: "user", parts: [{ type: "text", text: `Question ${label}` }] }],
        },
      });
      return { user: user.id, client: client.id, invoice: invoice.id, pencil: pencil.id, chat: chat.id };
    };

    before(async () => {
      mod = await load();
      a = await seed("a");
      b = await seed("b");
    });

    after(async () => {
      mock.reset();
      await mod.prisma.rateLimit.deleteMany({
        where: { key: { in: [`account-export:${a.user}`, `account-export:${b.user}`] } },
      });
      await mod.prisma.user.deleteMany({ where: { id: { in: [a.user, b.user] } } });
      await mod.prisma.$disconnect();
    });

    it("refuses when signed out", async () => {
      sessionUser = null;
      assert.equal((await mod.route.GET()).status, 401);
    });

    it("downloads the caller's own data and none of anyone else's", async () => {
      sessionUser = a.user;
      const res = await mod.route.GET();
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("Cache-Control"), "private, no-store");
      assert.match(
        res.headers.get("Content-Disposition") ?? "",
        /^attachment; filename="caley-export-\d{4}-\d{2}-\d{2}\.json"$/,
      );
      const text = await res.text();
      const data = JSON.parse(text);

      assert.equal(data.format, 1);
      assert.ok(!Number.isNaN(Date.parse(data.exportedAt)));
      assert.equal(data.account.id, a.user);
      assert.equal(data.account.email, `export-a-${tag}@example.test`);
      assert.equal(data.profile.sortCode, "12-34-56");
      assert.deepEqual(data.clients.map((c: { id: string }) => c.id), [a.client]);
      assert.deepEqual(data.invoices.map((i: { id: string }) => i.id), [a.invoice]);
      assert.deepEqual(data.pencils.map((p: { id: string }) => p.id), [a.pencil]);
      assert.deepEqual(data.chats.map((c: { id: string }) => c.id), [a.chat]);
      assert.equal(data.chats[0].messages[0].parts[0].text, "Question a");

      const invoice = data.invoices[0];
      assert.equal(invoice.totalAmount, "900");
      assert.equal(invoice.items[0].cost, "900");
      assert.equal(invoice.days.length, 2);
      assert.equal(invoice.days[1].overtimeHours, "1.5");
      assert.equal(invoice.status, "draft");
      assert.ok("paidAt" in invoice && "correctsId" in invoice && "terms" in invoice);
      assert.ok(Array.isArray(invoice.overtimeEntries) && Array.isArray(invoice.customExpenseEntries));

      for (const id of Object.values(b)) {
        assert.ok(!text.includes(id), `user B's ${id} must not appear`);
      }
      assert.ok(!text.includes("scrypt-hash"), "no password hash");
      assert.ok(!text.includes("session-token"), "no session token");

      const suspicious = keysOf(data).filter((k) => /password|token|secret|hash/i.test(k));
      assert.deepEqual(suspicious, []);
    });

    it("is limited to 5 downloads an hour", async () => {
      sessionUser = b.user;
      for (let i = 0; i < 5; i++) assert.equal((await mod.route.GET()).status, 200);
      const refused = await mod.route.GET();
      assert.equal(refused.status, 429);
      assert.ok(Number(refused.headers.get("Retry-After")) > 0);
    });
  },
);
