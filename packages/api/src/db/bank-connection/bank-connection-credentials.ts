import { z } from "zod";
import type { BankConnection } from "../db-types";
import { decrypt, encrypt } from "../../services/encryption";

const bankConnectionCredentialsSchema = z.discriminatedUnion("provider", [
  z.object({
    provider: z.literal("wise"),
    apiToken: z.string().min(1),
  }),
  z.object({
    provider: z.literal("mercury"),
    apiToken: z.string().min(1),
    // Mercury checking account to import, along with the credit card accounts
    accountId: z.string().min(1),
  }),
]);

export type BankConnectionCredentials = z.infer<
  typeof bankConnectionCredentialsSchema
>;

export async function getBankConnectionCredentials(
  connection: Pick<BankConnection, "credentials">,
) {
  return bankConnectionCredentialsSchema.parse(
    JSON.parse(await decrypt(connection.credentials)),
  );
}

export function encryptBankConnectionCredentials(
  credentials: BankConnectionCredentials,
) {
  return encrypt(
    JSON.stringify(bankConnectionCredentialsSchema.parse(credentials)),
  );
}
