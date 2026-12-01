import { z } from "zod";
import { getBankApiJson } from "../bank-sync/get-bank-api-json";
import {
  type MercuryTransaction,
  mercuryTransactionSchema,
} from "../bank-parsers/mercury-transaction-parser";

const MERCURY_API_URL = "https://api.mercury.com/api/v1";
const PAGE_SIZE = 500;

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export class MercuryApiClient {
  constructor(private readonly token: string) {}

  private get<T>(path: string, schema: z.ZodType<T>): Promise<T> {
    return getBankApiJson({
      bank: "Mercury",
      url: `${MERCURY_API_URL}${path}`,
      token: this.token,
      schema,
    });
  }

  // Filters by creation date, both ends inclusive
  async listTransactions(
    accountId: string,
    range: { since: Date; until: Date },
  ): Promise<MercuryTransaction[]> {
    const pageSchema = z.object({
      total: z.number(),
      transactions: z.array(mercuryTransactionSchema),
    });

    const transactions: MercuryTransaction[] = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const params = new URLSearchParams({
        start: toIsoDate(range.since),
        end: toIsoDate(range.until),
        limit: String(PAGE_SIZE),
        offset: String(offset),
      });
      const page = await this.get(
        `/account/${encodeURIComponent(accountId)}/transactions?${params}`,
        pageSchema,
      );
      transactions.push(...page.transactions);
      if (page.transactions.length < PAGE_SIZE) return transactions;
    }
  }
}
