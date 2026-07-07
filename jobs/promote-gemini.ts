// One-off: roster v2 (free POC) — promote Gemini 3 Flash from reference model
// to daily probed subject, served via Google AI Studio's free tier (1,500
// req/day; our suite needs ~63). Ranking list unchanged.
//
// PREREQUISITE: GEMINI_API_KEY in .env (free key from aistudio.google.com) and
// on the Railway cron service.
// Run: npx tsx --env-file=.env jobs/promote-gemini.ts
// First targeted batch:
//   SUBJECTS=gemini-3-5-flash npx tsx --env-file=.env jobs/run-probes.ts
import { db, q } from "./lib";

async function main() {
  await q(
    `insert into roster_versions (version, note) values (2,
       'v2: Gemini 3 Flash promoted to subject via Google AI Studio free tier; ranking list unchanged')
     on conflict (version) do nothing`,
  );
  await q(
    `update models set is_subject = true, provider = 'google', zen_id = 'gemini-3.5-flash'
     where slug = 'gemini-3-5-flash'`,
  );
  console.log(await q("select slug, provider from models where is_subject order by slug"));
  await db().end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
