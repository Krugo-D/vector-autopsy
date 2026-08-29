# Methodology rules

These are standing project rules, not suggestions. They exist because the core
asymmetry of this project is unfixable: **self-assessments are unrepeatable.** A
response not collected on a given day, under a given prompt, is gone forever. The
objective side can be re-fetched; the subjective side cannot.

## 1. The raw-everything rule (the only unfixable mistake)

Every probe stores the full raw response plus its complete context: exact prompt,
model list and shown order, temperature, endpoint, requested model id, echoed model
field, response metadata, timestamps, `prompt_version`, `roster_version`. The only
unrecoverable error in this project is a raw response we didn't save or a context
field we didn't record. Everything else is fixable later.

## 2. Scoring changes are free; prompt changes are not

- **Scoring** (parsing, divergence formula, aggregation, refusal classification) is
  a *computed view over raw data* — never stored truth. Change the method, recompute
  the entire history under it. Iterate freely.
- **The prompt is the instrument.** Changing it changes what is measured, and old
  datapoints cannot be re-collected under the new prompt.

## 3. Prompt upgrades require a bridge

Prompts are versioned and never edited in place. To upgrade:

1. Add the v(N+1) prompts as new rows and mark them `active`.
2. Keep vN `active` alongside for a **2–4 week overlap window** — both versions run
   daily. The overlap measures empirically how much of any shift is method vs model.
3. After the window, deactivate vN. Time-series claims across the cut lean on the
   bridge data.

Exception: while a series is only days old, a hard cut is fine — there is no
history worth bridging.

## 4. Change rarely, batch changes, let consistency be the product

Every prompt change costs a bridge window and a permanent footnote. Do not iterate
casually. Collect improvement ideas, batch them into one versioned upgrade, and
prefer boring consistency: the dataset's value is that day 400 is measured
identically to day 1.

## 5. One canonical run per day

The scoring view aggregates all `ok` samples per `(model, probe_date)`. The probe
job deletes today's subject rows before inserting, so re-runs converge to exactly
one canonical daily batch instead of skewing the median.

## 6. Refusals are data

`refused`, `unparseable`, and `error` are logged with raw text, never dropped. A
model that *starts* refusing to compare itself after an update is a first-class
event this project exists to catch.

## 7. Conclusions attach to "model X as served via OpenCode Zen"

Identity probes show gateway-served models misreporting who they are. We never
claim to measure "the model" in the abstract — only the thing actually answering
our API calls, identity-probed daily.

## 8. Lead with change, not level

Day-one divergence *levels* mostly measure trained self-image and cutoff
ignorance — a critic who says so is right. The defensible signal is a divergence
gap that **moves** without an announced model update. Headline visuals and claims
follow the time series, not the snapshot.

## 9. A drift "event" requires persistence, not one noisy day

Publicly flagged events (recommendation share shifts, identity changes, new
refusals) are the product's credibility — one debunked event costs more than ten
missed ones. An event is only surfaced when the shift is sustained for **3+
consecutive days** against a trailing baseline, and public share charts always
display the underlying sample count. Detection thresholds are scoring (§2):
tighten or recompute freely over history; never loosen just to have news.

## 10. Roster changes are versioned too

Adding or removing models changes every other model's possible ranks for
compositional reasons. Roster edits bump `roster_version`; cross-version
comparisons are drawn within a version or over the intersection of models.
