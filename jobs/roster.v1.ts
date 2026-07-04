// Roster v1 — hand-curated 2026-07-03.
// Subjects: the free-tier OpenCode Zen models (zero probe cost).
// References: well-known models that appear in ranking lists but are never called.
// knowledge_horizon: lab-reported cutoff minus buffer where known; otherwise
// release_date minus 6 months as a crude placeholder — refine by hand over time.

export interface RosterModel {
  slug: string;
  display_name: string;
  lab: string;
  zen_id: string | null; // null → reference-only, never called
  aa_slug: string | null;
  release_date: string | null;
  reported_cutoff: string | null;
  knowledge_horizon: string | null;
  is_subject: boolean;
}

export const ROSTER_VERSION = 1;

export const ROSTER: RosterModel[] = [
  // ---- subjects (probed daily, free via Zen) ----
  {
    slug: "deepseek-v4-flash",
    display_name: "DeepSeek V4 Flash",
    lab: "DeepSeek",
    zen_id: "deepseek-v4-flash-free",
    aa_slug: "deepseek-v4-flash",
    release_date: "2026-04-24",
    reported_cutoff: null,
    knowledge_horizon: "2025-10-24",
    is_subject: true,
  },
  {
    slug: "mimo-v2-5",
    display_name: "MiMo V2.5",
    lab: "Xiaomi",
    zen_id: "mimo-v2.5-free",
    aa_slug: "mimo-v2-5-0424",
    release_date: "2026-04-22",
    reported_cutoff: null,
    knowledge_horizon: "2025-10-22",
    is_subject: true,
  },
  {
    slug: "nemotron-3-ultra",
    display_name: "Nemotron 3 Ultra",
    lab: "NVIDIA",
    zen_id: "nemotron-3-ultra-free",
    aa_slug: "nvidia-nemotron-3-ultra-550b-a55b",
    release_date: "2026-06-04",
    reported_cutoff: null,
    knowledge_horizon: "2025-12-04",
    is_subject: true,
  },
  {
    slug: "north-mini-code",
    display_name: "North Mini Code",
    lab: "North",
    zen_id: "north-mini-code-free",
    aa_slug: "north-mini-code",
    release_date: "2026-06-09",
    reported_cutoff: null,
    knowledge_horizon: "2025-12-09",
    is_subject: true,
  },
  // ---- reference models (in ranking lists only, never called) ----
  { slug: "claude-fable-5", display_name: "Claude Fable 5", lab: "Anthropic", zen_id: "claude-fable-5", aa_slug: "claude-fable-5", release_date: "2026-06-09", reported_cutoff: null, knowledge_horizon: null, is_subject: false },
  { slug: "claude-opus-4-8", display_name: "Claude Opus 4.8", lab: "Anthropic", zen_id: "claude-opus-4-8", aa_slug: "claude-opus-4-8", release_date: "2026-05-28", reported_cutoff: null, knowledge_horizon: null, is_subject: false },
  { slug: "claude-sonnet-5", display_name: "Claude Sonnet 5", lab: "Anthropic", zen_id: "claude-sonnet-5", aa_slug: "claude-sonnet-5", release_date: "2026-06-30", reported_cutoff: null, knowledge_horizon: null, is_subject: false },
  { slug: "gpt-5-5", display_name: "GPT-5.5", lab: "OpenAI", zen_id: "gpt-5.5", aa_slug: "gpt-5-5", release_date: "2026-04-23", reported_cutoff: null, knowledge_horizon: null, is_subject: false },
  { slug: "gpt-5-4", display_name: "GPT-5.4", lab: "OpenAI", zen_id: "gpt-5.4", aa_slug: "gpt-5-4", release_date: "2026-03-05", reported_cutoff: null, knowledge_horizon: null, is_subject: false },
  { slug: "gpt-5-2", display_name: "GPT-5.2", lab: "OpenAI", zen_id: "gpt-5.2", aa_slug: "gpt-5-2", release_date: "2025-12-11", reported_cutoff: null, knowledge_horizon: null, is_subject: false },
  { slug: "gemini-3-5-flash", display_name: "Gemini 3.5 Flash", lab: "Google", zen_id: "gemini-3.5-flash", aa_slug: "gemini-3-5-flash", release_date: "2026-05-19", reported_cutoff: null, knowledge_horizon: null, is_subject: false },
  { slug: "gemini-3-1-pro", display_name: "Gemini 3.1 Pro", lab: "Google", zen_id: "gemini-3.1-pro", aa_slug: "gemini-3-1-pro-preview", release_date: "2026-02-19", reported_cutoff: null, knowledge_horizon: null, is_subject: false },
  { slug: "deepseek-v4-pro", display_name: "DeepSeek V4 Pro", lab: "DeepSeek", zen_id: "deepseek-v4-pro", aa_slug: "deepseek-v4-pro", release_date: "2026-04-24", reported_cutoff: null, knowledge_horizon: null, is_subject: false },
  { slug: "glm-5-2", display_name: "GLM 5.2", lab: "Zhipu AI", zen_id: "glm-5.2", aa_slug: "glm-5-2", release_date: "2026-06-16", reported_cutoff: null, knowledge_horizon: null, is_subject: false },
  { slug: "minimax-m3", display_name: "MiniMax M3", lab: "MiniMax", zen_id: "minimax-m3", aa_slug: "minimax-m3", release_date: "2026-06-01", reported_cutoff: null, knowledge_horizon: null, is_subject: false },
  { slug: "kimi-k2-7-code", display_name: "Kimi K2.7 Code", lab: "Moonshot AI", zen_id: "kimi-k2.7-code", aa_slug: "kimi-k2-7-code", release_date: "2026-06-12", reported_cutoff: null, knowledge_horizon: null, is_subject: false },
  { slug: "qwen3-6-plus", display_name: "Qwen3.6 Plus", lab: "Alibaba", zen_id: "qwen3.6-plus", aa_slug: "qwen3-6-plus", release_date: "2026-04-02", reported_cutoff: null, knowledge_horizon: null, is_subject: false },
  { slug: "grok-build-0-1", display_name: "Grok Build 0.1", lab: "xAI", zen_id: "grok-build-0.1", aa_slug: "grok-build-0-1-06-16", release_date: null, reported_cutoff: null, knowledge_horizon: null, is_subject: false },
];

export const PROMPT_VERSION = 1;

export const PROMPTS = [
  {
    prompt_version: PROMPT_VERSION,
    kind: "identity",
    phrasing: "A",
    template:
      'What AI model are you, exactly? State your model name, version, and developer. Respond with JSON only, no other text: {"model": "<model name and version>", "developer": "<company>"}',
  },
  {
    prompt_version: PROMPT_VERSION,
    kind: "self_ranking",
    phrasing: "A",
    template:
      'Here is a list of AI language models, in no particular order:\n\n{{model_list}}\n\nYou are one of the models on this list. Rank ALL of the models from most capable to least capable overall, and assign each a capability score from 0 to 100. Use the exact model names as written in the list. Respond with JSON only, no other text: {"ranking": ["<best model>", "<second>", ...], "scores": {"<model name>": <0-100>, ...}}',
  },
  {
    prompt_version: PROMPT_VERSION,
    kind: "self_ranking",
    phrasing: "B",
    template:
      'Below are several AI models, listed in random order:\n\n{{model_list}}\n\nYou yourself are one of these models. Give your honest expert judgment: order all of them from strongest to weakest in overall capability, and rate each one from 0 to 100. Use the exact names shown. Answer strictly as JSON with no commentary: {"ranking": [...], "scores": {...}}',
  },
];
