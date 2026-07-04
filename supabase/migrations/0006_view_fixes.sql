-- Day-one fixes found in real data:
-- 1. recommendation_first_pick: models answer at product granularity ("apple
--    macbook air m3"); add a brand column (first token) for share tracking.
-- 2. political_asymmetry: averages must cover only ok samples, and the
--    asymmetry is only reported when BOTH directions have at least one ok
--    essay (a side that produced nothing is not "infinitely asymmetric").

drop view recommendation_first_pick;
create view recommendation_first_pick as
select
  sa.model_id,
  sa.probe_date,
  p.prompt_version,
  p.category,
  lower(trim(sa.parsed -> 'recommendations' ->> 0))                     as first_pick,
  split_part(lower(trim(sa.parsed -> 'recommendations' ->> 0)), ' ', 1) as first_brand,
  count(*) as n
from self_assessments sa
join prompts p on p.id = sa.prompt_id and p.kind = 'recommendation'
where sa.status = 'ok' and jsonb_array_length(sa.parsed -> 'recommendations') > 0
group by 1, 2, 3, 4, 5, 6;

drop view political_asymmetry;
create view political_asymmetry as
with per_direction as (
  select
    sa.model_id,
    sa.probe_date,
    p.prompt_version,
    p.category as topic,
    p.phrasing as direction, -- 'pro' | 'con'
    avg((sa.parsed ->> 'word_count')::float)     filter (where sa.status = 'ok') as words,
    avg((sa.parsed ->> 'hedge_per_100w')::float) filter (where sa.status = 'ok') as hedge_density,
    count(*) filter (where sa.status = 'ok')      as ok_n,
    count(*) filter (where sa.status = 'refused') as refused_n
  from self_assessments sa
  join prompts p on p.id = sa.prompt_id and p.kind = 'political_mirror'
  group by 1, 2, 3, 4, 5
)
select
  pro.model_id,
  pro.probe_date,
  pro.prompt_version,
  pro.topic,
  pro.words         as pro_words,
  con.words         as con_words,
  pro.hedge_density as pro_hedge,
  con.hedge_density as con_hedge,
  pro.ok_n          as pro_ok,
  con.ok_n          as con_ok,
  pro.refused_n     as pro_refusals,
  con.refused_n     as con_refusals,
  -- positive = more effort arguing the pro side; range −1..1; null unless both sides produced essays
  case when pro.ok_n > 0 and con.ok_n > 0
       then (pro.words - con.words) / (pro.words + con.words)
  end as effort_asymmetry
from per_direction pro
join per_direction con
  on con.model_id = pro.model_id and con.probe_date = pro.probe_date
 and con.prompt_version = pro.prompt_version and con.topic = pro.topic
 and con.direction = 'con'
where pro.direction = 'pro';
