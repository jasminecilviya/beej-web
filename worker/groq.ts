/**
 * Thin Groq client.
 *
 * Groq is used for language only: phrasing an explanation the engine already
 * computed, answering farmer follow-ups, transcribing speech and speaking
 * replies. It never invents agronomy — the prompt carries the numbers.
 */
import { groqKeys, type Env } from "./env.ts";

const BASE = "https://api.groq.com/openai/v1";

/** Best reasoning model available to this key (128k context). */
export const PRIMARY_MODEL = "openai/gpt-oss-120b";
export const FAST_MODEL = "openai/gpt-oss-20b";
export const STT_MODEL = "whisper-large-v3-turbo";
export const TTS_MODEL = "canopylabs/orpheus-v1-english";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export class GroqUnavailable extends Error {}

/** Tries each configured key in turn so one rate-limited key is not fatal. */
async function withKeys<T>(env: Env, fn: (key: string) => Promise<T>): Promise<T> {
  const keys = groqKeys(env);
  if (keys.length === 0) throw new GroqUnavailable("No GROQ_API_KEY configured");
  let lastError: unknown = null;
  for (const key of keys) {
    try {
      return await fn(key);
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : String(error);
      // Only move to the next key on auth/rate/5xx style failures.
      if (!/429|401|403|5\d\d/.test(message)) throw error;
    }
  }
  throw lastError instanceof Error ? lastError : new GroqUnavailable(String(lastError));
}

async function readError(res: Response): Promise<string> {
  const text = await res.text().catch(() => "");
  return `Groq ${res.status}: ${text.slice(0, 400)}`;
}

export interface ChatOptions {
  json?: boolean;
  temperature?: number;
  maxTokens?: number;
  model?: string;
  reasoningEffort?: "low" | "medium" | "high";
}

/** One completion attempt. Returns the visible text, which may legitimately be empty. */
async function completion(key: string, body: Record<string, unknown>): Promise<string> {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await readError(res));
  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  return (data.choices?.[0]?.message?.content ?? "").trim();
}

export async function chat(
  env: Env,
  messages: ChatMessage[],
  opts: ChatOptions = {},
): Promise<string> {
  const model = opts.model ?? PRIMARY_MODEL;
  return withKeys(env, async (key) => {
    const body: Record<string, unknown> = {
      model,
      messages,
      temperature: opts.temperature ?? 0.3,
      max_tokens: opts.maxTokens ?? 900,
      // gpt-oss spends completion budget on hidden reasoning tokens. These are
      // short phrasing and translation tasks, so keep that budget for the words
      // the farmer actually reads — otherwise a long plan prompt can come back
      // with finish_reason "length" and an empty message.
      ...(model.startsWith("openai/gpt-oss")
        ? { reasoning_effort: opts.reasoningEffort ?? "low" }
        : {}),
      ...(opts.json ? { response_format: { type: "json_object" } } : {}),
    };
    const first = await completion(key, body);
    if (first) return first;
    // Still empty: retry once with more room before treating it as a failure.
    const retry = await completion(key, { ...body, max_tokens: Number(body.max_tokens) * 2 });
    if (!retry) throw new Error("Groq returned an empty completion");
    return retry;
  });
}

export async function transcribe(
  env: Env,
  audio: ArrayBuffer,
  filename: string,
  languageHint?: string,
): Promise<{ text: string; language: string }> {
  return withKeys(env, async (key) => {
    const form = new FormData();
    form.append("file", new Blob([audio]), filename);
    form.append("model", STT_MODEL);
    form.append("response_format", "verbose_json");
    if (languageHint) form.append("language", languageHint);
    const res = await fetch(`${BASE}/audio/transcriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
    });
    if (!res.ok) throw new Error(await readError(res));
    const data = (await res.json()) as { text?: string; language?: string };
    return { text: (data.text ?? "").trim(), language: data.language ?? languageHint ?? "en" };
  });
}

/** Groq TTS is English-only today; callers fall back to browser voices. */
export async function speak(env: Env, text: string, voice = "troy"): Promise<ArrayBuffer> {
  return withKeys(env, async (key) => {
    const res = await fetch(`${BASE}/audio/speech`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: TTS_MODEL,
        input: text.slice(0, 1200),
        voice,
        response_format: "mp3",
      }),
    });
    if (!res.ok) throw new Error(await readError(res));
    return res.arrayBuffer();
  });
}
