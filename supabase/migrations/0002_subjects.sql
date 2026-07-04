-- Distinguish probed subjects from reference models that only appear in ranking lists.
alter table models add column is_subject boolean not null default false;
