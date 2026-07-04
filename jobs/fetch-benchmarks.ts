// Daily: fetch Artificial Analysis metrics for every roster model with an aa_slug.
// Run: npx tsx --env-file=.env jobs/fetch-benchmarks.ts
import { supabase } from "./lib";

const AA_URL = "https://artificialanalysis.ai/api/v2/data/llms/models";
const METRICS = ["artificial_analysis_intelligence_index", "artificial_analysis_coding_index"] as const;

async function main() {
  const db = supabase();
  const apiKey = process.env.ARTIFICIAL_ANALYSIS_API_KEY;
  if (!apiKey) throw new Error("Missing ARTIFICIAL_ANALYSIS_API_KEY");

  const res = await fetch(AA_URL, { headers: { "x-api-key": apiKey } });
  if (!res.ok) throw new Error(`AA API ${res.status}: ${(await res.text()).slice(0, 500)}`);
  const aaModels: any[] = (await res.json()).data;
  // AA can list multiple variants per slug (reasoning/non-reasoning); keep the highest-intelligence one
  const bySlug = new Map<string, any>();
  for (const m of aaModels) {
    const cur = bySlug.get(m.slug);
    const ii = m.evaluations?.artificial_analysis_intelligence_index ?? -1;
    if (!cur || ii > (cur.evaluations?.artificial_analysis_intelligence_index ?? -1)) bySlug.set(m.slug, m);
  }

  const { data: models, error } = await db.from("models").select("id, slug, aa_slug").not("aa_slug", "is", null);
  if (error) throw error;

  const rows = [];
  for (const m of models!) {
    const aa = bySlug.get(m.aa_slug!);
    if (!aa) {
      console.warn(`No AA data for ${m.slug} (aa_slug=${m.aa_slug})`);
      continue;
    }
    for (const metric of METRICS) {
      const value = aa.evaluations?.[metric];
      if (value == null) continue;
      rows.push({
        model_id: m.id,
        source: "artificial_analysis",
        metric: metric.replace("artificial_analysis_", ""),
        value,
        raw: aa,
      });
    }
  }

  const { error: insErr } = await db
    .from("benchmark_snapshots")
    .upsert(rows, { onConflict: "model_id,source,metric,snapshot_date" });
  if (insErr) throw insErr;
  console.log(`Stored ${rows.length} benchmark values for ${models!.length} models.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
