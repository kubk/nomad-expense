import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";

const dbUrl = process.env.DB_URL;
if (!dbUrl) {
  throw new Error("DB_URL is required");
}

const databaseUrl = drizzle(
  postgres(dbUrl, {
    ssl: process.env.STAGE === "local" ? false : "require",
    max: 1,
  }),
);

const main = async () => {
  try {
    await migrate(databaseUrl, { migrationsFolder: "drizzle" });
    console.log("Migration complete");
    process.exit(0);
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
};
main();
