import { z } from "zod";

// Keys must be declared in wrangler.jsonc (secrets.required) so a prod deploy
// fails when one is missing. Run `pnpm run cf-typegen` after changing either side.
type DeclaredEnvKey = keyof Cloudflare.Env | "LOCAL_API_DELAY_MS";

const envSchema = z.object({
  DB_URL: z.string(),
  STAGE: z.enum(["local", "production"]),
  FRONTEND_URL: z.string(),
  TELEGRAM_BOT_TOKEN: z.string(),
  TELEGRAM_OIDC_CLIENT_ID: z.string().regex(/^\d+$/),
  AI_GATEWAY_API_KEY: z.string(),
  ERROR_REPORT_TELEGRAM_BOT_TOKEN: z.string().optional(),
  ERROR_REPORT_TELEGRAM_CHAT_ID: z.string().optional(),
  // Artificial per-request delay on STAGE=local; set to 0 when real network latency is present.
  LOCAL_API_DELAY_MS: z.coerce.number().int().min(0).default(1000),
} satisfies Partial<Record<DeclaredEnvKey, z.ZodType>>);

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
