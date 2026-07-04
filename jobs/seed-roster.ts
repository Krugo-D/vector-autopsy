// One-off: seed roster_versions, models, and prompts for roster v1.
// Run: npx tsx --env-file=.env jobs/seed-roster.ts
import { supabase } from "./lib";
import { ROSTER, ROSTER_VERSION, PROMPTS } from "./roster.v1";

async function main() {
  const db = supabase();

  const { error: rvErr } = await db
    .from("roster_versions")
    .upsert({ version: ROSTER_VERSION, note: "v1: 4 free Zen subjects + 14 reference models" });
  if (rvErr) throw rvErr;

  const { error: mErr } = await db.from("models").upsert(
    ROSTER.map((m) => ({ ...m, roster_version_added: ROSTER_VERSION, active: true })),
    { onConflict: "slug" },
  );
  if (mErr) throw mErr;

  const { error: pErr } = await db
    .from("prompts")
    .upsert(PROMPTS, { onConflict: "prompt_version,kind,phrasing" });
  if (pErr) throw pErr;

  const { data: models } = await db.from("models").select("slug, is_subject").order("slug");
  console.log(`Seeded roster v${ROSTER_VERSION}: ${models?.length} models (${models?.filter((m) => m.is_subject).length} subjects), ${PROMPTS.length} prompts.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
