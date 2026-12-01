// TEMPORARY: one-off Mercury connection setup, removed right after use
import { and, eq, gte, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../services/db";
import {
  accountTable,
  bankConnectionTable,
  transactionImportRuleTable,
  transactionTable,
  userTable,
} from "../db/schema";
import { getBankConnectionCredentials } from "../db/bank-connection/bank-connection-credentials";
import { MercuryApiClient } from "../services/mercury/mercury-api";
import { parseMercuryTransactions } from "../services/bank-parsers/mercury-transaction-parser";
import { saveSyncedEntries } from "../services/bank-sync/save-synced-entries";
import { getFamilyBaseCurrency } from "../db/user/get-family-base-currency";

const SETUP_KEY_SHA256 =
  "bf70841820ba6b33b174c6243ebef8d723204d3dacc02a6a560461dea66d4957";

const inputSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("inspect"),
    telegramId: z.string(),
    since: z.iso.date(),
  }),
  z.object({
    action: z.literal("connect"),
    telegramId: z.string(),
    accountId: z.uuid(),
    name: z.string().min(1),
    apiToken: z.string().min(1),
    mercuryAccountId: z.string().min(1),
  }),
  z.object({
    action: z.literal("import"),
    connectionId: z.uuid(),
    since: z.iso.date(),
  }),
]);

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function getFamilyId(telegramId: string) {
  const [user] = await getDb()
    .select({ familyId: userTable.familyId })
    .from(userTable)
    .where(eq(userTable.telegramId, telegramId));
  if (!user) throw new Error("User not found");
  return user.familyId;
}

async function inspect(telegramId: string, since: string) {
  const db = getDb();
  const familyId = await getFamilyId(telegramId);
  const accounts = await db
    .select({
      id: accountTable.id,
      name: accountTable.name,
      currency: accountTable.currency,
      bankType: accountTable.bankType,
      bankConnectionId: accountTable.bankConnectionId,
    })
    .from(accountTable)
    .where(eq(accountTable.familyId, familyId));
  const accountIds = accounts.map((account) => account.id);
  const usdAccountIds = accounts
    .filter((account) => account.currency === "USD")
    .map((account) => account.id);

  return {
    familyId,
    accounts,
    rules:
      accountIds.length === 0
        ? []
        : await db
            .select({
              accountId: transactionImportRuleTable.accountId,
              name: transactionImportRuleTable.name,
              type: transactionImportRuleTable.type,
            })
            .from(transactionImportRuleTable)
            .where(inArray(transactionImportRuleTable.accountId, accountIds)),
    connections: (
      await db
        .select()
        .from(bankConnectionTable)
        .where(eq(bankConnectionTable.familyId, familyId))
    ).map((connection) => ({
      id: connection.id,
      name: connection.name,
      provider: getBankConnectionCredentials(connection).provider,
      lastSyncedAt: connection.lastSyncedAt,
      lastSyncError: connection.lastSyncError,
    })),
    usdTransactionsSince:
      usdAccountIds.length === 0
        ? []
        : await db
            .select({
              id: transactionTable.id,
              accountId: transactionTable.accountId,
              description: transactionTable.description,
              amount: transactionTable.amount,
              type: transactionTable.type,
              isCountable: transactionTable.isCountable,
              source: transactionTable.source,
              externalId: transactionTable.externalId,
              createdAt: transactionTable.createdAt,
            })
            .from(transactionTable)
            .where(
              and(
                inArray(transactionTable.accountId, usdAccountIds),
                gte(transactionTable.createdAt, new Date(since)),
              ),
            )
            .orderBy(transactionTable.createdAt),
  };
}

async function connect(input: {
  telegramId: string;
  accountId: string;
  name: string;
  apiToken: string;
  mercuryAccountId: string;
}) {
  const db = getDb();
  const familyId = await getFamilyId(input.telegramId);
  const [account] = await db
    .select()
    .from(accountTable)
    .where(
      and(
        eq(accountTable.id, input.accountId),
        eq(accountTable.familyId, familyId),
      ),
    );
  if (!account) throw new Error("Account not found in the family");
  if (account.currency !== "USD") throw new Error("Account isn't in USD");
  if (account.bankConnectionId) throw new Error("Account is already linked");

  return db.transaction(async (tx) => {
    const [connection] = await tx
      .insert(bankConnectionTable)
      .values({
        familyId,
        name: input.name,
        credentials: {
          provider: "mercury",
          apiToken: input.apiToken,
          accountId: input.mercuryAccountId,
        },
      })
      .returning({ id: bankConnectionTable.id });
    if (!connection) throw new Error("Connection wasn't created");
    await tx
      .update(accountTable)
      .set({ bankConnectionId: connection.id })
      .where(eq(accountTable.id, account.id));
    return { connectionId: connection.id, accountId: account.id };
  });
}

async function importSince(connectionId: string, since: string) {
  const db = getDb();
  const [connection] = await db
    .select()
    .from(bankConnectionTable)
    .where(eq(bankConnectionTable.id, connectionId));
  if (!connection) throw new Error("Connection not found");
  const credentials = getBankConnectionCredentials(connection);
  if (credentials.provider !== "mercury") throw new Error("Not Mercury");

  const [account] = await db
    .select({ id: accountTable.id, currency: accountTable.currency })
    .from(accountTable)
    .where(eq(accountTable.bankConnectionId, connection.id));
  if (!account) throw new Error("No linked account");

  const transactions = await new MercuryApiClient(
    credentials.apiToken,
  ).listTransactions(credentials.accountId, {
    since: new Date(since),
    until: new Date(),
  });
  const ids = transactions.map((transaction) => transaction.id);
  const existing =
    ids.length === 0
      ? []
      : await db
          .select({ externalId: transactionTable.externalId })
          .from(transactionTable)
          .where(
            and(
              eq(transactionTable.accountId, account.id),
              inArray(transactionTable.externalId, ids),
            ),
          );
  const existingIds = new Set(existing.map((row) => row.externalId));

  await saveSyncedEntries(db, {
    account,
    baseCurrency: await getFamilyBaseCurrency(db, connection.familyId),
    entries: parseMercuryTransactions(
      transactions.filter((transaction) => !existingIds.has(transaction.id)),
    ),
    removedTransactionIds: [],
  });

  return {
    fetched: transactions.length,
    alreadyImported: existingIds.size,
    transactions:
      ids.length === 0
        ? []
        : await db
            .select({
              id: transactionTable.id,
              description: transactionTable.description,
              info: transactionTable.info,
              amount: transactionTable.amount,
              currency: transactionTable.currency,
              usdAmount: transactionTable.usdAmount,
              type: transactionTable.type,
              isCountable: transactionTable.isCountable,
              externalId: transactionTable.externalId,
              createdAt: transactionTable.createdAt,
            })
            .from(transactionTable)
            .where(
              and(
                eq(transactionTable.accountId, account.id),
                inArray(transactionTable.externalId, ids),
              ),
            )
            .orderBy(transactionTable.createdAt),
  };
}

export async function tmpMercurySetupHandler(
  request: Request,
): Promise<Response> {
  const key = request.headers.get("x-setup-key") ?? "";
  if ((await sha256(key)) !== SETUP_KEY_SHA256) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const input = inputSchema.parse(await request.json());
    const result =
      input.action === "inspect"
        ? await inspect(input.telegramId, input.since)
        : input.action === "connect"
          ? await connect(input)
          : await importSince(input.connectionId, input.since);
    return Response.json(result);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 400 },
    );
  }
}
