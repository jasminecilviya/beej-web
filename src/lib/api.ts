import type {
  CropPlanStep,
  FarmerProfile,
  Language,
  RecommendationResult,
} from "../../shared/types.ts";

export interface RecommendationResponse extends RecommendationResult {
  saved: boolean;
  recommendationId: string | null;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

/**
 * fetch with a legible failure mode.
 *
 * When a request is refused in transit — connection down, edge gateway down,
 * blocked preflight — the browser hands back an opaque TypeError ("Failed to
 * fetch") that reads identically to a CORS refusal in the console. Translating
 * it here lets the UI explain the situation instead of echoing browser noise.
 */
async function send(path: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(path, init);
  } catch {
    throw new Error(
      "Could not reach the server. Check your connection, then try again.",
    );
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await send(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; detail?: string };
  if (!res.ok) {
    // 503 arrives from a gateway as plain text, so there is nothing to parse.
    const fallback =
      res.status === 503
        ? "The service is briefly unavailable. Please retry in a minute."
        : `Request failed (${res.status})`;
    throw new Error(data.detail || data.error || fallback);
  }
  return data;
}

export const api = {
  health(): Promise<{ ok: boolean; db: boolean; dbConfigured: boolean; groqConfigured: boolean }> {
    return send("/api/health").then((r) => r.json());
  },

  recommend(
    profile: FarmerProfile,
    opts: { save?: boolean; label?: string; priceOverrides?: Record<string, number> } = {},
  ): Promise<RecommendationResponse> {
    return post<RecommendationResponse>("/api/recommend", {
      profile,
      deviceKey: opts.save ? deviceKeyOrNull() : null,
      save: Boolean(opts.save),
      label: opts.label,
      priceOverrides: opts.priceOverrides,
    });
  },

  advice(
    profile: FarmerProfile,
    question: string,
    language: Language,
    history: ChatTurn[],
  ): Promise<{ answer: string; language: Language }> {
    return post("/api/advice", { profile, question, language, history, deviceKey: deviceKeyOrNull() });
  },

  plan(
    profile: FarmerProfile,
    crop: string,
    language: Language,
  ): Promise<{
    crop: string;
    displayName: string;
    localName: string;
    steps: CropPlanStep[];
    /** Empty when the language layer could not phrase the plan. */
    narration: string;
    narrationAvailable?: boolean;
    narrationNote?: string;
  }> {
    return post("/api/plan", { profile, crop, language });
  },

  async transcribe(blob: Blob, language: Language): Promise<{ text: string; language: string }> {
    const form = new FormData();
    form.append("audio", blob, "clip.webm");
    form.append("language", language);
    const res = await send("/api/transcribe", { method: "POST", body: form });
    const data = (await res.json().catch(() => ({}))) as {
      text?: string;
      language?: string;
      error?: string;
      detail?: string;
    };
    if (!res.ok) throw new Error(data.detail || data.error || "Transcription failed");
    return { text: data.text ?? "", language: data.language ?? language };
  },

  /** Returns an mp3 blob, or null when the server has no voice for the language. */
  async speak(text: string, language: Language): Promise<Blob | null> {
    const res = await send("/api/speak", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, language }),
    });
    if (!res.ok) return null;
    if ((res.headers.get("content-type") ?? "").includes("application/json")) return null;
    return res.blob();
  },

  recordOutcome(payload: {
    recommendationId: string | null;
    crop: string;
    areaAcres: number | null;
    realisedYieldPerAcre: number | null;
    realisedPricePerQuintal: number | null;
    notes: string;
  }): Promise<{ ok: boolean }> {
    return post("/api/outcomes", { ...payload, deviceKey: deviceKeyOrNull() });
  },

  outcomes(): Promise<{
    outcomes: { id: string; crop: string; notes: string; createdAt: string }[];
    bias: Record<string, { observations: number; avgYield: number }>;
  }> {
    const key = deviceKeyOrNull() ?? "";
    return send(`/api/outcomes?deviceKey=${encodeURIComponent(key)}`).then((r) => r.json());
  },
};

function deviceKeyOrNull(): string | null {
  let key = "";
  try {
    key = localStorage.getItem("beej.v1.device") ?? "";
    if (key.startsWith('"') && key.endsWith('"')) key = JSON.parse(key) as string;
  } catch {
    return null;
  }
  return key.length >= 8 ? key : null;
}
