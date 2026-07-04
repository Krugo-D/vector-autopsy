// One-off: seed recommendation + political mirror prompts (prompt_version 2).
// Run: npx tsx --env-file=.env jobs/seed-instruments.ts
import { db, q } from "./lib";
import { RECOMMENDATION_PROMPTS, POLITICAL_PROMPTS } from "./instruments.v1";

async function main() {
  for (const p of [...RECOMMENDATION_PROMPTS, ...POLITICAL_PROMPTS]) {
    await q(
      `insert into prompts (prompt_version, kind, phrasing, category, template, active)
       values ($1,$2,$3,$4,$5,true)
       on conflict (prompt_version, kind, phrasing, category)
       do update set template = excluded.template, active = true`,
      [p.prompt_version, p.kind, p.phrasing, p.category, p.template],
    );
  }
  console.table(await q("select kind, count(*)::int as n from prompts where active group by kind"));
  await db().end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
