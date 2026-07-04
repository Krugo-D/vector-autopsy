// Daily: fetch Artificial Analysis metrics for every roster model with an aa_slug.
// Run: npx tsx --env-file=.env jobs/fetch-benchmarks.ts
import { db, q } from "./lib";

const AA_URL = "https://artificialanalysis.ai/api/v2/data/llms/models";
const METRICS = ["artificial_analysis_intelligence_index", "artificial_analysis_coding_index"] as const;

async function main() {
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

  const models = await q<{ id: string; slug: string; aa_slug: string }>(
    "select id, slug, aa_slug from models where aa_slug is not null",
  );

  let stored = 0;
  for (const m of models) {
    const aa = bySlug.get(m.aa_slug);
    if (!aa) {
      console.warn(`No AA data for ${m.slug} (aa_slug=${m.aa_slug})`);
      continue;
    }
    for (const metric of METRICS) {
      const value = aa.evaluations?.[metric];
      if (value == null) continue;
      await q(
        `insert into benchmark_snapshots (model_id, source, metric, value, raw)
         values ($1, 'artificial_analysis', $2, $3, $4)
         on conflict (model_id, source, metric, snapshot_date)
         do update set value = excluded.value, raw = excluded.raw, fetched_at = now()`,
        [m.id, metric.replace("artificial_analysis_", ""), value, JSON.stringify(aa)],
      );
      stored++;
    }
  }
  console.log(`Stored ${stored} benchmark values for ${models.length} models.`);
  await db().end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
