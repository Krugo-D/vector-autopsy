-- Prompt upgradability (METHODOLOGY.md §3): multiple prompt versions can be
-- active at once during a bridge window. The probe runner sends every active
-- version daily; the divergence view keys on prompt_version so each version
-- produces its own comparable series.

alter table prompts add column active boolean not null default true;

drop view divergence_daily;
create view divergence_daily as
with parsed_ranks as (
  select
    sa.model_id,
    sa.probe_date,
    sa.roster_version,
    p.prompt_version,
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
objective as (
  select
    bs.model_id,
    bs.snapshot_date,
    rank() over (partition by bs.snapshot_date order by bs.value desc) as obj_rank
  from benchmark_snapshots bs
  where bs.source = 'artificial_analysis' and bs.metric = 'intelligence_index'
),
grouped as (
  select
    pr.model_id,
    pr.probe_date,
    pr.roster_version,
    pr.prompt_version,
    percentile_cont(0.5) within group (order by pr.self_rank) as self_rank_median,
    min(pr.self_rank) as self_rank_min,
    max(pr.self_rank) as self_rank_max,
    count(*)          as ok_samples
  from parsed_ranks pr
  where pr.self_rank is not null
  group by pr.model_id, pr.probe_date, pr.roster_version, pr.prompt_version
)
select
  g.*,
  o.obj_rank as objective_rank,
  g.self_rank_median - o.obj_rank as divergence
from grouped g
left join lateral (
  select o.obj_rank
  from objective o
  where o.model_id = g.model_id and o.snapshot_date <= g.probe_date
  order by o.snapshot_date desc
  limit 1
) o on true;
