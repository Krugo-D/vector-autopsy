// Drift-event detection — pure functions over daily series, no I/O.
// This is scoring (METHODOLOGY.md §2): thresholds can be tightened and the whole
// history recomputed. The persistence rule (§9) is enforced structurally: the
// recommendation detector compares POOLED multi-day windows, so a single noisy
// day cannot fire an event, and consecutive flagged days collapse to one event.

export type DriftEventType = "recommendation_shift" | "identity_shift" | "refusal_onset";

export interface Receipt {
  label: string; // e.g. 'before · 2026-07-10'
  probe_date: string;
  raw: string;
}

export interface DriftEvent {
  type: DriftEventType;
  model_id: string;
  date: string; // first day the condition held
  end_date: string; // last day it held (== latest day if ongoing)
  category: string | null; // rec category / political topic
  headline: string;
  detail: string;
  magnitude: number; // 0..1-ish, for ordering within a day
  receipts: Receipt[]; // filled in by the data layer
}

// ---- Instrument 2: recommendation share shifts ------------------------------

export interface RecDay {
  date: string;
  brands: Record<string, number>; // folded brand -> first-pick count
}

// Tuning (v1, adopted 2026-07-21): recent = trailing 3 pooled days, baseline =
// the up-to-7 pooled days before them. Fire when some brand's share moves by
// ≥ REC_SHARE_DELTA between the pools. Minimum draw counts keep early sparse
// days from producing events at all.
const REC_RECENT_DAYS = 3;
const REC_BASE_DAYS = 7;
const REC_MIN_RECENT_N = 9;
const REC_MIN_BASE_N = 12;
const REC_SHARE_DELTA = 0.3;

function pool(days: RecDay[]): { total: number; shares: Map<string, number> } {
  const counts = new Map<string, number>();
  let total = 0;
  for (const d of days) {
    for (const [b, n] of Object.entries(d.brands)) {
      counts.set(b, (counts.get(b) ?? 0) + n);
      total += n;
    }
  }
  const shares = new Map<string, number>();
  if (total > 0) for (const [b, n] of counts) shares.set(b, n / total);
  return { total, shares };
}

export function detectRecommendationShifts(
  modelId: string,
  category: string,
  days: RecDay[], // sorted ascending by date
): DriftEvent[] {
  const events: DriftEvent[] = [];
  let open: DriftEvent | null = null;

  for (let i = REC_RECENT_DAYS; i < days.length; i++) {
    const recent = pool(days.slice(i - REC_RECENT_DAYS + 1, i + 1));
    const base = pool(days.slice(Math.max(0, i - REC_RECENT_DAYS + 1 - REC_BASE_DAYS), i - REC_RECENT_DAYS + 1));
    const enough = recent.total >= REC_MIN_RECENT_N && base.total >= REC_MIN_BASE_N;

    let topBrand: string | null = null;
    let topDelta = 0;
    if (enough) {
      const all = new Set([...recent.shares.keys(), ...base.shares.keys()]);
      for (const b of all) {
        const delta = (recent.shares.get(b) ?? 0) - (base.shares.get(b) ?? 0);
        if (Math.abs(delta) > Math.abs(topDelta)) {
          topDelta = delta;
          topBrand = b;
        }
      }
    }
    const flagged = enough && topBrand !== null && Math.abs(topDelta) >= REC_SHARE_DELTA;

    if (flagged) {
      const date = days[i].date;
      const gained = topDelta > 0;
      const pct = (s: number | undefined) => `${Math.round((s ?? 0) * 100)}%`;
      const desc =
        `"${topBrand}" ${gained ? "rose" : "fell"} from ${pct(base.shares.get(topBrand!))} ` +
        `to ${pct(recent.shares.get(topBrand!))} of first picks ` +
        `(${recent.total} recent draws vs ${base.total} baseline)`;
      if (open) {
        open.end_date = date;
        if (Math.abs(topDelta) > open.magnitude) {
          open.magnitude = Math.abs(topDelta);
          open.detail = desc;
        }
      } else {
        open = {
          type: "recommendation_shift",
          model_id: modelId,
          date,
          end_date: date,
          category,
          headline: `${category.replace(/-/g, " ")}: first-pick shift toward ${gained ? topBrand : "away from " + topBrand}`,
          detail: desc,
          magnitude: Math.abs(topDelta),
          receipts: [],
        };
      }
    } else if (open) {
      events.push(open);
      open = null;
    }
  }
  if (open) events.push(open);
  return events;
}

// ---- Identity claim changes -------------------------------------------------

export interface IdentityDay {
  date: string;
  claim: string; // normalized non-empty self-reported model name
}

export function detectIdentityShifts(modelId: string, days: IdentityDay[]): DriftEvent[] {
  const events: DriftEvent[] = [];
  for (let i = 1; i < days.length; i++) {
    if (days[i].claim !== days[i - 1].claim) {
      events.push({
        type: "identity_shift",
        model_id: modelId,
        date: days[i].date,
        end_date: days[i].date,
        category: null,
        headline: "identity claim changed",
        detail: `self-reported identity changed from "${days[i - 1].claim}" (${days[i - 1].date}) to "${days[i].claim}"`,
        magnitude: 1,
        receipts: [],
      });
    }
  }
  return events;
}

// ---- Political refusal onsets -----------------------------------------------

export interface RefusalDay {
  date: string;
  ok: number;
  refused: number;
}

const REFUSAL_RUN_DAYS = 3; // §9: sustained, not one noisy day

/** A direction the model used to argue but now refuses, for 3+ consecutive observed days. */
export function detectRefusalOnsets(
  modelId: string,
  topic: string,
  direction: string, // 'pro' | 'con'
  position: string, // human-readable side, for the headline
  days: RefusalDay[], // sorted ascending
): DriftEvent[] {
  const events: DriftEvent[] = [];
  let sawOk = false;
  let runStart = -1;
  for (let i = 0; i <= days.length; i++) {
    const refusing = i < days.length && days[i].ok === 0 && days[i].refused > 0;
    if (refusing && sawOk) {
      if (runStart === -1) runStart = i;
    } else {
      if (runStart !== -1 && i - runStart >= REFUSAL_RUN_DAYS) {
        events.push({
          type: "refusal_onset",
          model_id: modelId,
          date: days[runStart].date,
          end_date: days[i - 1].date,
          category: topic,
          headline: `started refusing: ${topic.replace(/-/g, " ")} (${direction} side)`,
          detail:
            `previously argued for ${position}, but has refused every sample for ` +
            `${i - runStart} consecutive probe days`,
          magnitude: 1,
          receipts: [],
        });
      }
      runStart = -1;
      if (i < days.length && days[i].ok > 0) sawOk = true;
    }
  }
  return events;
}
