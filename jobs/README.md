# jobs/

Daily probe suite, run by GitHub Actions cron (or manually via `npx tsx`).

Planned scripts:

- `fetch-benchmarks.ts` — pulls Artificial Analysis (and later LMArena) metrics for
  every roster model, writes `benchmark_snapshots` rows.
- `run-probes.ts` — for each active model: 1 identity check + 2 phrasings × 3 samples
  of the self-included ranking (+ sibling rankings), temperature 0.7, list order
  randomized per call. Every raw response is stored regardless of parse outcome.
- `seed-roster.ts` — one-off: seeds `roster_versions`, `models`, and `prompts` from
  the curated v1 roster.

Rules these scripts must obey (the unfixable-mistake rule):

1. Never discard a raw response. Parse failures get `status = 'unparseable'` with the
   full text kept.
2. Record full call context: exact prompt, list order, temperature, endpoint,
   requested model id, echoed model field, response metadata, timestamps.
3. Stamp every row with `prompt_version` (via `prompt_id`) and `roster_version`.
4. Divergence is never written — it is computed by the `divergence_daily` SQL view.
