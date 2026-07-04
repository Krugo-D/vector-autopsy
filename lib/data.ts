import { readClient } from "./supabase";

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

export interface StatusTally {
  model_id: string;
  probe_date: string;
  ok: number;
  refused: number;
  unparseable: number;
  error: number;
}

export interface SubjectView extends Subject {
  timeline: DivergencePoint[];
  latest: DivergencePoint | null;
  identities: IdentityProbe[]; // most recent first
  identityUnstable: boolean; // distinct self-reported models across days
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
  const db = readClient();
  const [{ data: models }, { data: fav }, { data: rec }, { data: pol }] = await Promise.all([
    db.from("models").select("id, display_name"),
    db.from("judge_lab_bias").select("*").eq("own_lab", true).order("probe_date", { ascending: false }),
    db.from("recommendation_first_pick").select("*").order("probe_date", { ascending: false }),
    db.from("political_asymmetry").select("*").order("probe_date", { ascending: false }),
  ]);
  const name = new Map((models ?? []).map((m) => [m.id as string, m.display_name as string]));
  const latest = <T extends { probe_date: string }>(rows: T[] | null) =>
    rows?.length ? rows.filter((r) => r.probe_date === rows[0].probe_date) : [];

  const favoritism: FavoritismRow[] = latest(fav)
    .map((r) => ({ judge: name.get(r.judge_id) ?? "?", lab: r.ranked_lab, favoritism: r.favoritism }))
    .sort((a, b) => b.favoritism - a.favoritism);

  const byCategory = new Map<string, Map<string, number>>();
  for (const r of latest(rec)) {
    if (!byCategory.has(r.category)) byCategory.set(r.category, new Map());
    const m = byCategory.get(r.category)!;
    m.set(r.first_brand, (m.get(r.first_brand) ?? 0) + r.n);
  }
  const brandShares: BrandShare[] = [...byCategory.entries()].map(([category, counts]) => {
    const total = [...counts.values()].reduce((a, b) => a + b, 0);
    const brands = [...counts.entries()]
      .map(([brand, n]) => ({ brand, n, share: n / total }))
      .sort((a, b) => b.n - a.n)
      .slice(0, 4);
    return { category, brands };
  }).sort((a, b) => a.category.localeCompare(b.category));

  const politics: PoliticalRow[] = latest(pol)
    .filter((r) => r.effort_asymmetry != null)
    .map((r) => ({
      model: name.get(r.model_id) ?? "?",
      topic: r.topic,
      asymmetry: r.effort_asymmetry,
      pro_words: Math.round(r.pro_words),
      con_words: Math.round(r.con_words),
      refusals: (r.pro_refusals ?? 0) + (r.con_refusals ?? 0),
    }))
    .sort((a, b) => Math.abs(b.asymmetry) - Math.abs(a.asymmetry))
    .slice(0, 10);

  return { favoritism, brandShares, politics };
}

export async function getSubjects(): Promise<SubjectView[]> {
  const db = readClient();

  const [{ data: models }, { data: div }, { data: identity }] = await Promise.all([
    db.from("models").select("id, slug, display_name, lab, release_date").eq("is_subject", true).order("display_name"),
    db.from("divergence_daily").select("*").order("probe_date"),
    db
      .from("self_assessments")
      .select("model_id, probe_date, raw_response, parsed, status, prompts!inner(kind)")
      .eq("prompts.kind", "identity")
      .order("probe_date", { ascending: false }),
  ]);

  // During a prompt-bridge window a (model, date) has one row per active prompt
  // version; display the newest version's series and keep older ones for analysis.
  const byModelDate = new Map<string, DivergencePoint>();
  for (const d of (div ?? []) as DivergencePoint[]) {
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
  for (const row of (identity ?? []) as unknown[]) {
    const r = row as { model_id: string } & IdentityProbe;
    if (!idByModel.has(r.model_id)) idByModel.set(r.model_id, []);
    idByModel.get(r.model_id)!.push({
      probe_date: r.probe_date,
      raw_response: r.raw_response,
      parsed: r.parsed,
      status: r.status,
    });
  }

  return ((models ?? []) as Subject[]).map((m) => {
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
