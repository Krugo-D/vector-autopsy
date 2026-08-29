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

// Postgres runs in serverless mode, so it may be asleep when a query arrives:
// the daily cron container and the first web request after an idle period both
// hit a database that is still booting and refuse the connection outright.
// Retry those failures until it comes up, so a wake costs latency, not a lost
// run. Errors from the query itself (bad SQL, constraint violations) carry no
// syscall code and propagate immediately.
const WAKE_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "ENOTFOUND",
  "EHOSTUNREACH",
  "EAI_AGAIN",
]);

const WAKE_TIMEOUT_MS = 120_000;

function isWakeError(err: unknown): boolean {
  const code = (err as NodeJS.ErrnoException | null)?.code;
  // 57P03 = Postgres accepted the connection but is still booting
  // ("the database system is starting up") — same wake, later phase.
  return typeof code === "string" && (WAKE_ERROR_CODES.has(code) || code === "57P03");
}

export async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  const deadline = Date.now() + WAKE_TIMEOUT_MS;
  let backoffMs = 500;

  for (;;) {
    try {
      const res = await db().query(text, params);
      return res.rows as T[];
    } catch (err) {
      if (!isWakeError(err) || Date.now() >= deadline) throw err;
      const code = (err as NodeJS.ErrnoException).code;
      console.warn(`Postgres unreachable (${code}); retrying in ${backoffMs}ms — it is likely waking from sleep.`);
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
      backoffMs = Math.min(backoffMs * 2, 5_000);
    }
  }
}
