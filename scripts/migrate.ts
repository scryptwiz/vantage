/**
 * Apply SQL migrations using the unpooled Neon URL.
 * Usage: bun run db:migrate
 */
import { config } from "dotenv";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";

config({ path: ".env.local" });

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) {
  console.error("Set DATABASE_URL_UNPOOLED (or DATABASE_URL) in .env.local");
  process.exit(1);
}

const sql = neon(url);
const dir = join(process.cwd(), "db/migrations");
const files = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort();

for (const file of files) {
  const body = readFileSync(join(dir, file), "utf8");
  console.log(`Applying ${file}…`);
  // Split on semicolons so the HTTP driver can run one statement at a time.
  const statements = body
    .split(";")
    .map((s) =>
      s
        .split("\n")
        .filter((line) => !line.trimStart().startsWith("--"))
        .join("\n")
        .trim()
    )
    .filter((s) => s.length > 0);
  for (const statement of statements) {
    await sql.query(statement);
  }
  console.log(`  ok`);
}

console.log("Migrations complete.");
