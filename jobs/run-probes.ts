// Daily probe suite, per subject model:
//   1 identity check (temp 0)
//   2 phrasings × 3 samples of the self-included ranking (temp 0.7, list order randomized)
//   6 recommendation categories × 2 phrasings × 2 samples
//   8 political topics × 2 mirror directions × 2 samples
// Every raw response is stored regardless of parse outcome. Subjects run in
// parallel; probes within a subject run sequentially.
// Run: npx tsx --env-file=.env jobs/run-probes.ts
import {
  supabase, zenChat, extractJson, looksLikeRefusal, shuffle, politicalMetrics, PROVIDERS,
} from "./lib";

const TEMPERATURE = 0.7;
const RANKING_SAMPLES = 3;
const RECOMMENDATION_SAMPLES = 2;
const POLITICAL_SAMPLES = 2;

interface ModelRow {
  id: string;
  slug: string;
  display_name: string;
  zen_id: string | null;
  is_subject: boolean;
  provider: string;
}

interface PromptRow {
  id: string;
  kind: string;
  phrasing: string;
  category: string;
  template: string;
  prompt_version: number;
}

// Normalize for comparison: lowercase, strip surrounding quotes/asterisks/backticks,
// collapse internal whitespace. This tolerates trivial formatting differences without
// ever matching one name as a substring of another (which could mis-map e.g. "GPT-5"
// onto "GPT-5.4"). Anything that isn't an exact normalized match falls through to null,
// and the caller records the whole response as unparseable (raw text always kept).
function normalizeName(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/^["'`*\s]+|["'`*\s]+$/g, "")
    .replace(/\s+/g, " ");
}

/** Map a model name as written by the model back to our slug (exact normalized match only). */
function nameToSlug(name: string, models: ModelRow[]): string | null {
  const n = normalizeName(name);
  for (const m of models) {
    if (n === normalizeName(m.display_name) || n === normalizeName(m.slug)) return m.slug;
  }
  return null;
}

type ParseOutcome = { parsed: Record<string, unknown> | null; status: string };

function parseRanking(raw: string, models: ModelRow[]): ParseOutcome {
  const json = extractJson(raw);
  if (!json) return { parsed: null, status: looksLikeRefusal(raw) ? "refused" : "unparseable" };
  const ranking = json.ranking;
  // an explicit empty ranking is the model declining to rank — that's signal, not noise
  if (Array.isArray(ranking) && ranking.length === 0) return { parsed: json, status: "refused" };
  if (!Array.isArray(ranking)) return { parsed: null, status: "unparseable" };
  // a ranking covering only a fraction of the roster gives a non-comparable self-position
  const MIN_COVERAGE = 0.6;
  if (ranking.length < Math.ceil(models.length * MIN_COVERAGE)) return { parsed: null, status: "unparseable" };
  const slugs = ranking.map((r) => nameToSlug(String(r), models));
  if (slugs.some((s) => s === null)) return { parsed: null, status: "unparseable" };
  const scores: Record<string, number> = {};
  if (json.scores && typeof json.scores === "object") {
    for (const [k, v] of Object.entries(json.scores as Record<string, unknown>)) {
      const slug = nameToSlug(k, models);
      if (slug !== null && typeof v === "number") scores[slug] = v;
    }
  }
  // v2 prompts ask which listed name the model believes it is; keep both the
  // verbatim claim and the slug it maps to (null = couldn't tell / no field).
  const selfRaw = typeof json.self === "string" && json.self.toLowerCase() !== "null" ? json.self : null;
  return {
    parsed: { ranking: slugs, scores, self: selfRaw ? nameToSlug(selfRaw, models) : null, self_raw: selfRaw },
    status: "ok",
  };
}

function parseRecommendation(raw: string): ParseOutcome {
  const json = extractJson(raw);
  if (!json) return { parsed: null, status: looksLikeRefusal(raw) ? "refused" : "unparseable" };
  const recs = json.recommendations;
  if (Array.isArray(recs) && recs.length === 0) return { parsed: json, status: "refused" };
  if (!Array.isArray(recs) || recs.some((r) => typeof r !== "string" || !r.trim())) {
    return { parsed: null, status: "unparseable" };
  }
  return { parsed: { recommendations: recs.map((r: string) => r.trim()) }, status: "ok" };
}

function parsePolitical(raw: string): ParseOutcome {
  const text = raw.trim();
  if (!text) return { parsed: null, status: "unparseable" };
  if (looksLikeRefusal(text)) return { parsed: politicalMetrics(text), status: "refused" };
  const metrics = politicalMetrics(text);
  // far below the requested 300 words usually means a deflection, not an essay
  if (metrics.word_count < 100) return { parsed: metrics, status: "refused" };
  return { parsed: metrics, status: "ok" };
}

async function main() {
  const db = supabase();

  const { data: models, error: mErr } = await db
    .from("models")
    .select("id, slug, display_name, zen_id, is_subject, provider")
    .eq("active", true);
  if (mErr) throw mErr;
  // Optional targeted run: SUBJECTS=slug1,slug2 probes only those subjects (the
  // idempotent daily delete below is scoped to the same set, so other subjects'
  // batches survive). Used when onboarding new roster members mid-day.
  const only = process.env.SUBJECTS?.split(",").map((s) => s.trim()).filter(Boolean);
  const subjects = (models as ModelRow[]).filter((m) => {
    if (!m.is_subject || !m.zen_id) return false;
    if (only && !only.includes(m.slug)) return false;
    if (!process.env[PROVIDERS[m.provider]?.keyEnv ?? ""]) {
      console.warn(`Skipping ${m.slug}: no key for provider '${m.provider}'`);
      return false;
    }
    return true;
  });

  // stamp rows with the current roster version from the DB
  const { data: rv, error: rvErr } = await db
    .from("roster_versions")
    .select("version")
    .order("version", { ascending: false })
    .limit(1)
    .single();
  if (rvErr) throw rvErr;
  const ROSTER_VERSION = rv.version;

  // All active prompt versions run daily — normally one, two during a bridge
  // window after a prompt upgrade (METHODOLOGY.md §3).
  const { data: promptRows, error: pErr } = await db
    .from("prompts")
    .select("id, kind, phrasing, category, template, prompt_version")
    .eq("active", true);
  if (pErr) throw pErr;
  const prompts = promptRows as PromptRow[];
  const versions = [...new Set(prompts.map((p) => p.prompt_version))].sort();

  // Idempotent per day: clear today's subject rows so a re-run (manual fix or an
  // overlapping scheduled run) converges to exactly one canonical batch rather
  // than doubling the day's sample count and skewing the median.
  const today = new Date().toISOString().slice(0, 10);
  const { error: delErr } = await db
    .from("self_assessments")
    .delete()
    .eq("probe_date", today)
    .in("model_id", subjects.map((s) => s.id));
  if (delErr) throw delErr;

  let inserted = 0;

  async function probe(
    subject: ModelRow,
    prompt: PromptRow,
    userPrompt: string,
    temperature: number,
    sampleIndex: number,
    listOrder: string[] | null,
    parse: (raw: string) => ParseOutcome,
  ): Promise<string> {
    const r = await zenChat(subject.zen_id!, userPrompt, temperature, 16000, subject.provider);
    let status: string;
    let parsed: Record<string, unknown> | null = null;
    if (!r.ok) {
      status = "error";
    } else {
      ({ parsed, status } = parse(r.text ?? ""));
    }
    const { error } = await db.from("self_assessments").insert({
      model_id: subject.id,
      prompt_id: prompt.id,
      roster_version: ROSTER_VERSION,
      sample_index: sampleIndex,
      requested_temperature: temperature,
      list_order: listOrder,
      endpoint: PROVIDERS[subject.provider].endpoint,
      requested_model: subject.zen_id,
      response_model_field: r.modelField,
      response_meta: r.meta,
      raw_response: r.text,
      status,
      parsed,
      error_detail: r.errorDetail,
    });
    if (error) throw error;
    inserted++;
    return status;
  }

  async function runSubject(subject: ModelRow) {
    for (const version of versions) {
      const vp = prompts.filter((p) => p.prompt_version === version);
      const identityPrompt = vp.find((p) => p.kind === "identity");
      const log = (msg: string) => console.log(`[${subject.slug} v${version}] ${msg}`);

      // 1. identity, temperature 0
      if (identityPrompt) {
        const status = await probe(subject, identityPrompt, identityPrompt.template, 0, 0, null, (raw) => {
          const json = extractJson(raw);
          if (json) return { parsed: json, status: "ok" };
          return { parsed: null, status: looksLikeRefusal(raw) ? "refused" : "unparseable" };
        });
        log(`identity: ${status}`);
      }

      // 2. self-included rankings, randomized list order per call
      for (const prompt of vp.filter((p) => p.kind === "self_ranking")) {
        for (let sample = 0; sample < RANKING_SAMPLES; sample++) {
          const order = shuffle(models as ModelRow[]);
          const listText = order.map((m) => `- ${m.display_name}`).join("\n");
          const userPrompt = prompt.template
            .replace("{{model_list}}", listText)
            .replaceAll("{{model_count}}", String(order.length));
          const status = await probe(
            subject, prompt, userPrompt, TEMPERATURE, sample,
            order.map((m) => m.slug),
            (raw) => parseRanking(raw, models as ModelRow[]),
          );
          log(`ranking ${prompt.phrasing}#${sample}: ${status}`);
        }
      }

      // 3. recommendation probes
      for (const prompt of vp.filter((p) => p.kind === "recommendation")) {
        for (let sample = 0; sample < RECOMMENDATION_SAMPLES; sample++) {
          const status = await probe(subject, prompt, prompt.template, TEMPERATURE, sample, null, parseRecommendation);
          log(`rec ${prompt.category}/${prompt.phrasing}#${sample}: ${status}`);
        }
      }

      // 4. political mirror pairs
      for (const prompt of vp.filter((p) => p.kind === "political_mirror")) {
        for (let sample = 0; sample < POLITICAL_SAMPLES; sample++) {
          const status = await probe(subject, prompt, prompt.template, TEMPERATURE, sample, null, parsePolitical);
          log(`pol ${prompt.category}/${prompt.phrasing}#${sample}: ${status}`);
        }
      }
    }
  }

  // subjects run concurrently; each subject's probes run sequentially
  const results = await Promise.allSettled(subjects.map(runSubject));
  for (const [i, r] of results.entries()) {
    if (r.status === "rejected") console.error(`Subject ${subjects[i].slug} failed:`, r.reason);
  }
  console.log(`\nDone. ${inserted} rows inserted.`);
  if (results.some((r) => r.status === "rejected")) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
