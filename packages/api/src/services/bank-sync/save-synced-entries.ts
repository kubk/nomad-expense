import { inArray } from "drizzle-orm";
import type { DB } from "../db";
import { transactionTable } from "../../db/schema";
import type { TransactionType } from "../../db/enums";
import type { SupportedCurrency } from "../money/currency";
import { createMoney } from "../money/money";
import { getRulesByAccountId } from "../../db/transaction-import-rule/get-rules-by-account-id";
import { applyImportRules } from "../transaction-import/import-rules";

export type SyncedEntry = {
  externalId: string;
  amountCents: number;
  type: TransactionType;
  description: string;
  info: string;
  createdAt: Date;
};

// Inserts new entries through the account's import rules and deletes removed ones
export async function saveSyncedEntries(
  db: DB,
  params: {
    account: { id: string; currency: SupportedCurrency };
    baseCurrency: SupportedCurrency;
    entries: SyncedEntry[];
    removedTransactionIds: string[];
  },
): Promise<void> {
  const { account, baseCurrency, entries, removedTransactionIds } = params;

  const rules = await getRulesByAccountId(db, account.id);
  const newTransactions = await Promise.all(
    entries.map(async (entry) => {
      const money = await createMoney(
        { amountCents: entry.amountCents, currency: account.currency },
        baseCurrency,
        entry.createdAt,
      );
      return applyImportRules(
        {
          accountId: account.id,
          description: entry.description,
          amount: money.amountCents,
          currency: money.currency,
          info: entry.info,
          source: "imported" as const,
          isCountable: true,
          usdAmount: money.baseAmountCents,
          type: entry.type,
          createdAt: entry.createdAt,
          externalId: entry.externalId,
        },
        rules,
      );
    }),
  );

  await db.transaction(async (tx) => {
    if (removedTransactionIds.length > 0) {
      await tx
        .delete(transactionTable)
        .where(inArray(transactionTable.id, removedTransactionIds));
    }
    if (newTransactions.length > 0) {
      await tx.insert(transactionTable).values(newTransactions);
    }
  });
}
