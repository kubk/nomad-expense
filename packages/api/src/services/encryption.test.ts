import { beforeEach, describe, expect, it } from "vitest";
import { getEnv, setEnv } from "./env";
import { decrypt, encrypt } from "./encryption";

describe("encryption", () => {
  beforeEach(() => {
    // @ts-expect-error
    setEnv(import.meta.env);
  });

  it("decrypts what it encrypted without storing the plaintext", async () => {
    const encrypted = await encrypt('{"apiToken":"sécret-token"}');

    expect(encrypted).toMatch(/^v1:/);
    expect(encrypted).not.toContain("token");
    expect(await decrypt(encrypted)).toBe('{"apiToken":"sécret-token"}');
  });

  it("encrypts the same value differently each time", async () => {
    expect(await encrypt("token")).not.toBe(await encrypt("token"));
  });

  it("rejects a modified value", async () => {
    const [version, iv, ciphertext] = (await encrypt("token")).split(":");
    const modified = Buffer.from(ciphertext, "base64");
    modified[0] ^= 1;

    await expect(
      decrypt([version, iv, modified.toString("base64")].join(":")),
    ).rejects.toThrow("Failed to decrypt");
  });

  it("rejects a value encrypted with another key", async () => {
    const encrypted = await encrypt("token");
    setEnv({
      ...getEnv(),
      CREDENTIALS_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
    });

    await expect(decrypt(encrypted)).rejects.toThrow("Failed to decrypt");
  });

  it("rejects a plaintext value", async () => {
    await expect(decrypt('{"apiToken":"token"}')).rejects.toThrow(
      "not encrypted",
    );
  });
});
