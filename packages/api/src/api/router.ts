import { sql } from "drizzle-orm";
import { getEnv } from "../services/env";
import { protectedProcedure, publicProcedure } from "./trpc";
import { checkAiGateway } from "../services/ai/check-ai-gateway";
import { t } from "./trpc";
import { expenseRouter } from "./transaction-router";
import { accountRouter } from "./account-router";
import { familyRouter } from "./family-router";
import { telegramSignin, telegramSigninConfig } from "./telegram-signin-router";
import { botRouter } from "./bot-router";

export const router = t.router({
  status: publicProcedure.query(async ({ ctx }) => {
    const result = await ctx.db.execute(sql`SELECT 1 as ok`);
    return {
      status: "ok",
      stage: getEnv().STAGE,
      db: result[0]?.ok === 1 ? "ok" : "error",
    };
  }),
  // Behind auth so strangers can't spend gateway credits
  aiStatus: protectedProcedure.query(() => checkAiGateway()),
  expenses: expenseRouter,
  accounts: accountRouter,
  bot: botRouter,
  family: familyRouter,
  telegramSigninConfig,
  telegramSignin,
});
