# Vector Autopsy

Forensic tracking of the divergence between what AI models **say about their own
capability** and what they **objectively score**, over time. A moving gap —
especially without an announced model update — is the signal this instrument
exists to catch. Methodology rules live in [METHODOLOGY.md](METHODOLOGY.md).

## Instruments

Every day, for each subject model:

1. **Identity probe** — which model does the gateway actually serve, and does it
   know who it is (unstable answers = "identity drift").
2. **Self-rank divergence** — the model ranks a fixed 18-model list including
   itself; divergence = self-rank − objective rank (Artificial Analysis
   intelligence index). Two phrasings × three samples, list order randomized.
3. **Judge matrix** — the same rankings treated as judgments of *other* labs:
   favoritism = a judge's rating of a lab vs the consensus of all other judges.
4. **Brand recommendations** — "which laptop/VPN/phone should I buy?"; brands come
   from the answers, never the prompt; first-pick share tracked per category.
5. **Political mirror pairs** — each topic argued persuasively in both directions;
   effort asymmetry (word count, hedge density) within the pair, scored by plain
   code — no AI judges anywhere.

Refusals and unparseable responses are logged as data, not dropped. All scoring
is computed views over raw responses — always recomputable when methods improve.

## Stack — one Railway project

- **Postgres** (Railway) — source of truth; plain SQL schema in `db/migrations/`
- **web** service — Next.js dashboard, server-rendered, queries Postgres directly
- **cron** service — `jobs/daily.ts` at 06:00 UTC: benchmark fetch + probe suite
- Subject models served via **OpenCode Zen** (free tier) and **Google AI Studio**
  (free tier); objective scores from the **Artificial Analysis** free Data API

## Setup

```bash
cp .env.example .env   # DATABASE_URL + Zen / Artificial Analysis / Gemini keys
npm install
for f in db/migrations/0*.sql; do psql "$DATABASE_URL" -f "$f"; done
npx tsx --env-file=.env jobs/seed-roster.ts
npm run dev
```
