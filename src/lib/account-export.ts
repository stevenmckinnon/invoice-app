/**
 * Everything a user has in Caley, as one JSON document they can download
 * (`GET /api/account/export`): what UK GDPR's access and portability rights
 * ask for, without writing to the owner.
 *
 * Every query is scoped to the one user, and every select names its fields,
 * so a column added later (or better-auth's password hashes, session and
 * OAuth tokens, which live in other tables) never slips in. Amounts are
 * Prisma Decimals, which serialise as strings, exactly as the other routes
 * return them.
 */
import { prisma } from "@/lib/db";

/** Bumped if the shape changes in a way a reader would notice */
export const EXPORT_FORMAT = 1;

/** `caley-export-2026-12-20.json`, by the UTC date */
export const accountExportFilename = (now: Date) =>
  `caley-export-${now.toISOString().slice(0, 10)}.json`;

const profileSelect = {
  firstName: true,
  lastName: true,
  fullName: true,
  image: true,
  addressLine1: true,
  addressLine2: true,
  city: true,
  state: true,
  postalCode: true,
  country: true,
  dateOfBirth: true,
  iban: true,
  swiftBic: true,
  accountNumber: true,
  sortCode: true,
  bankAddress: true,
  currency: true,
} as const;

const clientSelect = {
  id: true,
  createdAt: true,
  updatedAt: true,
  name: true,
  addressLine1: true,
  addressLine2: true,
  city: true,
  state: true,
  postalCode: true,
  country: true,
  attentionTo: true,
  dayRate: true,
  perDiemWork: true,
  perDiemTravel: true,
  overtimeTierHours: true,
  overtimeFirstRate: true,
  overtimeAfterRate: true,
  travelWorkBill: true,
  travelWorkPerDiem: true,
} as const;

const lineSelect = {
  id: true,
  description: true,
  quantity: true,
  unitPrice: true,
  cost: true,
} as const;

const invoiceSelect = {
  id: true,
  createdAt: true,
  updatedAt: true,
  clientId: true,
  invoiceNumber: true,
  invoiceDate: true,
  showName: true,
  status: true,
  paidAt: true,
  correctsId: true,
  currency: true,
  notes: true,
  terms: true,
  fullName: true,
  email: true,
  addressLine1: true,
  addressLine2: true,
  city: true,
  state: true,
  postalCode: true,
  country: true,
  dateOfBirth: true,
  clientName: true,
  clientAddress1: true,
  clientAddress2: true,
  clientCity: true,
  clientState: true,
  clientPostalCode: true,
  clientCountry: true,
  attentionTo: true,
  iban: true,
  swiftBic: true,
  accountNumber: true,
  sortCode: true,
  bankAddress: true,
  regularHours: true,
  overtimeHours: true,
  regularRate: true,
  overtimeRate: true,
  perDiemDays: true,
  perDiemRate: true,
  travelDays: true,
  travelDayRate: true,
  subtotalLabor: true,
  subtotalPerDiem: true,
  subtotalTravel: true,
  totalAmount: true,
  items: { select: lineSelect, orderBy: { createdAt: "asc" } },
  overtimeEntries: {
    select: {
      id: true,
      date: true,
      hours: true,
      rateType: true,
      description: true,
    },
    orderBy: { date: "asc" },
  },
  customExpenseEntries: { select: lineSelect, orderBy: { createdAt: "asc" } },
  days: {
    select: {
      date: true,
      type: true,
      alsoTravel: true,
      direction: true,
      overtimeHours: true,
    },
    orderBy: { date: "asc" },
  },
} as const;

const pencilSelect = {
  id: true,
  createdAt: true,
  updatedAt: true,
  clientId: true,
  showName: true,
  dates: true,
  rank: true,
  invoiceId: true,
} as const;

/** The whole export for one user, or null if the account has gone */
export const buildAccountExport = async (userId: string, now = new Date()) => {
  const [user, photo, clients, invoices, pencils, chats] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        createdAt: true,
        ...profileSelect,
      },
    }),
    prisma.userPhoto.findUnique({
      where: { userId },
      select: { contentType: true, data: true, updatedAt: true },
    }),
    prisma.client.findMany({
      where: { userId },
      select: clientSelect,
      orderBy: { createdAt: "asc" },
    }),
    prisma.invoice.findMany({
      where: { userId },
      select: invoiceSelect,
      orderBy: { invoiceDate: "asc" },
    }),
    prisma.hold.findMany({
      where: { userId },
      select: pencilSelect,
      orderBy: { createdAt: "asc" },
    }),
    prisma.chatConversation.findMany({
      where: { userId },
      select: {
        id: true,
        title: true,
        createdAt: true,
        updatedAt: true,
        messages: true,
      },
      orderBy: { updatedAt: "desc" },
    }),
  ]);
  if (!user) return null;

  const { id, email, name, createdAt, ...profile } = user;
  return {
    exportedAt: now.toISOString(),
    format: EXPORT_FORMAT,
    account: { id, email, name, createdAt },
    profile: {
      ...profile,
      photo: photo
        ? {
            contentType: photo.contentType,
            updatedAt: photo.updatedAt,
            base64: Buffer.from(photo.data).toString("base64"),
          }
        : null,
    },
    clients,
    invoices,
    pencils,
    chats,
  };
};
