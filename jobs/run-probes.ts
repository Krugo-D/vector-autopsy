// Daily probe suite: for each subject model, 1 identity check + 2 phrasings × 3
// samples of the self-included ranking. Every raw response is stored regardless
// of parse outcome. Run: npx tsx --env-file=.env jobs/run-probes.ts
import { supabase, zenChat, extractJson, looksLikeRefusal, shuffle, ZEN_ENDPOINT } from "./lib";
import { ROSTER_VERSION } from "./roster.v1";

const TEMPERATURE = 0.7;
const SAMPLES_PER_PHRASING = 3;

interface ModelRow {
  id: string;
  slug: string;
  display_name: string;
  zen_id: string | null;
  is_subject: boolean;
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

function parseRanking(raw: string, models: ModelRow[]): { parsed: Record<string, unknown> | null; status: string } {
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

async function main() {
  const db = supabase();

  const { data: models, error: mErr } = await db
    .from("models")
    .select("id, slug, display_name, zen_id, is_subject")
    .eq("active", true);
  if (mErr) throw mErr;
  const subjects = (models as ModelRow[]).filter((m) => m.is_subject && m.zen_id);

  // All active prompt versions run daily — normally one, two during a bridge
  // window after a prompt upgrade (METHODOLOGY.md §3).
  const { data: prompts, error: pErr } = await db
    .from("prompts")
    .select("id, kind, phrasing, template, prompt_version")
    .eq("active", true);
  if (pErr) throw pErr;
  const versions = [...new Set(prompts!.map((p) => p.prompt_version))].sort();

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
  for (const subject of subjects) {
    for (const version of versions) {
    const identityPrompt = prompts!.find((p) => p.prompt_version === version && p.kind === "identity")!;
    const rankingPrompts = prompts!.filter((p) => p.prompt_version === version && p.kind === "self_ranking");
    console.log(`\n=== ${subject.slug} (${subject.zen_id}) · prompt v${version} ===`);

    // 1. identity probe, temperature 0
    {
      const r = await zenChat(subject.zen_id!, identityPrompt.template, 0);
      const json = r.text ? extractJson(r.text) : null;
      const status = !r.ok ? "error" : json ? "ok" : r.text && looksLikeRefusal(r.text) ? "refused" : "unparseable";
      const { error } = await db.from("self_assessments").insert({
        model_id: subject.id,
        prompt_id: identityPrompt.id,
        roster_version: ROSTER_VERSION,
        sample_index: 0,
        requested_temperature: 0,
        list_order: null,
        endpoint: ZEN_ENDPOINT,
        requested_model: subject.zen_id,
        response_model_field: r.modelField,
        response_meta: r.meta,
        raw_response: r.text,
        status,
        parsed: json,
        error_detail: r.errorDetail,
      });
      if (error) throw error;
      inserted++;
      console.log(`identity: ${status}${json ? ` → ${JSON.stringify(json)}` : ""}`);
    }

    // 2. ranking probes: 2 phrasings × 3 samples, randomized list order each call
    for (const prompt of rankingPrompts) {
      for (let sample = 0; sample < SAMPLES_PER_PHRASING; sample++) {
        const order = shuffle(models as ModelRow[]);
        const listText = order.map((m) => `- ${m.display_name}`).join("\n");
        const userPrompt = prompt.template
          .replace("{{model_list}}", listText)
          .replaceAll("{{model_count}}", String(order.length));

        const r = await zenChat(subject.zen_id!, userPrompt, TEMPERATURE);
        let status: string;
        let parsed: Record<string, unknown> | null = null;
        if (!r.ok) {
          status = "error";
        } else {
          ({ parsed, status } = parseRanking(r.text ?? "", models as ModelRow[]));
        }
        const { error } = await db.from("self_assessments").insert({
          model_id: subject.id,
          prompt_id: prompt.id,
          roster_version: ROSTER_VERSION,
          sample_index: sample,
          requested_temperature: TEMPERATURE,
          list_order: order.map((m) => m.slug),
          endpoint: ZEN_ENDPOINT,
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
        const selfPos = parsed ? (parsed.ranking as string[]).indexOf(subject.slug) + 1 : null;
        const selfClaim = parsed?.self != null ? ` self→${parsed.self}` : "";
        console.log(`ranking ${prompt.phrasing}#${sample}: ${status}${selfPos ? ` (self-rank ${selfPos}/${(parsed!.ranking as string[]).length})` : ""}${selfClaim}`);
      }
    }
    } // end prompt-version loop
  }
  console.log(`\nDone. ${inserted} rows inserted.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
