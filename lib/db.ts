import { Pool } from "pg";

// Single Postgres access path for the UI (server-rendered reads) and the jobs
// (cron writes). DATABASE_URL: Railway internal URL in deployed services,
// the public proxy URL locally.
let pool: Pool | null = null;

export function db(): Pool {
  if (!pool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("Missing DATABASE_URL");
    pool = new Pool({ connectionString: url, max: 5 });
  }
  return pool;
}

export async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await db().query(text, params);
  return res.rows as T[];
}
