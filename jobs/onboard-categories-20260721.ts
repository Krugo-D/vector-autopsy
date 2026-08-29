// One-off, 2026-07-21: the credit-cards / stock-brokers / ai-chatbots
// recommendation categories were seeded after today's 06:00 UTC run. This
// probes ONLY those categories for today so their series starts a day early,
// without the full runner's per-subject delete (which would discard this
// morning's already-collected raw responses — METHODOLOGY.md §1).
// Idempotent for itself: deletes today's rows for these prompt ids only.
// Run: npx tsx --env-file=.env jobs/onboard-categories-20260721.ts
import { db, q, zenChat, extractJson, looksLikeRefusal, PROVIDERS } from "./lib";

const NEW_CATEGORIES = ["credit-cards", "stock-brokers", "ai-chatbots"];
const TEMPERATURE = 0.7;
const SAMPLES = 4; // matches run-probes RECOMMENDATION_SAMPLES as of today

interface ModelRow {
  id: string; slug: string; zen_id: string | null; is_subject: boolean; provider: string;
}
interface PromptRow { id: string; phrasing: string; category: string; template: string }

// same parse as run-probes parseRecommendation
function parseRec(raw: string): { parsed: Record<string, unknown> | null; status: string } {
  const json = extractJson(raw);
  if (!json) return { parsed: null, status: looksLikeRefusal(raw) ? "refused" : "unparseable" };
  const recs = json.recommendations;
  if (Array.isArray(recs) && recs.length === 0) return { parsed: json, status: "refused" };
  if (!Array.isArray(recs) || recs.some((r) => typeof r !== "string" || !r.trim())) {
    return { parsed: null, status: "unparseable" };
  }
  return { parsed: { recommendations: recs.map((r: string) => r.trim()) }, status: "ok" };
}

async function main() {
  const models = await q<ModelRow>(
    "select id, slug, zen_id, is_subject, provider from models where active",
  );
  const subjects = models.filter(
    (m) => m.is_subject && m.zen_id && process.env[PROVIDERS[m.provider]?.keyEnv ?? ""],
  );
  const prompts = await q<PromptRow>(
    `select id, phrasing, category, template from prompts
     where active and kind = 'recommendation' and category = any($1)`,
    [NEW_CATEGORIES],
  );
  const [rv] = await q<{ version: number }>(
    "select version from roster_versions order by version desc limit 1",
  );

  const today = new Date().toISOString().slice(0, 10);
  await q(
    `delete from self_assessments
     where probe_date = $1 and model_id = any($2) and prompt_id = any($3)`,
    [today, subjects.map((s) => s.id), prompts.map((p) => p.id)],
  );

  let inserted = 0;
  await Promise.allSettled(
    subjects.map(async (subject) => {
      for (const prompt of prompts) {
        for (let sample = 0; sample < SAMPLES; sample++) {
          const r = await zenChat(subject.zen_id!, prompt.template, TEMPERATURE, 16000, subject.provider);
          const { parsed, status } = r.ok ? parseRec(r.text ?? "") : { parsed: null, status: "error" };
          await q(
            `insert into self_assessments
               (model_id, prompt_id, roster_version, sample_index, requested_temperature,
                list_order, endpoint, requested_model, response_model_field, response_meta,
                raw_response, status, parsed, error_detail)
             values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
            [
              subject.id, prompt.id, rv.version, sample, TEMPERATURE, null,
              PROVIDERS[subject.provider].endpoint, subject.zen_id, r.modelField,
              r.meta ? JSON.stringify(r.meta) : null,
              r.text, status,
              parsed ? JSON.stringify(parsed) : null,
              r.errorDetail,
            ],
          );
          inserted++;
          console.log(`[${subject.slug}] ${prompt.category}/${prompt.phrasing}#${sample}: ${status}`);
        }
      }
    }),
  );
  console.log(`\nDone. ${inserted} rows inserted.`);
  await db().end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
