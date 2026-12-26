import { and, eq, inArray } from "drizzle-orm";
import type { DB } from "../db";
import { accountTable, transactionTable } from "../../db/schema";
import type { BankConnection } from "../../db/db-types";
import type { BankConnectionCredentials } from "../../db/bank-connection/bank-connection-credentials";
import {
  isSettledMercuryTransaction,
  parseMercuryTransactions,
} from "../bank-parsers/mercury-transaction-parser";
import { MercuryApiClient } from "../mercury/mercury-api";
import { getFamilyBaseCurrency } from "../../db/user/get-family-base-currency";
import { saveSyncedEntries } from "./save-synced-entries";

// Pending card payments and transfers can take days to settle
const SYNC_LOOKBACK_DAYS = 7;

type MercuryCredentials = Extract<
  BankConnectionCredentials,
  { provider: "mercury" }
>;

async function getLinkedAccount(db: DB, connection: BankConnection) {
  const accounts = await db
    .select({ id: accountTable.id, currency: accountTable.currency })
    .from(accountTable)
    .where(
      and(
        eq(accountTable.bankConnectionId, connection.id),
        eq(accountTable.familyId, connection.familyId),
      ),
    );

  const [account] = accounts;
  if (!account || accounts.length > 1) {
    throw new Error(
      `Expected exactly one account linked to a Mercury connection, found ${accounts.length}`,
    );
  }
  if (account.currency !== "USD") {
    throw new Error(
      `Mercury account must be in USD, linked one is ${account.currency}`,
    );
  }
  return account;
}

export async function syncMercuryConnection(
  db: DB,
  connection: BankConnection,
  credentials: MercuryCredentials,
  now: Date,
): Promise<void> {
  const api = new MercuryApiClient(credentials.apiToken);
  const account = await getLinkedAccount(db, connection);

  const accountIds = [
    credentials.accountId,
    ...(await api.listCreditAccountIds()),
  ];
  const since = new Date(now.getTime() - SYNC_LOOKBACK_DAYS * 86_400_000);
  // Both sides of a credit card repayment move money between imported
  // accounts, and the card purchases are already counted
  const transactions = (
    await api.listTransactions(accountIds, { since, until: now })
  ).filter((t) => !accountIds.includes(t.counterpartyId ?? ""));
  const transactionById = new Map(transactions.map((t) => [t.id, t]));

  const syncedTransactions =
    transactions.length === 0
      ? []
      : await db
          .select({
            id: transactionTable.id,
            externalId: transactionTable.externalId,
          })
          .from(transactionTable)
          .where(
            and(
              eq(transactionTable.accountId, account.id),
              inArray(transactionTable.externalId, [...transactionById.keys()]),
            ),
          );
  const syncedIds = new Set(syncedTransactions.map((t) => t.externalId));

  // Synced transactions are never updated, so the user's edits survive
  const entries = parseMercuryTransactions(
    transactions.filter((t) => !syncedIds.has(t.id)),
  );

  // Settled once, then failed, cancelled or reversed
  const removed = syncedTransactions.filter((synced) => {
    const transaction = transactionById.get(synced.externalId ?? "");
    return transaction && !isSettledMercuryTransaction(transaction);
  });

  await saveSyncedEntries(db, {
    account,
    baseCurrency: await getFamilyBaseCurrency(db, connection.familyId),
    entries,
    removedTransactionIds: removed.map((t) => t.id),
  });
}
