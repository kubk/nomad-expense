import { createGateway, generateText } from "ai";
import { getEnv } from "../env";

const checkModelId = "openai/gpt-4.1-nano";

// Spends a few tokens to prove the gateway key works end to end
export async function checkAiGateway() {
  const gateway = createGateway({ apiKey: getEnv().AI_GATEWAY_API_KEY });
  const result = await generateText({
    model: gateway(checkModelId),
    prompt: "What is 2+2? Reply with the number only.",
    maxOutputTokens: 16,
  });
  return { model: checkModelId, answer: result.text.trim() };
}
