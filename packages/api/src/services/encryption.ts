import { getEnv } from "./env";

// Stored as v1:<iv>:<ciphertext> in base64
const VERSION = "v1";
const IV_BYTES = 12;

function getKey() {
  return crypto.subtle.importKey(
    "raw",
    Buffer.from(getEnv().CREDENTIALS_ENCRYPTION_KEY, "base64"),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encrypt(plaintext: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await getKey(),
    new TextEncoder().encode(plaintext),
  );
  return [
    VERSION,
    Buffer.from(iv).toString("base64"),
    Buffer.from(ciphertext).toString("base64"),
  ].join(":");
}

export async function decrypt(encrypted: string): Promise<string> {
  const [version, iv, ciphertext] = encrypted.split(":");
  if (version !== VERSION || !iv || !ciphertext) {
    throw new Error("Value is not encrypted with a supported format");
  }
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: Buffer.from(iv, "base64") },
      await getKey(),
      Buffer.from(ciphertext, "base64"),
    );
    return new TextDecoder().decode(plaintext);
  } catch {
    throw new Error("Failed to decrypt: wrong key or modified value");
  }
}
