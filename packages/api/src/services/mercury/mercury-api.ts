import { z } from "zod";
import { getBankApiJson } from "../bank-sync/get-bank-api-json";
import {
  type MercuryTransaction,
  mercuryTransactionSchema,
} from "../bank-parsers/mercury-transaction-parser";

const MERCURY_API_URL = "https://api.mercury.com/api/v1";
const PAGE_SIZE = 1000;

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

  // Credit card purchases are on these accounts, not on checking
  async listCreditAccountIds(): Promise<string[]> {
    const { accounts } = await this.get(
      "/credit",
      z.object({ accounts: z.array(z.object({ id: z.string() })) }),
    );
    return accounts.map((account) => account.id);
  }

  // Filters by creation date, both ends inclusive
  async listTransactions(
    accountIds: string[],
    range: { since: Date; until: Date },
  ): Promise<MercuryTransaction[]> {
    const pageSchema = z.object({
      page: z.object({ nextPage: z.string().nullish() }),
      transactions: z.array(mercuryTransactionSchema),
    });

    const transactions: MercuryTransaction[] = [];
    for (let startAfter: string | null | undefined; ; ) {
      const params = new URLSearchParams({
        start: toIsoDate(range.since),
        end: toIsoDate(range.until),
        limit: String(PAGE_SIZE),
      });
      for (const accountId of accountIds) params.append("accountId", accountId);
      if (startAfter) params.set("start_after", startAfter);

      const { page, transactions: items } = await this.get(
        `/transactions?${params}`,
        pageSchema,
      );
      transactions.push(...items);
      if (!page.nextPage || items.length < PAGE_SIZE) return transactions;
      startAfter = page.nextPage;
    }
  }
}
