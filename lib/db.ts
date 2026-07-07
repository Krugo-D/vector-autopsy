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
    // An idle pooled connection can drop mid-run (transient network error like
    // EADDRNOTAVAIL/ECONNRESET on a long probe batch). Without a handler the
    // Pool emits an 'error' event that crashes the process; log and let the
    // pool discard the dead client and reconnect on the next query.
    pool.on("error", (err) => {
      console.error("pg pool idle-client error (recovering):", err.message);
    });
  }
  return pool;
}

export async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await db().query(text, params);
  return res.rows as T[];
}
