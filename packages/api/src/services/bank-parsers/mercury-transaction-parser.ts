import { z } from "zod";
import type { SyncedEntry } from "../bank-sync/save-synced-entries";

export const mercuryTransactionSchema = z.object({
  id: z.string(),
  // The other Mercury account's ID when money moved between own accounts
  counterpartyId: z.string().nullish(),
  // Dollars, negative when money left the account
  amount: z.number(),
  createdAt: z.string(),
  // pending, sent, cancelled, failed, reversed, blocked
  status: z.string(),
  kind: z.string(),
  counterpartyName: z.string(),
  counterpartyNickname: z.string().nullish(),
  bankDescription: z.string().nullish(),
  externalMemo: z.string().nullish(),
  note: z.string().nullish(),
});

export type MercuryTransaction = z.infer<typeof mercuryTransactionSchema>;

export function isSettledMercuryTransaction(
  transaction: MercuryTransaction,
): boolean {
  return transaction.status === "sent";
}

const cardKinds = new Set(["debitCardTransaction", "creditCardTransaction"]);
const feeKinds = new Set(["wireFee", "cardInternationalTransactionFee"]);
// Credit card cashback paid into checking, titled as in the Mercury app
const CASHBACK_COUNTERPARTY = "Mercury IO Cashback";

function formatUsd(cents: number): string {
  return `${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100)} USD`;
}

function describeTransaction(
  transaction: MercuryTransaction,
  isIncoming: boolean,
): string {
  const counterparty =
    transaction.counterpartyNickname?.trim() ||
    transaction.counterpartyName.trim();

  if (
    cardKinds.has(transaction.kind) ||
    transaction.counterpartyName === CASHBACK_COUNTERPARTY
  ) {
    return counterparty;
  }
  if (feeKinds.has(transaction.kind)) {
    return transaction.bankDescription?.trim() || counterparty;
  }
  return isIncoming
    ? `Received money from ${counterparty}`
    : `Sent money to ${counterparty}`;
}

function getInfo(
  transaction: MercuryTransaction,
  description: string,
  cents: number,
  isIncoming: boolean,
): string {
  const summary = cardKinds.has(transaction.kind)
    ? `Card transaction of ${isIncoming ? "-" : ""}${formatUsd(cents)} issued by ${description}`
    : description;
  const details = [
    transaction.bankDescription,
    transaction.externalMemo,
    transaction.note,
  ]
    .map((text) => text?.trim())
    .filter((text): text is string => Boolean(text) && text !== description);

  return [summary, ...new Set(details)].join("; ");
}

function parseMercuryTransaction(
  transaction: MercuryTransaction,
): SyncedEntry[] {
  if (!isSettledMercuryTransaction(transaction)) return [];

  const cents = Math.round(Math.abs(transaction.amount) * 100);
  if (cents === 0) return [];

  const isIncoming = transaction.amount > 0;
  const description = describeTransaction(transaction, isIncoming);

  return [
    {
      externalId: transaction.id,
      amountCents: cents,
      type: isIncoming ? "income" : "expense",
      description,
      info: getInfo(transaction, description, cents, isIncoming),
      createdAt: new Date(transaction.createdAt),
    },
  ];
}

export function parseMercuryTransactions(
  transactions: MercuryTransaction[],
): SyncedEntry[] {
  return transactions.flatMap(parseMercuryTransaction);
}
