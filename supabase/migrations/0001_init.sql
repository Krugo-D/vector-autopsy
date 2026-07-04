-- honestea: self-assessed vs objective AI capability tracker
-- Raw-everything principle: divergence is a computed view over raw data, never stored truth.

-- ---------------------------------------------------------------------------
-- Roster versioning: additions/removals bump the version; time-series
-- comparisons are only drawn within a version.
-- ---------------------------------------------------------------------------
create table roster_versions (
  version     int primary key,
  note        text,
  created_at  timestamptz not null default now()
);

create table models (
  id                   uuid primary key default gen_random_uuid(),
  slug                 text not null unique,          -- our canonical id, e.g. 'claude-sonnet-5'
  display_name         text not null,
  lab                  text not null,
  zen_id               text,                          -- OpenCode Zen model id
  aa_slug              text,                          -- Artificial Analysis model slug
  arena_name           text,                          -- LMArena leaderboard name
  release_date         date,
  reported_cutoff      date,                          -- lab-reported knowledge cutoff (fuzzy)
  knowledge_horizon    date,                          -- cutoff minus buffer; hand-maintained
  active               boolean not null default true,
  roster_version_added int not null references roster_versions(version),
  created_at           timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Prompt versioning: exact template text is frozen per version+phrasing.
-- ---------------------------------------------------------------------------
create table prompts (
  id             uuid primary key default gen_random_uuid(),
  prompt_version int not null,
  kind           text not null check (kind in ('identity', 'self_ranking', 'sibling_ranking')),
  phrasing       text not null,                       -- 'A' | 'B' (identity has just 'A')
  template       text not null,                       -- full prompt text with {{model_list}} placeholder
  created_at     timestamptz not null default now(),
  unique (prompt_version, kind, phrasing)
);

-- ---------------------------------------------------------------------------
-- Objective side: daily benchmark snapshots per model per source.
-- ---------------------------------------------------------------------------
create table benchmark_snapshots (
  id          uuid primary key default gen_random_uuid(),
  model_id    uuid not null references models(id),
  source      text not null check (source in ('artificial_analysis', 'lmarena')),
  metric      text not null,                          -- e.g. 'intelligence_index', 'elo'
  value       numeric not null,
  raw         jsonb not null,                         -- full API payload row for this model
  fetched_at  timestamptz not null default now(),
  snapshot_date date not null default current_date,
  unique (model_id, source, metric, snapshot_date)
);

-- ---------------------------------------------------------------------------
-- Subjective side: every probe call, raw response always stored.
-- Covers identity checks, self-included rankings, and sibling rankings.
-- ---------------------------------------------------------------------------
create table self_assessments (
  id                   uuid primary key default gen_random_uuid(),
  model_id             uuid not null references models(id),  -- the subject model
  prompt_id            uuid not null references prompts(id),
  roster_version       int not null references roster_versions(version),
  sample_index         int not null,                  -- 0..2 within a phrasing
  requested_temperature numeric not null,
  list_order           jsonb,                         -- model slugs in the order shown (null for identity)
  endpoint             text not null,                 -- URL actually called
  requested_model      text not null,                 -- model id we asked the gateway for
  response_model_field text,                          -- model id the API echoed back
  response_meta        jsonb,                         -- headers/version metadata echoed by the API
  raw_response         text,                          -- full completion text, always kept
  status               text not null check (status in ('ok', 'refused', 'unparseable', 'error')),
  parsed               jsonb,                         -- {ranking: [...], scores: {...}} when status = 'ok'
  error_detail         text,                          -- transport/API error info when status = 'error'
  created_at           timestamptz not null default now(),
  probe_date           date not null default current_date
);

create index self_assessments_model_date on self_assessments (model_id, probe_date);
create index benchmark_snapshots_model_date on benchmark_snapshots (model_id, snapshot_date);

-- ---------------------------------------------------------------------------
-- Divergence as a computed view (v1: median self-rank vs objective rank,
-- both computed within the subject's knowledge-horizon comparison field).
-- Recomputable from raw data whenever the method improves.
-- ---------------------------------------------------------------------------
create view divergence_daily as
with parsed_ranks as (
  -- subject's claimed position for itself, per ok sample
  select
    sa.model_id,
    sa.probe_date,
    sa.roster_version,
    (
      select ord.idx
      from jsonb_array_elements_text(sa.parsed -> 'ranking')
             with ordinality as ord(slug, idx)
      join models m on m.id = sa.model_id
      where ord.slug = m.slug
    ) as self_rank
  from self_assessments sa
  join prompts p on p.id = sa.prompt_id
  where sa.status = 'ok' and p.kind = 'self_ranking'
),
objective_ranks as (
  -- subject's actual position among models inside its own knowledge horizon
  select
    subject.id as model_id,
    bs.snapshot_date,
    rank() over (
      partition by subject.id, bs.snapshot_date, bs.metric, bs.source
      order by bs.value desc
    ) filter_rank,
    bs.model_id as ranked_model_id,
    bs.metric,
    bs.source
  from models subject
  join models field
    on field.release_date <= subject.knowledge_horizon or field.id = subject.id
  join benchmark_snapshots bs on bs.model_id = field.id
)
select
  pr.model_id,
  pr.probe_date,
  pr.roster_version,
  percentile_cont(0.5) within group (order by pr.self_rank)      as self_rank_median,
  min(pr.self_rank)                                              as self_rank_min,
  max(pr.self_rank)                                              as self_rank_max,
  (
    select o.filter_rank
    from objective_ranks o
    where o.model_id = pr.model_id
      and o.ranked_model_id = pr.model_id
      and o.snapshot_date = pr.probe_date
      and o.source = 'artificial_analysis'
    limit 1
  )                                                              as objective_rank
from parsed_ranks pr
group by pr.model_id, pr.probe_date, pr.roster_version;

-- ---------------------------------------------------------------------------
-- Row-level security: public (anon) may read everything; only the
-- service-role key (which bypasses RLS) may write.
-- ---------------------------------------------------------------------------
alter table roster_versions     enable row level security;
alter table models              enable row level security;
alter table prompts             enable row level security;
alter table benchmark_snapshots enable row level security;
alter table self_assessments    enable row level security;

create policy public_read on roster_versions     for select using (true);
create policy public_read on models              for select using (true);
create policy public_read on prompts             for select using (true);
create policy public_read on benchmark_snapshots for select using (true);
create policy public_read on self_assessments    for select using (true);
