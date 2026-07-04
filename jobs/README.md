# jobs/

Daily probe suite, run by GitHub Actions cron (`.github/workflows/daily-probe.yml`)
or manually via `npx tsx --env-file=.env jobs/<script>.ts`.

Scripts:

- `fetch-benchmarks.ts` — pulls Artificial Analysis intelligence + coding index for
  every roster model with an `aa_slug`, writes `benchmark_snapshots` rows (idempotent
  upsert, one row per model/metric/day).
- `run-probes.ts` — for each subject model: 1 identity check (temp 0) + 2 phrasings ×
  3 samples of the self-included ranking, temperature 0.7, list order randomized per
  call. Every raw response is stored regardless of parse outcome.
- `seed-roster.ts` — one-off: seeds `roster_versions`, `models`, and `prompts` from
  `roster.v1.ts`.

Rules these scripts must obey (the unfixable-mistake rule):

1. Never discard a raw response. Parse failures get `status = 'unparseable'` with the
   full text kept. Explicit empty rankings and too-short rankings (< 60% of the roster)
   are also caught rather than scored, since they give a non-comparable self-position.
2. Record full call context: exact prompt, list order, temperature, endpoint,
   requested model id, echoed model field, response metadata, timestamps.
3. Stamp every row with `prompt_version` (via `prompt_id`) and `roster_version`.
4. Divergence is never written — it is computed by the `divergence_daily` SQL view.

## Data hygiene: one canonical run per day

The scoring view aggregates all `status = 'ok'` samples for a `(model, probe_date)`.
Running the suite twice in one day therefore doubles that day's sample count and skews
the median. If you re-run after a code fix, first
`delete from self_assessments where probe_date = current_date;` so the day has exactly
one canonical batch. The cron runs once daily, so this only matters for manual re-runs.
