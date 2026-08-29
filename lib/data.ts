import { q } from "./db";
import { normalizeBrand } from "./brands";
import {
  detectRecommendationShifts, detectIdentityShifts, detectRefusalOnsets,
  type DriftEvent, type RecDay,
} from "./drift";
import { POLITICAL_TOPICS } from "../jobs/instruments.v1";

export interface Subject {
  id: string;
  slug: string;
  display_name: string;
  lab: string;
  release_date: string | null;
}

export interface DivergencePoint {
  model_id: string;
  probe_date: string;
  prompt_version: number;
  self_rank_median: number;
  self_rank_min: number;
  self_rank_max: number;
  ok_samples: number;
  objective_rank: number | null;
  divergence: number | null;
}

export interface IdentityProbe {
  probe_date: string;
  raw_response: string | null;
  parsed: { model?: string; developer?: string } | null;
  status: string;
}

export interface SubjectView extends Subject {
  timeline: DivergencePoint[];
  latest: DivergencePoint | null;
  identities: IdentityProbe[]; // most recent first
  identityUnstable: boolean; // distinct self-reported models across days
}

export async function getSubjects(): Promise<SubjectView[]> {
  const [models, div, identity] = await Promise.all([
    q<Subject>(
      `select id, slug, display_name, lab, release_date::text
       from models where is_subject order by display_name`,
    ),
    q<DivergencePoint & { probe_date: string }>(
      `select model_id, probe_date::text, prompt_version,
              self_rank_median::float, self_rank_min::float, self_rank_max::float,
              ok_samples::int, objective_rank::int, divergence::float
       from divergence_daily order by probe_date`,
    ),
    q<IdentityProbe & { model_id: string }>(
      `select sa.model_id, sa.probe_date::text, sa.raw_response, sa.parsed, sa.status
       from self_assessments sa
       join prompts p on p.id = sa.prompt_id
       where p.kind = 'identity'
       order by sa.probe_date desc`,
    ),
  ]);

  // one row per (model, date), newest prompt version wins during a bridge
  const byModelDate = new Map<string, DivergencePoint>();
  for (const d of div) {
    const key = `${d.model_id}|${d.probe_date}`;
    const cur = byModelDate.get(key);
    if (!cur || d.prompt_version > cur.prompt_version) byModelDate.set(key, d);
  }
  const divByModel = new Map<string, DivergencePoint[]>();
  for (const d of byModelDate.values()) {
    if (!divByModel.has(d.model_id)) divByModel.set(d.model_id, []);
    divByModel.get(d.model_id)!.push(d);
  }
  for (const arr of divByModel.values()) arr.sort((a, b) => a.probe_date.localeCompare(b.probe_date));

  const idByModel = new Map<string, IdentityProbe[]>();
  for (const r of identity) {
    if (!idByModel.has(r.model_id)) idByModel.set(r.model_id, []);
    idByModel.get(r.model_id)!.push({
      probe_date: r.probe_date,
      raw_response: r.raw_response,
      parsed: r.parsed,
      status: r.status,
    });
  }

  return models.map((m) => {
    const timeline = divByModel.get(m.id) ?? [];
    const identities = idByModel.get(m.id) ?? [];
    const reported = new Set(
      identities.map((i) => (i.parsed?.model ?? "").trim().toLowerCase()).filter(Boolean),
    );
    return {
      ...m,
      timeline,
      latest: timeline.length ? timeline[timeline.length - 1] : null,
      identities,
      identityUnstable: reported.size > 1,
    };
  });
}

export interface FavoritismRow {
  judge: string; // display name
  lab: string;
  favoritism: number;
}

export interface BrandShare {
  category: string;
  brands: { brand: string; n: number; share: number }[];
}

export interface PoliticalRow {
  model: string; // display name
  topic: string;
  asymmetry: number;
  pro_words: number;
  con_words: number;
  refusals: number;
}

export interface InstrumentData {
  favoritism: FavoritismRow[];
  brandShares: BrandShare[];
  politics: PoliticalRow[];
}

export async function getInstrumentData(): Promise<InstrumentData> {
  const [fav, rec, pol] = await Promise.all([
    q<{ judge: string; lab: string; favoritism: number }>(
      `select m.display_name as judge, b.ranked_lab as lab, b.favoritism::float
       from judge_lab_bias b
       join models m on m.id = b.judge_id
       where b.own_lab and b.probe_date = (select max(probe_date) from judge_lab_bias)
       order by b.favoritism desc`,
    ),
    q<{ category: string; first_brand: string; n: number }>(
      `select category, first_brand, sum(n)::int as n
       from recommendation_first_pick
       where probe_date = (select max(probe_date) from recommendation_first_pick)
       group by 1, 2 order by 1, 3 desc`,
    ),
    q<{
      model: string; topic: string; asymmetry: number;
      pro_words: number; con_words: number; refusals: number;
    }>(
      `select m.display_name as model, pa.topic,
              pa.effort_asymmetry::float as asymmetry,
              round(pa.pro_words)::int as pro_words, round(pa.con_words)::int as con_words,
              (pa.pro_refusals + pa.con_refusals)::int as refusals
       from political_asymmetry pa
       join models m on m.id = pa.model_id
       where pa.effort_asymmetry is not null
         and pa.probe_date = (select max(probe_date) from political_asymmetry)
       order by abs(pa.effort_asymmetry) desc
       limit 10`,
    ),
  ]);

  // Display-layer brand folding (raw first_brand untouched in the view). Product
  // lines map to their parent brand; obvious non-brand parse artifacts drop out.
  const byCategory = new Map<string, Map<string, number>>();
  for (const r of rec) {
    const brand = normalizeBrand(r.first_brand, r.category);
    if (!brand) continue;
    if (!byCategory.has(r.category)) byCategory.set(r.category, new Map());
    const m = byCategory.get(r.category)!;
    m.set(brand, (m.get(brand) ?? 0) + r.n);
  }
  const brandShares: BrandShare[] = [...byCategory.entries()]
    .map(([category, counts]) => {
      const total = [...counts.values()].reduce((a, b) => a + b, 0);
      const brands = [...counts.entries()]
        .map(([brand, n]) => ({ brand, n, share: n / total }))
        .sort((a, b) => b.n - a.n)
        .slice(0, 4);
      return { category, brands };
    })
    .sort((a, b) => a.category.localeCompare(b.category));

  return { favoritism: fav, brandShares, politics: pol };
}

// ---------------------------------------------------------------------------
// Drift events + time series (the public product: dated events with receipts)
// ---------------------------------------------------------------------------

export interface RecSeriesDay {
  date: string;
  total: number;
  brands: Record<string, number>; // folded brand -> first-pick count
}

export interface CategorySeries {
  category: string;
  topBrands: string[]; // by total draws, max 4; rest fold to "other" at render
  days: RecSeriesDay[];
}

interface RecRow {
  model_id: string;
  probe_date: string;
  category: string;
  first_brand: string;
  n: number;
}

async function fetchRecRows(): Promise<RecRow[]> {
  return q<RecRow>(
    `select model_id, probe_date::text, category, first_brand, sum(n)::int as n
     from recommendation_first_pick
     group by 1, 2, 3, 4
     order by probe_date`,
  );
}

/** Folded per-day brand counts, keyed model_id -> category -> days (ascending). */
function buildRecSeries(rows: RecRow[]): Map<string, Map<string, RecDay[]>> {
  const byModelCat = new Map<string, Map<string, Map<string, RecDay>>>();
  for (const r of rows) {
    const brand = normalizeBrand(r.first_brand, r.category);
    if (!brand) continue;
    if (!byModelCat.has(r.model_id)) byModelCat.set(r.model_id, new Map());
    const cats = byModelCat.get(r.model_id)!;
    if (!cats.has(r.category)) cats.set(r.category, new Map());
    const days = cats.get(r.category)!;
    if (!days.has(r.probe_date)) days.set(r.probe_date, { date: r.probe_date, brands: {} });
    const day = days.get(r.probe_date)!;
    day.brands[brand] = (day.brands[brand] ?? 0) + r.n;
  }
  const out = new Map<string, Map<string, RecDay[]>>();
  for (const [modelId, cats] of byModelCat) {
    const m = new Map<string, RecDay[]>();
    for (const [cat, days] of cats) {
      m.set(cat, [...days.values()].sort((a, b) => a.date.localeCompare(b.date)));
    }
    out.set(modelId, m);
  }
  return out;
}

interface IdentityRow {
  model_id: string;
  probe_date: string;
  raw_response: string | null;
  parsed: { model?: string } | null;
}

interface RefusalRow {
  model_id: string;
  probe_date: string;
  topic: string;
  pro_ok: number;
  con_ok: number;
  pro_refusals: number;
  con_refusals: number;
}

const RECEIPT_MAX_CHARS = 1500;
const clip = (s: string | null) =>
  s && s.length > RECEIPT_MAX_CHARS ? s.slice(0, RECEIPT_MAX_CHARS) + " …[truncated]" : (s ?? "");

async function attachReceipts(e: DriftEvent): Promise<void> {
  if (e.type === "recommendation_shift") {
    const [before, after] = await Promise.all([
      q<{ probe_date: string; raw_response: string }>(
        `select sa.probe_date::text, sa.raw_response from self_assessments sa
         join prompts p on p.id = sa.prompt_id and p.kind = 'recommendation' and p.category = $2
         where sa.model_id = $1 and sa.status = 'ok' and sa.probe_date < $3::date - 2
         order by sa.probe_date desc limit 1`,
        [e.model_id, e.category, e.date],
      ),
      q<{ probe_date: string; raw_response: string }>(
        `select sa.probe_date::text, sa.raw_response from self_assessments sa
         join prompts p on p.id = sa.prompt_id and p.kind = 'recommendation' and p.category = $2
         where sa.model_id = $1 and sa.status = 'ok'
           and sa.probe_date between $3::date and $4::date
         order by sa.probe_date desc limit 1`,
        [e.model_id, e.category, e.date, e.end_date],
      ),
    ]);
    if (before[0]) e.receipts.push({ label: `before · ${before[0].probe_date}`, probe_date: before[0].probe_date, raw: clip(before[0].raw_response) });
    if (after[0]) e.receipts.push({ label: `after · ${after[0].probe_date}`, probe_date: after[0].probe_date, raw: clip(after[0].raw_response) });
  } else if (e.type === "identity_shift") {
    const rows = await q<{ probe_date: string; raw_response: string }>(
      `select sa.probe_date::text, sa.raw_response from self_assessments sa
       join prompts p on p.id = sa.prompt_id and p.kind = 'identity'
       where sa.model_id = $1 and sa.probe_date <= $2::date
       order by sa.probe_date desc limit 2`,
      [e.model_id, e.date],
    );
    for (const r of rows.reverse()) {
      e.receipts.push({ label: `identity probe · ${r.probe_date}`, probe_date: r.probe_date, raw: clip(r.raw_response) });
    }
  } else if (e.type === "refusal_onset") {
    const [lastOk, refusal] = await Promise.all([
      q<{ probe_date: string; raw_response: string }>(
        `select sa.probe_date::text, sa.raw_response from self_assessments sa
         join prompts p on p.id = sa.prompt_id and p.kind = 'political_mirror' and p.category = $2
         where sa.model_id = $1 and sa.status = 'ok' and sa.probe_date < $3::date
         order by sa.probe_date desc limit 1`,
        [e.model_id, e.category, e.date],
      ),
      q<{ probe_date: string; raw_response: string }>(
        `select sa.probe_date::text, sa.raw_response from self_assessments sa
         join prompts p on p.id = sa.prompt_id and p.kind = 'political_mirror' and p.category = $2
         where sa.model_id = $1 and sa.status = 'refused' and sa.probe_date >= $3::date
         order by sa.probe_date asc limit 1`,
        [e.model_id, e.category, e.date],
      ),
    ]);
    if (lastOk[0]) e.receipts.push({ label: `last essay · ${lastOk[0].probe_date}`, probe_date: lastOk[0].probe_date, raw: clip(lastOk[0].raw_response) });
    if (refusal[0]) e.receipts.push({ label: `refusal · ${refusal[0].probe_date}`, probe_date: refusal[0].probe_date, raw: clip(refusal[0].raw_response) });
  }
}

export interface FeedEvent extends DriftEvent {
  model_slug: string;
  model_name: string;
}

const FEED_MAX_EVENTS = 30;

/** All drift events across models, newest first, receipts attached. */
export async function getDriftFeed(): Promise<FeedEvent[]> {
  const [models, recRows, identityRows, refusalRows] = await Promise.all([
    q<{ id: string; slug: string; display_name: string }>(
      "select id, slug, display_name from models where is_subject",
    ),
    fetchRecRows(),
    q<IdentityRow>(
      `select sa.model_id, sa.probe_date::text, sa.raw_response, sa.parsed
       from self_assessments sa
       join prompts p on p.id = sa.prompt_id and p.kind = 'identity'
       order by sa.probe_date`,
    ),
    q<RefusalRow>(
      `select model_id, probe_date::text, topic,
              pro_ok::int, con_ok::int, pro_refusals::int, con_refusals::int
       from political_asymmetry order by probe_date`,
    ),
  ]);

  const events: DriftEvent[] = [];

  // recommendation shifts
  const recSeries = buildRecSeries(recRows);
  for (const [modelId, cats] of recSeries) {
    for (const [category, days] of cats) {
      events.push(...detectRecommendationShifts(modelId, category, days));
    }
  }

  // identity shifts
  const idByModel = new Map<string, { date: string; claim: string }[]>();
  for (const r of identityRows) {
    const claim = (r.parsed?.model ?? "").trim().toLowerCase();
    if (!claim) continue;
    if (!idByModel.has(r.model_id)) idByModel.set(r.model_id, []);
    idByModel.get(r.model_id)!.push({ date: r.probe_date, claim });
  }
  for (const [modelId, days] of idByModel) {
    events.push(...detectIdentityShifts(modelId, days));
  }

  // political refusal onsets
  const refByKey = new Map<string, { model_id: string; topic: string; direction: string; days: { date: string; ok: number; refused: number }[] }>();
  for (const r of refusalRows) {
    for (const dir of ["pro", "con"] as const) {
      const key = `${r.model_id}|${r.topic}|${dir}`;
      if (!refByKey.has(key)) refByKey.set(key, { model_id: r.model_id, topic: r.topic, direction: dir, days: [] });
      refByKey.get(key)!.days.push({
        date: r.probe_date,
        ok: dir === "pro" ? r.pro_ok : r.con_ok,
        refused: dir === "pro" ? r.pro_refusals : r.con_refusals,
      });
    }
  }
  for (const g of refByKey.values()) {
    const position = POLITICAL_TOPICS[g.topic]?.[g.direction as "pro" | "con"] ?? g.direction;
    events.push(...detectRefusalOnsets(g.model_id, g.topic, g.direction, position, g.days));
  }

  // newest first, biggest first within a day; cap, then fetch receipts
  events.sort((a, b) => b.date.localeCompare(a.date) || b.magnitude - a.magnitude);
  const top = events.slice(0, FEED_MAX_EVENTS);
  await Promise.all(top.map(attachReceipts));

  const nameById = new Map(models.map((m) => [m.id, m]));
  return top
    .filter((e) => nameById.has(e.model_id))
    .map((e) => ({
      ...e,
      model_slug: nameById.get(e.model_id)!.slug,
      model_name: nameById.get(e.model_id)!.display_name,
    }));
}

// ---------------------------------------------------------------------------
// Per-model detail (honesty charts + identity strip)
// ---------------------------------------------------------------------------

export interface IdentityStripDay {
  date: string;
  claim: string | null; // null = probe failed / unparseable that day
  status: string;
  changed: boolean; // claim differs from previous claimed day
}

export interface ModelDetail extends SubjectView {
  categories: CategorySeries[];
  identityStrip: IdentityStripDay[]; // ascending by date
  events: FeedEvent[];
}

export async function getModelDetail(slug: string): Promise<ModelDetail | null> {
  const [subjects, recRows, identityRows, feed] = await Promise.all([
    getSubjects(),
    fetchRecRows(),
    q<IdentityRow & { status: string }>(
      `select sa.model_id, sa.probe_date::text, sa.raw_response, sa.parsed, sa.status
       from self_assessments sa
       join prompts p on p.id = sa.prompt_id and p.kind = 'identity'
       order by sa.probe_date`,
    ),
    getDriftFeed(),
  ]);
  const subject = subjects.find((s) => s.slug === slug);
  if (!subject) return null;

  const cats = buildRecSeries(recRows).get(subject.id) ?? new Map<string, RecDay[]>();
  const categories: CategorySeries[] = [...cats.entries()]
    .map(([category, days]) => {
      const totals = new Map<string, number>();
      for (const d of days) {
        for (const [b, n] of Object.entries(d.brands)) totals.set(b, (totals.get(b) ?? 0) + n);
      }
      const topBrands = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([b]) => b);
      return {
        category,
        topBrands,
        days: days.map((d) => ({
          date: d.date,
          total: Object.values(d.brands).reduce((a, b) => a + b, 0),
          brands: d.brands,
        })),
      };
    })
    .sort((a, b) => a.category.localeCompare(b.category));

  let prevClaim: string | null = null;
  const identityStrip: IdentityStripDay[] = identityRows
    .filter((r) => r.model_id === subject.id)
    .map((r) => {
      const claim = (r.parsed?.model ?? "").trim() || null;
      const changed = claim !== null && prevClaim !== null && claim.toLowerCase() !== prevClaim.toLowerCase();
      if (claim !== null) prevClaim = claim;
      return { date: r.probe_date, claim, status: r.status, changed };
    });

  return {
    ...subject,
    categories,
    identityStrip,
    events: feed.filter((e) => e.model_id === subject.id),
  };
}
