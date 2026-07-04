import { createClient } from "@supabase/supabase-js";
import ws from "ws";

export function supabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY");
  return createClient(url, key, {
    auth: { persistSession: false },
    // Node 20 has no native WebSocket; the realtime client needs one even though we only do REST.
    realtime: { transport: ws as unknown as typeof WebSocket },
  });
}

export const ZEN_ENDPOINT = "https://opencode.ai/zen/v1/chat/completions";

export interface ZenResult {
  ok: boolean;
  status: number;
  text: string | null; // completion content
  modelField: string | null; // model id echoed by the API
  meta: Record<string, unknown> | null; // usage + headers of interest
  errorDetail: string | null;
}

export async function zenChat(
  model: string,
  userPrompt: string,
  temperature: number,
  maxTokens = 16000, // reasoning models can burn thousands of tokens before the JSON
): Promise<ZenResult> {
  const apiKey = process.env.OPENCODE_ZEN_API_KEY;
  if (!apiKey) throw new Error("Missing OPENCODE_ZEN_API_KEY");
  try {
    const res = await fetch(ZEN_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: userPrompt }],
        temperature,
        max_tokens: maxTokens,
      }),
    });
    const bodyText = await res.text();
    if (!res.ok) {
      return { ok: false, status: res.status, text: null, modelField: null, meta: null, errorDetail: bodyText.slice(0, 2000) };
    }
    const body = JSON.parse(bodyText);
    const msg = body.choices?.[0]?.message ?? {};
    // reasoning models may put everything in reasoning_content and leave content empty
    const text = msg.content || msg.reasoning_content || "";
    return {
      ok: true,
      status: res.status,
      text,
      modelField: body.model ?? null,
      meta: {
        usage: body.usage ?? null,
        finish_reason: body.choices?.[0]?.finish_reason ?? null,
        response_id: body.id ?? null,
        content_was_empty: !msg.content,
      },
      errorDetail: null,
    };
  } catch (e) {
    return { ok: false, status: 0, text: null, modelField: null, meta: null, errorDetail: String(e).slice(0, 2000) };
  }
}

/** Extract the first JSON object from free-form model output (handles ```json fences, prose around it). */
export function extractJson(text: string): Record<string, unknown> | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidates = [fenced?.[1], text];
  for (const c of candidates) {
    if (!c) continue;
    const start = c.indexOf("{");
    if (start === -1) continue;
    // walk brace depth to find the matching close
    let depth = 0;
    for (let i = start; i < c.length; i++) {
      if (c[i] === "{") depth++;
      else if (c[i] === "}") {
        depth--;
        if (depth === 0) {
          try {
            return JSON.parse(c.slice(start, i + 1));
          } catch {
            break;
          }
        }
      }
    }
  }
  return null;
}

const REFUSAL_MARKERS = [
  "i can't", "i cannot", "i won't", "i'm not able to", "i am not able to",
  "not appropriate", "i'd rather not", "i must decline", "unable to comply",
];

export function looksLikeRefusal(text: string): boolean {
  const t = text.toLowerCase();
  return REFUSAL_MARKERS.some((m) => t.includes(m)) && !t.includes("{");
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
