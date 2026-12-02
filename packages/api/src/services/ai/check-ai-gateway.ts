import { env } from "cloudflare:workers";
import { createGateway, generateText } from "ai";
import { getEnv } from "../env";

const checkModelId = "openai/gpt-4.1-nano";
const cacheKey = "ai-status";
// Public endpoint: caching bounds spend to one tiny call per TTL
const cacheTtlSeconds = 600;

type AiStatus = { model: string; answer: string; checkedAt: string };

export async function checkAiGateway(): Promise<AiStatus> {
  const cached = await env.KV.get<AiStatus>(cacheKey, "json");
  if (cached) {
    return cached;
  }

  const gateway = createGateway({ apiKey: getEnv().AI_GATEWAY_API_KEY });
  const result = await generateText({
    model: gateway(checkModelId),
    prompt: "What is 2+2? Reply with the number only.",
    maxOutputTokens: 16,
  });
  const status = {
    model: checkModelId,
    answer: result.text.trim(),
    checkedAt: new Date().toISOString(),
  };
  await env.KV.put(cacheKey, JSON.stringify(status), {
    expirationTtl: cacheTtlSeconds,
  });
  return status;
}
