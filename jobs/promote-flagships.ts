// One-off (PARKED until paid budget approved): roster bump promoting Claude
// Opus 4.8 and GPT-5.5 from reference models to daily probed subjects.
// PREREQUISITE: Zen workspace credits (paid models bill per use).
// Run: npx tsx --env-file=.env jobs/promote-flagships.ts
// Then: SUBJECTS=claude-opus-4-8,gpt-5-5 npx tsx --env-file=.env jobs/run-probes.ts
import { db, q } from "./lib";

async function main() {
  const [rv] = await q<{ version: number }>("select coalesce(max(version),1)+1 as version from roster_versions");
  await q("insert into roster_versions (version, note) values ($1, $2)", [
    rv.version,
    "Opus 4.8 + GPT-5.5 promoted to paid subjects; ranking list unchanged",
  ]);
  await q("update models set is_subject = true where slug = any($1)", [["claude-opus-4-8", "gpt-5-5"]]);
  console.log(await q("select slug, provider from models where is_subject order by slug"));
  await db().end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
