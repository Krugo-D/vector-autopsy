// One-off: roster v2 (free POC) — promote Gemini 3 Flash from reference model
// to daily probed subject, served via Google AI Studio's free tier (1,500
// req/day; our suite needs ~63). Ranking list unchanged.
//
// PREREQUISITE: GEMINI_API_KEY in .env (free key from aistudio.google.com) and
// as a GitHub Actions secret for the cron.
// Run: npx tsx --env-file=.env jobs/promote-gemini.ts
// First targeted batch:
//   SUBJECTS=gemini-3-flash npx tsx --env-file=.env jobs/run-probes.ts
import { supabase } from "./lib";

async function main() {
  const db = supabase();

  const { error: rvErr } = await db.from("roster_versions").upsert({
    version: 2,
    note: "v2: Gemini 3 Flash promoted to subject via Google AI Studio free tier; ranking list unchanged",
  });
  if (rvErr) throw rvErr;

  const { error } = await db
    .from("models")
    .update({ is_subject: true, provider: "google", zen_id: "gemini-3-flash" })
    .eq("slug", "gemini-3-flash");
  if (error) throw error;

  const { data } = await db.from("models").select("slug, provider").eq("is_subject", true).order("slug");
  console.log("Subjects now:", data!.map((m) => `${m.slug} (${m.provider})`).join(", "));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
