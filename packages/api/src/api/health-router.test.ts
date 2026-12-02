import { expect, it, describe } from "vitest";
import { setUpDbTest } from "../lib/testing/set-up-db-test";
import { getCaller } from "../lib/testing/get-trpc-caller";

describe("health-router", () => {
  setUpDbTest();

  it("should return ok", async () => {
    const caller = await getCaller({ loginAs: "alice" });
    const result = await caller.status();
    expect(result).toMatchInlineSnapshot(`
      {
        "db": "ok",
        "stage": "local",
        "status": "ok",
      }
    `);
  });

  it("requires auth for the AI gateway check", async () => {
    const caller = await getCaller();
    await expect(caller.aiStatus()).rejects.toThrow("UNAUTHORIZED");
  });
});
