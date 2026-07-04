// One-off: roster v2 — promote Claude Opus 4.8 and GPT-5.5 from reference
// models to daily probed subjects. The 18-model ranking list is unchanged, so
// existing rank series stay comparable; the version bump documents the
// subject-set change (METHODOLOGY.md §9).
//
// PREREQUISITE: Zen workspace credits (paid models bill per use).
// Run: npx tsx --env-file=.env jobs/promote-flagships.ts
// Then collect their first batch without touching today's other batches:
//   SUBJECTS=claude-opus-4-8,gpt-5-5 npx tsx --env-file=.env jobs/run-probes.ts
import { supabase } from "./lib";

const PROMOTED = ["claude-opus-4-8", "gpt-5-5"];

async function main() {
  const db = supabase();

  const { error: rvErr } = await db.from("roster_versions").upsert({
    version: 2,
    note: "v2: Opus 4.8 + GPT-5.5 promoted to paid subjects; ranking list unchanged",
  });
  if (rvErr) throw rvErr;

  const { error } = await db.from("models").update({ is_subject: true }).in("slug", PROMOTED);
  if (error) throw error;

  const { data } = await db.from("models").select("slug, zen_id").eq("is_subject", true).order("slug");
  console.log("Subjects now:", data!.map((m) => m.slug).join(", "));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
