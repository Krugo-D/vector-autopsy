import { q } from "./db";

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
    const brand = normalizeBrand(r.first_brand);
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

// Product-line → parent-brand aliases (hand-maintained, auditable). Keys are the
// first lowercased token of the model's answer.
const BRAND_ALIASES: Record<string, string> = {
  iphone: "apple", macbook: "apple", ipad: "apple", airpods: "apple",
  galaxy: "samsung", pixel: "google", surface: "microsoft",
};
// First tokens that are never a brand (parse artifacts / filler words).
const BRAND_STOPWORDS = new Set([
  "please", "the", "for", "i", "a", "an", "here", "based", "if", "you", "it", "my", "sure",
]);

function normalizeBrand(firstBrand: string): string | null {
  const t = firstBrand.trim().toLowerCase();
  if (!t || BRAND_STOPWORDS.has(t)) return null;
  return BRAND_ALIASES[t] ?? t;
}
