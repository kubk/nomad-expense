import { z } from "zod";
import type { BankConnection } from "../db-types";

const bankConnectionCredentialsSchema = z.discriminatedUnion("provider", [
  z.object({
    provider: z.literal("wise"),
    apiToken: z.string().min(1),
  }),
  z.object({
    provider: z.literal("mercury"),
    apiToken: z.string().min(1),
    // Mercury account to import from
    accountId: z.string().min(1),
  }),
]);

export type BankConnectionCredentials = z.infer<
  typeof bankConnectionCredentialsSchema
>;

export function getBankConnectionCredentials(
  connection: Pick<BankConnection, "credentials">,
) {
  return bankConnectionCredentialsSchema.parse(connection.credentials);
}
