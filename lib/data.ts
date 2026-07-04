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
