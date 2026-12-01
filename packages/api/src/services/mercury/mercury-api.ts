import { z } from "zod";
import {
  type MercuryTransaction,
  mercuryTransactionSchema,
} from "../bank-parsers/mercury-transaction-parser";

const MERCURY_API_URL = "https://api.mercury.com/api/v1";
const MAX_ATTEMPTS = 3;
const PAGE_SIZE = 500;

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export class MercuryApiClient {
  constructor(private readonly token: string) {}

  private async get<T>(path: string, schema: z.ZodType<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      const response = await fetch(`${MERCURY_API_URL}${path}`, {
        headers: {
          Authorization: `Bearer ${this.token}`,
          Accept: "application/json",
        },
      });

      const isRetryable = response.status === 429 || response.status >= 500;
      if (isRetryable && attempt < MAX_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
        continue;
      }

      if (!response.ok) {
        const body = await response.text();
        throw new Error(
          `Mercury API ${path.split("?")[0]} responded ${response.status}: ${body.slice(0, 300)}`,
        );
      }

      return schema.parse(await response.json());
    }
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
