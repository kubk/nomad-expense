import { z } from "zod";

// Keys must be declared in wrangler.jsonc (secrets.required) so a prod deploy
// fails when one is missing. Run `pnpm run cf-typegen` after changing either side.
const envSchema = z.object({
  DB_URL: z.string(),
  STAGE: z.enum(["local", "production"]),
  FRONTEND_URL: z.string(),
  TELEGRAM_BOT_TOKEN: z.string(),
  TELEGRAM_OIDC_CLIENT_ID: z.string().regex(/^\d+$/),
  AI_GATEWAY_API_KEY: z.string(),
  // 32 random bytes in base64: `openssl rand -base64 32`
  CREDENTIALS_ENCRYPTION_KEY: z
    .base64()
    .refine((key) => Buffer.from(key, "base64").length === 32),
  ERROR_REPORT_TELEGRAM_BOT_TOKEN: z.string().optional(),
  ERROR_REPORT_TELEGRAM_CHAT_ID: z.string().optional(),
} satisfies Partial<Record<keyof Cloudflare.Env, z.ZodType>>);

type Env = z.infer<typeof envSchema>;

let env: Env | undefined;

export function getEnv() {
  if (!env) {
    throw new Error("Should not be reached. Call setEnv first");
  }
  return env;
}

export function setEnv(envInput: unknown) {
  // if ("HYPERDRIVE" in envInput) {
  //   envInput.DB_URL = envInput.HYPERDRIVE.connectionString;
  // }
  env = envSchema.parse(envInput);
}
