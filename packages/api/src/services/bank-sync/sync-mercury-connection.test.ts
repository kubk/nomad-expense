import { beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, gte } from "drizzle-orm";
import { fixtures, setUpDbTest } from "../../lib/testing/set-up-db-test";
import { getDb } from "../db";
import {
  accountTable,
  bankConnectionTable,
  transactionTable,
} from "../../db/schema";
import { syncBankConnections } from "./sync-bank-connections";
import { encryptBankConnectionCredentials } from "../../db/bank-connection/bank-connection-credentials";
import type { MercuryApiClient } from "../mercury/mercury-api";
import type { MercuryTransaction } from "../bank-parsers/mercury-transaction-parser";
import { reportError } from "../../lib/report-error";
import { assert } from "../../lib/typescript/assert";

vi.mock("../../lib/report-error", () => ({
  reportError: vi.fn(),
}));

vi.mock("../money/exchange-rate-api", () => ({
  convertWithLiveRate: vi.fn(async (amountInCents: number) => amountInCents),
}));

const now = new Date("2026-12-01T16:50:00Z");
const connectionId = "5d2c7a10-3f6e-4b8a-9c21-7e4f0a6b1d03";
const usdAccountId = fixtures.accounts.accountUsd.id;

const transactions = {
  transferOut: {
    id: "transfer-out",
    amount: -2000,
    createdAt: "2026-11-25T13:14:44.723Z",
    status: "sent",
    kind: "externalTransfer",
    counterpartyName: "Personal Checking ••1234",
    counterpartyNickname: null,
    bankDescription: "Transfer from Mercury to another bank account",
    externalMemo: null,
    note: null,
  },
  wireIn: {
    id: "wire-in",
    amount: 2730,
    createdAt: "2026-11-23T18:20:46.894Z",
    status: "sent",
    kind: "incomingDomesticWire",
    counterpartyName: "ACME LLC",
    counterpartyNickname: null,
    bankDescription: null,
    externalMemo: "Invoice 42",
    note: null,
  },
  hostingCard: {
    id: "hosting-card",
    amount: -8.78,
    createdAt: "2026-11-12T08:00:00.000Z",
    status: "sent",
    kind: "debitCardTransaction",
    counterpartyName: "Digital Ocean",
    counterpartyNickname: null,
    bankDescription: null,
    externalMemo: null,
    note: null,
  },
  pendingCard: {
    id: "pending-card",
    amount: -15,
    createdAt: "2026-11-30T10:00:00.000Z",
    status: "pending",
    kind: "debitCardTransaction",
    counterpartyName: "Corner Shop",
    counterpartyNickname: null,
    bankDescription: null,
    externalMemo: null,
    note: null,
  },
  creditCardPurchase: {
    id: "credit-card-purchase",
    counterpartyId: "merchant-store",
    amount: -25,
    createdAt: "2026-11-27T09:00:00.000Z",
    status: "sent",
    kind: "creditCardTransaction",
    counterpartyName: "App Store",
    counterpartyNickname: null,
    bankDescription: "App Store",
    externalMemo: null,
    note: null,
  },
  // Both sides of the autopay that repays the purchase above
  repaymentFromChecking: {
    id: "repayment-from-checking",
    counterpartyId: "mercury-credit",
    amount: -25,
    createdAt: "2026-11-28T09:00:00.000Z",
    status: "sent",
    kind: "other",
    counterpartyName: "Mercury Credit",
    counterpartyNickname: null,
    bankDescription: "IO AUTOPAY",
    externalMemo: null,
    note: null,
  },
  repaymentToCredit: {
    id: "repayment-to-credit",
    counterpartyId: "mercury-checking",
    amount: 25,
    createdAt: "2026-11-28T09:00:00.000Z",
    status: "sent",
    kind: "other",
    counterpartyName: "Mercury Checking ••0001",
    counterpartyNickname: null,
    bankDescription: "IO AUTOPAY",
    externalMemo: null,
    note: null,
  },
} satisfies Record<string, MercuryTransaction>;

function createFakeApi(items: MercuryTransaction[]) {
  return {
    listCreditAccountIds: vi.fn(async () => ["mercury-credit"]),
    listTransactions: vi.fn(async () => items),
  } satisfies Pick<
    MercuryApiClient,
    "listCreditAccountIds" | "listTransactions"
  >;
}

let fakeApi: ReturnType<typeof createFakeApi>;

vi.mock("../mercury/mercury-api", () => ({
  MercuryApiClient: vi.fn(function () {
    return fakeApi;
  }),
}));

// Seeded fixtures are from 2025, synced ones from 2026
async function getSyncedTransactions() {
  return getDb()
    .select()
    .from(transactionTable)
    .where(
      and(
        eq(transactionTable.accountId, usdAccountId),
        gte(transactionTable.createdAt, new Date("2026-01-01")),
      ),
    )
    .orderBy(transactionTable.createdAt);
}

async function getConnection() {
  const [connection] = await getDb()
    .select()
    .from(bankConnectionTable)
    .where(eq(bankConnectionTable.id, connectionId));
  return connection;
}

describe("syncBankConnections with Mercury", () => {
  setUpDbTest();

  beforeEach(async () => {
    vi.mocked(reportError).mockClear();
    fakeApi = createFakeApi(Object.values(transactions));

    const db = getDb();
    await db.insert(bankConnectionTable).values({
      id: connectionId,
      familyId: fixtures.users.alice.id,
      name: "Alice's Mercury",
      credentials: await encryptBankConnectionCredentials({
        provider: "mercury",
        apiToken: "token",
        accountId: "mercury-checking",
      }),
    });
    await db
      .update(accountTable)
      .set({ bankConnectionId: connectionId })
      .where(eq(accountTable.id, usdAccountId));
  });

  it("imports settled transactions of the last week from checking and credit", async () => {
    await syncBankConnections(getDb(), now);

    expect(fakeApi.listTransactions).toHaveBeenCalledWith(
      ["mercury-checking", "mercury-credit"],
      { since: new Date("2026-11-24T16:50:00Z"), until: now },
    );
    expect(
      (await getSyncedTransactions()).map(
        ({
          description,
          info,
          amount,
          currency,
          type,
          isCountable,
          externalId,
          source,
        }) => ({
          description,
          info,
          amount,
          currency,
          type,
          isCountable,
          externalId,
          source,
        }),
      ),
    ).toEqual([
      {
        // Import rule "Digital Ocean" makes it uncountable
        description: "Digital Ocean",
        info: "Card transaction of 8.78 USD issued by Digital Ocean",
        amount: 878,
        currency: "USD",
        type: "expense",
        isCountable: false,
        externalId: "hosting-card",
        source: "imported",
      },
      {
        description: "Received money from ACME LLC",
        info: "Received money from ACME LLC; Invoice 42",
        amount: 273000,
        currency: "USD",
        type: "income",
        isCountable: true,
        externalId: "wire-in",
        source: "imported",
      },
      {
        description: "Sent money to Personal Checking ••1234",
        info: "Sent money to Personal Checking ••1234; Transfer from Mercury to another bank account",
        amount: 200000,
        currency: "USD",
        type: "expense",
        isCountable: true,
        externalId: "transfer-out",
        source: "imported",
      },
      {
        description: "App Store",
        info: "Card transaction of 25.00 USD issued by App Store",
        amount: 2500,
        currency: "USD",
        type: "expense",
        isCountable: true,
        externalId: "credit-card-purchase",
        source: "imported",
      },
    ]);
    expect(await getConnection()).toMatchObject({
      lastSyncedAt: now,
      lastSyncError: null,
    });
    expect(reportError).not.toHaveBeenCalled();
  });

  it("keeps edits and picks up transactions that settled later", async () => {
    await syncBankConnections(getDb(), now);
    const [synced] = await getSyncedTransactions();
    assert(synced);
    await getDb()
      .update(transactionTable)
      .set({ description: "Hosting" })
      .where(eq(transactionTable.id, synced.id));

    fakeApi.listTransactions.mockResolvedValue([
      ...Object.values(transactions).filter((t) => t.status === "sent"),
      { ...transactions.pendingCard, status: "sent" },
    ]);
    const later = new Date("2026-12-02T16:50:00Z");
    await syncBankConnections(getDb(), later);

    expect(fakeApi.listTransactions).toHaveBeenLastCalledWith(
      ["mercury-checking", "mercury-credit"],
      { since: new Date("2026-11-25T16:50:00Z"), until: later },
    );
    const all = await getSyncedTransactions();
    expect(all).toHaveLength(5);
    expect(all[0]).toMatchObject({ id: synced.id, description: "Hosting" });
    expect(all[4]).toMatchObject({
      externalId: "pending-card",
      description: "Corner Shop",
      amount: 1500,
    });
  });

  it("removes a synced transaction that was reversed later", async () => {
    await syncBankConnections(getDb(), now);
    fakeApi.listTransactions.mockResolvedValue([
      { ...transactions.wireIn, status: "reversed" },
    ]);

    await syncBankConnections(getDb(), now);

    expect((await getSyncedTransactions()).map((t) => t.externalId)).toEqual([
      "hosting-card",
      "transfer-out",
      "credit-card-purchase",
    ]);
  });

  it("fails when the linked account isn't in USD", async () => {
    await getDb()
      .update(accountTable)
      .set({ bankConnectionId: null })
      .where(eq(accountTable.id, usdAccountId));
    await getDb()
      .update(accountTable)
      .set({ bankConnectionId: connectionId })
      .where(eq(accountTable.id, fixtures.accounts.accountTry.id));

    await syncBankConnections(getDb(), now);

    expect(fakeApi.listTransactions).not.toHaveBeenCalled();
    expect((await getConnection())?.lastSyncError).toBe(
      "Mercury account must be in USD, linked one is TRY",
    );
  });
});
