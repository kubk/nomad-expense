// TEMPORARY: one-off import rule setup, removed right after use
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../services/db";
import {
  accountTable,
  transactionImportRuleTable,
  userTable,
} from "../db/schema";
import { transactionImportRuleType } from "../db/enums";

const SETUP_KEY_SHA256 =
  "ee79eabb8d83e91d7a74c4ef09242b3b1ca830d21ae8c17788f21e05b1377331";

const inputSchema = z.object({
  telegramId: z.string(),
  rules: z
    .array(
      z.object({
        accountId: z.uuid(),
        name: z.string().min(1),
        type: z.enum(transactionImportRuleType),
      }),
    )
    .min(1),
});

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function addRules(input: z.infer<typeof inputSchema>) {
  const db = getDb();
  const [user] = await db
    .select({ familyId: userTable.familyId })
    .from(userTable)
    .where(eq(userTable.telegramId, input.telegramId));
  if (!user) throw new Error("User not found");

  const accountIds = [...new Set(input.rules.map((rule) => rule.accountId))];
  const accounts = await db
    .select({ id: accountTable.id })
    .from(accountTable)
    .where(
      and(
        inArray(accountTable.id, accountIds),
        eq(accountTable.familyId, user.familyId),
      ),
    );
  if (accounts.length !== accountIds.length) {
    throw new Error("Some accounts aren't in the family");
  }
  for (const rule of input.rules) new RegExp(rule.name);

  const existing = await db
    .select()
    .from(transactionImportRuleTable)
    .where(inArray(transactionImportRuleTable.accountId, accountIds));
  const newRules = input.rules.filter(
    (rule) =>
      !existing.some(
        (row) =>
          row.accountId === rule.accountId &&
          row.name === rule.name &&
          row.type === rule.type,
      ),
  );
  if (newRules.length > 0) {
    await db.insert(transactionImportRuleTable).values(newRules);
  }

  return db
    .select({
      accountId: transactionImportRuleTable.accountId,
      name: transactionImportRuleTable.name,
      type: transactionImportRuleTable.type,
    })
    .from(transactionImportRuleTable)
    .where(inArray(transactionImportRuleTable.accountId, accountIds));
}

export async function tmpImportRulesHandler(
  request: Request,
): Promise<Response> {
  const key = request.headers.get("x-setup-key") ?? "";
  if ((await sha256(key)) !== SETUP_KEY_SHA256) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const input = inputSchema.parse(await request.json());
    return Response.json(await addRules(input));
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 400 },
    );
  }
}
