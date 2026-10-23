export interface Env {
  /** Static assets binding (wrangler.toml [assets]). */
  ASSETS: Fetcher;
  /** Groq API key. Rotate these — they were shared in a chat transcript. */
  GROQ_API_KEY?: string;
  GROQ_API_KEY_2?: string;
  GROQ_API_KEY_3?: string;
  /** Neon Postgres connection string (pooled). */
  DATABASE_URL?: string;
}

/** Ordered list of keys so a rate-limited key can fall through to the next. */
export function groqKeys(env: Env): string[] {
  return [env.GROQ_API_KEY, env.GROQ_API_KEY_2, env.GROQ_API_KEY_3].filter(
    (k): k is string => typeof k === "string" && k.length > 0,
  );
}
