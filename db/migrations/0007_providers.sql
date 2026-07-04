-- Multi-provider support for the free-tier POC: subjects can be served by
-- different gateways (Zen free tier, Google AI Studio free tier). Conclusions
-- attach to "model X as served via <provider>"; the endpoint is already
-- recorded on every probe row.
alter table models add column provider text not null default 'zen';
