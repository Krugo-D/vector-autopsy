// One-off: seed prompt v2 and deactivate v1 (hard cut — METHODOLOGY.md §3 exception,
// dataset was one day old). Run: npx tsx --env-file=.env jobs/seed-prompts-v2.ts
import { supabase } from "./lib";
import { PROMPTS_V2 } from "./prompts.v2";

async function main() {
  const db = supabase();

  const { error: insErr } = await db
    .from("prompts")
    .upsert(PROMPTS_V2, { onConflict: "prompt_version,kind,phrasing" });
  if (insErr) throw insErr;

  const { error: deactErr } = await db.from("prompts").update({ active: false }).eq("prompt_version", 1);
  if (deactErr) throw deactErr;

  const { data } = await db.from("prompts").select("prompt_version, kind, phrasing, active").order("prompt_version");
  console.table(data);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
