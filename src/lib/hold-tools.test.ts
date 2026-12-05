/**
 * The assistant's pencil tools: they keep to the Diary's rules (clashes,
 * promotion on release, a confirmed job is its invoice's) and never reach
 * another user's pencils or clients.
 *
 * Needs a scratch database like invoice-tools.execute.test.ts: set
 * `TEST_DATABASE_URL` (the suite skips without it).
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

// Must be set before anything pulls in db.ts, which reads it at module load
if (testDatabaseUrl) process.env.DATABASE_URL = testDatabaseUrl;

const load = async () => {
  const [
    holdTools,
    { buildInvoiceTools, createInvoiceDraftInput },
    { prisma },
  ] = await Promise.all([
    import("@/lib/hold-tools"),
    import("@/lib/invoice-tools"),
    import("@/lib/db"),
  ]);
  return { ...holdTools, buildInvoiceTools, createInvoiceDraftInput, prisma };
};

const TODAY = "2026-12-05";

const profile = {
  fullName: "Test Freelancer",
  addressLine1: "1 Test Street",
  city: "Glasgow",
  postalCode: "G1 1AA",
  country: "United Kingdom",
  iban: "GB00TEST00000000000000",
  swiftBic: "TESTGB2L",
  accountNumber: null,
  sortCode: null,
  bankAddress: null,
  addressLine2: null,
  state: null,
  name: null,
};

interface Pencil {
  id: string;
  job: string;
  state: string;
  rank?: string;
  dates: string[];
  when: string;
  clashesWith?: string[];
  needs?: string;
  invoice?: { number: string; status: string };
}
type Answer = {
  error?: string;
  success?: boolean;
  pencil?: Pencil;
  needsConfirmation?: boolean;
  wouldMoveUpTo1st?: string[];
  movedUpTo1st?: string[];
};

describe(
  "pencil tools",
  { skip: testDatabaseUrl ? false : "TEST_DATABASE_URL is not set" },
  () => {
    let mod: Awaited<ReturnType<typeof load>>;
    let mine: string;
    let theirs: string;
    let clientId: string;
    let theirClientId: string;

    const pencil = async (
      showName: string,
      dates: string[],
      rank: 1 | 2 = 1,
      userId = mine,
      client = clientId,
    ) =>
      (await mod.createPencil(
        userId,
        mod.createPencilInput.parse({
          clientId: client,
          showName,
          dates,
          rank,
        }),
        TODAY,
      )) as Answer;

    const list = async (userId = mine, includePast = false) =>
      (await mod.listPencils(userId, { includePast }, TODAY))
        .pencils as Pencil[];

    const draftFrom = async (holdId: string, days: string[]) => {
      const tools = mod.buildInvoiceTools({
        userId: mine,
        email: "test@example.test",
        user: profile,
        profileComplete: true,
        currency: "GBP",
        sym: "£",
      });
      return (await tools.createInvoiceDraft.execute!(
        mod.createInvoiceDraftInput.parse({
          showName: "From a pencil",
          invoiceDate: TODAY,
          holdId,
          days: days.map((date) => ({ date, type: "work" })),
        }) as never,
        { toolCallId: "test", messages: [] } as never,
      )) as { error?: string; invoiceId?: string; confirmedPencil?: boolean };
    };

    before(async () => {
      mod = await load();
      const tag = Date.now().toString(36);
      mine = (
        await mod.prisma.user.create({
          data: { email: `pencil-mine-${tag}@example.test`, ...profile },
        })
      ).id;
      theirs = (
        await mod.prisma.user.create({
          data: { email: `pencil-theirs-${tag}@example.test` },
        })
      ).id;
      clientId = (
        await mod.prisma.client.create({
          data: { userId: mine, name: "Mallard", dayRate: 500 },
        })
      ).id;
      theirClientId = (
        await mod.prisma.client.create({
          data: { userId: theirs, name: "Someone Else Ltd", dayRate: 400 },
        })
      ).id;
    });

    after(async () => {
      await mod.prisma.user.deleteMany({
        where: { id: { in: [mine, theirs] } },
      });
      await mod.prisma.$disconnect();
    });

    it("pencils dates sorted and once each, and says how they read", async () => {
      const made = await pencil("Harbour Lights", [
        "2027-01-14",
        "2027-01-12",
        "2027-01-13",
        "2027-01-12",
      ]);
      assert.equal(made.success, true);
      assert.deepEqual(made.pencil?.dates, [
        "2027-01-12",
        "2027-01-13",
        "2027-01-14",
      ]);
      assert.equal(made.pencil?.when, "12–14 Jan 2027");
      assert.equal(made.pencil?.rank, "1st");
      assert.equal(made.pencil?.clashesWith, undefined);
    });

    it("refuses a date that isn't on the calendar", async () => {
      const made = await pencil("Leap", ["2027-02-30"]);
      assert.match(made.error ?? "", /calendar date/);
    });

    it("says which hold a new pencil clashes with", async () => {
      const second = await pencil("Night Market", ["2027-01-14"], 2);
      assert.equal(second.pencil?.clashesWith?.length, 1);
      assert.match(
        second.pencil!.clashesWith![0]!,
        /Harbour Lights \(Mallard\)/,
      );
      assert.match(second.pencil!.clashesWith![0]!, /1st pencil/);
    });

    it("won't pencil on someone else's client", async () => {
      const made = await pencil(
        "Borrowed",
        ["2027-03-01"],
        1,
        mine,
        theirClientId,
      );
      assert.match(made.error ?? "", /No saved client/);
    });

    it("keeps other people's pencils out of reach", async () => {
      const [target] = await list();
      assert.deepEqual(await list(theirs), []);
      const changed = (await mod.updatePencil(
        theirs,
        mod.updatePencilInput.parse({ id: target!.id, showName: "Hijacked" }),
        TODAY,
      )) as Answer;
      assert.match(changed.error ?? "", /No pencil/);
      const released = (await mod.releasePencil(
        theirs,
        { id: target!.id, confirmed: true },
        TODAY,
      )) as Answer;
      assert.match(released.error ?? "", /No pencil/);
      assert.equal((await list()).length, 2);
    });

    it("only says what a release would do until it's confirmed", async () => {
      const first = (await list()).find((p) => p.job === "Harbour Lights")!;
      const asked = (await mod.releasePencil(
        mine,
        mod.releasePencilInput.parse({ id: first.id }),
        TODAY,
      )) as Answer;
      assert.equal(asked.needsConfirmation, true);
      assert.match(asked.wouldMoveUpTo1st?.[0] ?? "", /Night Market/);
      // Nothing moved
      const still = await list();
      assert.equal(still.length, 2);
      assert.equal(still.find((p) => p.job === "Night Market")?.rank, "2nd");
    });

    it("releases a 1st and moves the 2nd on its dates up", async () => {
      const first = (await list()).find((p) => p.job === "Harbour Lights")!;
      const done = (await mod.releasePencil(
        mine,
        { id: first.id, confirmed: true },
        TODAY,
      )) as Answer;
      assert.equal(done.success, true);
      assert.match(done.movedUpTo1st?.[0] ?? "", /Night Market/);
      const left = await list();
      assert.deepEqual(
        left.map((p) => [p.job, p.rank]),
        [["Night Market", "1st"]],
      );
    });

    it("confirms a pencil into a draft, once, and then leaves it to the invoice", async () => {
      const [target] = await list();
      const draft = await draftFrom(target!.id, target!.dates);
      assert.equal(draft.error, undefined);
      assert.equal(draft.confirmedPencil, true);

      const stored = await mod.prisma.hold.findUnique({
        where: { id: target!.id },
        select: { invoiceId: true },
      });
      assert.equal(stored?.invoiceId, draft.invoiceId);
      // The pencil's client priced it: one work day at 500
      const invoice = await mod.prisma.invoice.findUnique({
        where: { id: draft.invoiceId! },
        select: { clientId: true, totalAmount: true },
      });
      assert.equal(invoice?.clientId, clientId);
      assert.equal(Number(invoice?.totalAmount), 500);

      const again = await draftFrom(target!.id, target!.dates);
      assert.match(again.error ?? "", /already confirmed/);
      assert.equal(
        await mod.prisma.invoice.count({ where: { userId: mine } }),
        1,
      );

      const changed = (await mod.updatePencil(
        mine,
        mod.updatePencilInput.parse({ id: target!.id, dates: ["2027-01-20"] }),
        TODAY,
      )) as Answer;
      assert.match(changed.error ?? "", /confirmed/);
    });

    it("won't confirm someone else's pencil", async () => {
      const other = await pencil(
        "Theirs",
        ["2027-04-01"],
        1,
        theirs,
        theirClientId,
      );
      const draft = await draftFrom(other.pencil!.id, ["2027-04-01"]);
      assert.match(draft.error ?? "", /No pencil/);
    });

    it("keeps listing a finished job until it's settled, and drops it after", async () => {
      // Dates gone by and never confirmed
      const passed = await pencil("Last Month", ["2026-11-10", "2026-11-11"]);
      // Confirmed, over, and its invoice still a draft
      const finished = await pencil("Last Week", ["2026-11-28"]);
      const draft = await draftFrom(finished.pencil!.id, ["2026-11-28"]);

      const needs = await mod.pencilsNeedingFollowUp(mine, TODAY);
      assert.deepEqual(needs.map((p) => p.job).sort(), [
        "Last Month",
        "Last Week",
      ]);
      assert.match(
        needs.find((p) => p.job === "Last Month")!.needs!,
        /never confirmed/,
      );
      assert.match(needs.find((p) => p.job === "Last Week")!.needs!, /draft/);

      // Sent: the job is settled, so it's history
      await mod.prisma.invoice.update({
        where: { id: draft.invoiceId! },
        data: { status: "sent" },
      });
      const after = await mod.pencilsNeedingFollowUp(mine, TODAY);
      assert.deepEqual(
        after.map((p) => p.job),
        ["Last Month"],
      );
      assert.equal(
        (await list()).some((p) => p.job === "Last Week"),
        false,
      );
      assert.equal(
        (await list(mine, true)).some((p) => p.job === "Last Week"),
        true,
      );
    });
  },
);
