import { text } from "node:stream/consumers";
import { setEnv } from "../src/services/env";
import { encryptBankConnectionCredentials } from "../src/db/bank-connection/bank-connection-credentials";

/**
 * Prints the value to store in bank_connection.credentials
 * echo '{"provider":"wise","apiToken":"..."}' | pnpm exec dotenvx run -q -f .dev.vars -- tsx bin/encrypt-bank-credentials.ts
 */
async function main() {
  setEnv(process.env);
  const credentials = JSON.parse(await text(process.stdin));
  console.log(await encryptBankConnectionCredentials(credentials));
}

main();
