// One-off, 2026-08-30: retire north-mini-code as a daily subject. Zen removed
// the model — every probe since at least 2026-08-09 errors with "Model
// north-mini-code-free is not supported" (21 days of 100% failure; the dead
// series itself stays in the archive as the event record). The model stays
// `active` as a ranking-list reference, so list composition is unchanged —
// roster v3 documents the subject-set change (METHODOLOGY.md §10).
// Run: npx tsx --env-file=.env jobs/retire-north-mini-20260830.ts
import { db, q } from "./lib";

async function main() {
  await q(
    `insert into roster_versions (version, note) values (3,
       'v3: north-mini-code retired as subject (removed from Zen gateway, 100% probe errors since 2026-08-09); stays in ranking lists as reference')
     on conflict (version) do nothing`,
  );
  await q("update models set is_subject = false where slug = 'north-mini-code'");
  console.log(await q("select slug, provider from models where is_subject order by slug"));
  await db().end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
