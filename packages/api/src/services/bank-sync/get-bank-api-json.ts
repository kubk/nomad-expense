import { z } from "zod";

const MAX_ATTEMPTS = 3;

// GET with a bearer token, retrying rate limits and server errors
export async function getBankApiJson<T>(params: {
  bank: string;
  url: string;
  token: string;
  schema: z.ZodType<T>;
}): Promise<T> {
  const { bank, url, token, schema } = params;
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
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
      const { pathname } = new URL(url);
      throw new Error(
        `${bank} API ${pathname} responded ${response.status}: ${body.slice(0, 300)}`,
      );
    }

    return schema.parse(await response.json());
  }
}
