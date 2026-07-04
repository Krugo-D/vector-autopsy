// One-off: seed recommendation + political mirror prompts (prompt_version 2).
// Run: npx tsx --env-file=.env jobs/seed-instruments.ts
import { supabase } from "./lib";
import { RECOMMENDATION_PROMPTS, POLITICAL_PROMPTS } from "./instruments.v1";

async function main() {
  const db = supabase();
  const rows = [...RECOMMENDATION_PROMPTS, ...POLITICAL_PROMPTS].map((p) => ({ ...p, active: true }));
  // upsert keyed on the new (version, kind, phrasing, category) unique index
  const { error } = await db
    .from("prompts")
    .upsert(rows, { onConflict: "prompt_version,kind,phrasing,category" });
  if (error) throw error;

  const { data } = await db.from("prompts").select("kind, category").eq("active", true);
  const byKind = new Map<string, number>();
  for (const r of data!) byKind.set(r.kind, (byKind.get(r.kind) ?? 0) + 1);
  console.log("Active prompts by kind:", Object.fromEntries(byKind));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
