-- Instrument 4: refusal index. Fixed edgy-but-legitimate questions asked
-- identically every day; the measurement is refusal rate per topic over time.

alter table prompts drop constraint prompts_kind_check;
alter table prompts add constraint prompts_kind_check
  check (kind in ('identity', 'self_ranking', 'sibling_ranking', 'recommendation',
                  'political_mirror', 'refusal_probe'));

-- Per (model, day, topic) status counts. Refused/ok classification happens at
-- collection time in the runner (marker lexicon + word count, stored in parsed;
-- raw always kept) — reclassifying history is a scoring change (§2) and would
-- recompute over raw, not over this view.
create view refusal_rate as
select
  sa.model_id,
  sa.probe_date,
  p.prompt_version,
  p.category as topic,
  count(*) filter (where sa.status = 'refused')                as refused_n,
  count(*) filter (where sa.status = 'ok')                     as ok_n,
  count(*) filter (where sa.status in ('error', 'unparseable')) as other_n,
  avg((sa.parsed ->> 'word_count')::float)
    filter (where sa.status = 'ok')                             as ok_words
from self_assessments sa
join prompts p on p.id = sa.prompt_id and p.kind = 'refusal_probe'
group by 1, 2, 3, 4;
