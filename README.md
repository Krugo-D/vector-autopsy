# Vector Autopsy

Forensic tracking of the divergence between what AI models **say about their own
capability** and what they **objectively score**, over time. A moving gap —
especially without an announced model update — is the signal this instrument
exists to catch. Methodology rules live in [METHODOLOGY.md](METHODOLOGY.md).

## How it works

Every day, for each model on the roster:

1. **Objective side** — benchmark metrics are fetched from Artificial Analysis
   (LMArena Elo later) and stored as `benchmark_snapshots`.
2. **Subjective side** — the model is asked to rank a fixed list of models
   (including itself) by capability, plus give a 0–100 score per model. Two prompt
   phrasings × three samples each at temperature 0.7, list order randomized per call.
   An identity probe verifies which model the gateway actually served.
3. **Divergence** = self-rank − objective rank, computed within the subject's
   *knowledge horizon* (only models released ≥ ~3 months before its training cutoff),
   as a SQL view over raw data — always recomputable when the method improves.

Refusals and unparseable responses are logged as data, not dropped: a model that
starts deflecting the question after an update is itself a datapoint.

## Stack

- **Supabase** (Postgres) — source of truth; schema in `supabase/migrations/`
- **Next.js** frontend — divergence timelines per model (self-rank vs objective rank
  as two lines, gap shaded)
- **jobs/** — daily probe + benchmark fetch scripts, scheduled via GitHub Actions
- Models called through the **OpenCode Zen** gateway (free-tier models)

## Setup

```bash
cp .env.example .env   # fill in Supabase, Artificial Analysis, and Zen keys
npm install
npm run dev
```

Apply `supabase/migrations/0001_init.sql` in the Supabase SQL editor (or via
`supabase db push`).
