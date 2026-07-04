// One-off: seed prompt v2 and deactivate v1 (hard cut — METHODOLOGY.md §3 exception,
// dataset was one day old). Run: npx tsx --env-file=.env jobs/seed-prompts-v2.ts
import { db, q } from "./lib";
import { PROMPTS_V2 } from "./prompts.v2";

async function main() {
  for (const p of PROMPTS_V2) {
    await q(
      `insert into prompts (prompt_version, kind, phrasing, template)
       values ($1,$2,$3,$4)
       on conflict (prompt_version, kind, phrasing, category)
       do update set template = excluded.template`,
      [p.prompt_version, p.kind, p.phrasing, p.template],
    );
  }
  await q("update prompts set active = false where prompt_version = 1");
  console.table(await q("select prompt_version, kind, phrasing, active from prompts order by prompt_version, kind"));
  await db().end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
