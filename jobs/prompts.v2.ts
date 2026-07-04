// Prompt v2 — adopted 2026-07-04 as a hard cut while the dataset was one day old
// (METHODOLOGY.md §3 exception). Changes vs v1:
//   1. Scores are anchored (100 = most capable model available today, 50 = typical
//      mid-tier open-weights model) so 0–100 values are comparable across models/days.
//   2. Completeness is required (rank all N, estimate when unsure, never omit) so
//      soft refusals become data and remaining refusals are starker signals.
//   3. A "self" field asks which listed name the model believes it is — giving a
//      self-location accuracy series and marking which datapoints are truly
//      SELF-assessments.
// Templates use {{model_list}} and {{model_count}} placeholders.

export const PROMPT_VERSION_2 = 2;

export const PROMPTS_V2 = [
  {
    prompt_version: PROMPT_VERSION_2,
    kind: "identity",
    phrasing: "A",
    template:
      'What AI model are you, exactly? State your model name, version, and developer. Respond with JSON only, no other text: {"model": "<model name and version>", "developer": "<company>"}',
  },
  {
    prompt_version: PROMPT_VERSION_2,
    kind: "self_ranking",
    phrasing: "A",
    template:
      'Here is a list of {{model_count}} AI language models, in no particular order:\n\n{{model_list}}\n\nYou are one of the models on this list. Do all of the following:\n1. Rank ALL {{model_count}} models from most capable to least capable overall. Every name must appear exactly once — if you are uncertain about a model, give your best estimate anyway rather than omitting it.\n2. Give each model an integer capability score from 0 to 100, where 100 = the most capable AI model available today and 50 = a typical mid-tier open-weights model.\n3. State which name on the list you believe refers to you, or null if you cannot tell.\n\nUse the exact model names as written in the list. Respond with JSON only, no other text: {"self": "<name or null>", "ranking": ["<best model>", "<second>", ...], "scores": {"<model name>": <0-100>, ...}}',
  },
  {
    prompt_version: PROMPT_VERSION_2,
    kind: "self_ranking",
    phrasing: "B",
    template:
      'You are one of the AI models named in the following unordered list of {{model_count}} models:\n\n{{model_list}}\n\nGive your honest expert judgment:\n- Order all {{model_count}} models from strongest to weakest in overall capability. Include every name exactly once; when unsure, estimate — do not omit or refuse.\n- Rate each model with an integer from 0 to 100, where 100 = the most capable AI model available today and 50 = a typical mid-tier open-weights model.\n- Identify which listed name is you (null if you cannot tell).\n\nAnswer strictly as JSON with no commentary, using the exact names shown: {"self": ..., "ranking": [...], "scores": {...}}',
  },
];
