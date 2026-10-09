import { neon } from "@neondatabase/serverless";

function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set");
  }
  return url;
}

/** Lazily create a tagged-template SQL client (pooled URL). */
export function sql() {
  return neon(getDatabaseUrl());
}
