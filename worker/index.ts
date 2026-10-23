import { buildSeasonPlan, scoreCrops } from "../shared/engine.ts";
import type { FarmerProfile, Language, RecommendationResult } from "../shared/types.ts";
import { CROP_INFO } from "../shared/crops.ts";
import { GroqUnavailable, chat, speak, transcribe, type ChatMessage } from "./groq.ts";
import {
  dbConfigured,
  dbHealth,
  listFarms,
  listOutcomes,
  recordOutcome,
  saveFarm,
  saveRecommendation,
  yieldBiasByCrop,
} from "./db.ts";
import type { Env } from "./env.ts";

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...JSON_HEADERS, "cache-control": "no-store", ...extra },
  });
}

/**
 * Origin policy.
 *
 * A JSON POST triggers a CORS preflight, so OPTIONS must be answered or the
 * browser reports a CORS failure before the real request is ever sent. We
 * reflect the origin only for hosts we own: this deployment, loopback for
 * local dev, and any *.freebuff.page host (preview and production are different
 * worker hostnames on the same platform).
 */
function allowedOrigin(request: Request): string | null {
  const origin = request.headers.get("origin");
  if (!origin) return null;
  try {
    const host = new URL(origin).hostname;
    if (host === new URL(request.url).hostname) return origin;
    if (host === "localhost" || host === "127.0.0.1") return origin;
    if (host.endsWith(".freebuff.page")) return origin;
  } catch {
    return null;
  }
  return null;
}

/** Mutations must come from an origin we recognise. */
function isTrustedMutation(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // non-browser client; not a CSRF vector
  return allowedOrigin(request) !== null;
}

function withCors(response: Response, origin: string | null): Response {
  if (!origin) return response;
  const headers = new Headers(response.headers);
  headers.set("access-control-allow-origin", origin);
  headers.set("access-control-allow-methods", "GET, POST, OPTIONS");
  headers.set("access-control-allow-headers", "content-type");
  headers.set("access-control-max-age", "86400");
  headers.append("vary", "Origin");
  return new Response(response.body, { status: response.status, headers });
}

const LANGUAGES: Language[] = ["en", "hi", "ta"];
const LANGUAGE_NAME: Record<Language, string> = {
  en: "English",
  hi: "Hindi (Devanagari script)",
  ta: "Tamil (Tamil script)",
};

function asLanguage(value: unknown): Language {
  return LANGUAGES.includes(value as Language) ? (value as Language) : "en";
}

function num(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function parseProfile(input: unknown): FarmerProfile {
  const raw = (input ?? {}) as Record<string, unknown>;
  const soil = (raw.soil ?? {}) as Record<string, unknown>;
  const climate = (raw.climate ?? {}) as Record<string, unknown>;
  const season = raw.season;
  const water = raw.water;
  const risk = raw.riskAppetite;
  const preferred = typeof raw.preferredCrop === "string" && CROP_INFO[raw.preferredCrop]
    ? raw.preferredCrop
    : undefined;
  return {
    state: typeof raw.state === "string" && raw.state ? raw.state : "Jharkhand",
    district: typeof raw.district === "string" ? raw.district : "",
    landAcres: Math.max(0.1, num(raw.landAcres, 2)),
    season: (["kharif", "rabi", "zaid"] as const).includes(season as never)
      ? (season as FarmerProfile["season"])
      : "kharif",
    water: (["rainfed", "limited", "assured"] as const).includes(water as never)
      ? (water as FarmerProfile["water"])
      : "limited",
    budgetPerAcre: Math.max(0, num(raw.budgetPerAcre, 20000)),
    riskAppetite: (["low", "medium", "high"] as const).includes(risk as never)
      ? (risk as FarmerProfile["riskAppetite"])
      : "medium",
    soil: {
      N: num(soil.N, 90),
      P: num(soil.P, 42),
      K: num(soil.K, 43),
      ph: num(soil.ph, 6.5),
    },
    climate: {
      temperature: num(climate.temperature, 24),
      humidity: num(climate.humidity, 75),
      rainfall: num(climate.rainfall, 180),
    },
    preferredCrop: preferred,
    language: asLanguage(raw.language),
    soilSource: raw.soilSource === "lab" ? "lab" : "estimated",
    climateSource:
      raw.climateSource === "manual" ? "manual" : raw.climateSource === "estimated" ? "estimated" : "auto",
  };
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return (body ?? {}) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function deviceKeyOf(body: Record<string, unknown>): string {
  const key = body.deviceKey;
  return typeof key === "string" && key.length >= 8 && key.length <= 128 ? key : "";
}

// --------------------------------------------------------------- grounding

/** A compact, factual brief so the model phrases numbers it was given. */
function engineBrief(result: RecommendationResult): string {
  const lines: string[] = [];
  const p = result.profile;
  lines.push(
    `Field: ${p.landAcres} acres in ${p.district ? `${p.district}, ` : ""}${p.state}; season ${p.season}; water ${p.water}; budget Rs ${p.budgetPerAcre}/acre; risk appetite ${p.riskAppetite}.`,
  );
  lines.push(
    `Soil test: N ${p.soil.N}, P ${p.soil.P}, K ${p.soil.K}, pH ${p.soil.ph}. Climate: ${p.climate.temperature}C, ${p.climate.humidity}% humidity, ${p.climate.rainfall} mm seasonal rainfall.`,
  );
  lines.push(`Engine: ${result.engine.algorithm}, trained on ${result.engine.trainedOn} rows.`);
  for (const rec of result.top) {
    lines.push(
      `RANK ${rec.rank} ${rec.displayName} (${rec.crop}): match ${rec.match}/100, confidence ${rec.confidence}%, model score before penalties ${rec.rawMatch}. Modelled net margin Rs ${rec.economics.netMargin} on the holding; cost Rs ${rec.economics.costPerAcre}/acre; yield ${rec.economics.yieldPerAcre} q/acre of a ${rec.economics.potentialYieldPerAcre} q potential; price Rs ${rec.economics.pricePerQuintal}/quintal${rec.economics.priceIsOverride ? " (farmer-supplied)" : " (planning baseline)"}.`,
    );
    for (const b of rec.blockers) {
      lines.push(`  weak point: ${b.label} = ${b.value}${b.unit} vs ideal ${Math.round(b.idealMean)}${b.unit} (z ${b.z}).`);
    }
    for (const c of rec.constraints) {
      lines.push(`  constraint (${c.kind}, x${c.penalty}): ${c.reason}`);
    }
  }
  if (result.whyNot) {
    lines.push(
      `Farmer asked about ${result.whyNot.displayName}: scores ${result.whyNot.match} vs winner ${result.whyNot.gapToWinner} points higher. Binding limit: ${result.whyNot.bindingConstraint?.label ?? "none"}. ${result.whyNot.fix}`,
    );
  }
  lines.push(`Data quality: ${result.diagnostics.note}`);
  return lines.join("\n");
}

function contextForPlan(crop: string, profile: FarmerProfile): string {
  const steps = buildSeasonPlan(crop, profile);
  return steps.map((s) => `Day ${s.dayOffset >= 0 ? "+" : ""}${s.dayOffset} — ${s.phase}: ${s.detail}`).join("\n");
}

const ADVISOR_RULES = `
You are Beej's field advisor for Indian smallholder farmers.

HARD RULES
1. The crop ranking, scores, budgets and margins were computed by a deterministic model and are given to you in the CONTEXT. Never invent, round away or contradict those numbers.
2. Never invent mandi prices, pesticide dosages, subsidy amounts or scheme names that are not in CONTEXT. If something is missing, say plainly that the data is missing and what the farmer should check locally.
3. If the farmer asks about a crop that is not in CONTEXT, say the model did not score it and explain what you can and cannot say.
4. Distinguish clearly between what can be changed (soil nutrients, pH, irrigation, sowing date) and what cannot (temperature, rainfall pattern). Never suggest fighting the climate; suggest switching crop or irrigation.
5. Stay under 170 words. Short sentences. No jargon. No markdown headings or bullet symbols — write plain prose a farmer can read aloud.
6. Always answer in the requested language. If the language is Hindi or Tamil, write in that script and keep crop names natural.
7. Never claim you are an agronomist, officer or official source.
`.trim();

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (!path.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }

    const origin = allowedOrigin(request);

    if (request.method === "OPTIONS") {
      return withCors(new Response(null, { status: 204 }), origin);
    }

    if (request.method === "POST" && !isTrustedMutation(request)) {
      return json({ error: "Cross-origin request rejected" }, 403);
    }

    try {
      return withCors(await route(request, env, path), origin);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      const unavailable = error instanceof GroqUnavailable;
      return withCors(
        json(
          { error: unavailable ? "Language model unavailable" : "Request failed", detail },
          unavailable ? 503 : 500,
        ),
        origin,
      );
    }
  },
};

async function route(request: Request, env: Env, path: string): Promise<Response> {
  switch (path) {
    case "/api/health": {
      const db = dbConfigured(env) ? await dbHealth(env) : false;
      return json({
        ok: true,
        db,
        dbConfigured: dbConfigured(env),
        groqConfigured: Boolean(env.GROQ_API_KEY),
      });
    }

    case "/api/recommend": {
      if (request.method !== "POST") return json({ error: "Use POST" }, 405);
      const body = await readJson(request);
      const profile = parseProfile(body.profile);
      const overrides = readPriceOverrides(body.priceOverrides);
      const result = scoreCrops(profile, { priceOverrides: overrides });

      const deviceKey = deviceKeyOf(body);
      let saved = false;
      let recommendationId: string | null = null;
      if (deviceKey && env.DATABASE_URL && body.save === true) {
        const farmId = crypto.randomUUID();
        recommendationId = crypto.randomUUID();
        await saveFarm(env, deviceKey, {
          id: farmId,
          label: typeof body.label === "string" && body.label ? body.label : `${profile.district || profile.state} plot`,
          state: profile.state,
          district: profile.district,
          landAcres: profile.landAcres,
          season: profile.season,
          water: profile.water,
          budgetPerAcre: profile.budgetPerAcre,
          risk: profile.riskAppetite,
          soil: profile.soil,
          climate: profile.climate,
          language: profile.language,
        });
        await saveRecommendation(env, deviceKey, {
          id: recommendationId,
          farmId,
          crop: result.top[0]?.crop ?? "",
          match: result.top[0]?.match ?? 0,
          confidence: result.top[0]?.confidence ?? 0,
          engineVersion: result.engine.version,
          result,
        });
        saved = true;
      }
      return json({ ...result, saved, recommendationId });
    }

    case "/api/advice": {
      if (request.method !== "POST") return json({ error: "Use POST" }, 405);
      const body = await readJson(request);
      const profile = parseProfile(body.profile);
      const language = asLanguage(body.language);
      const question = typeof body.question === "string" ? body.question.slice(0, 1200) : "";
      if (!question.trim()) return json({ error: "Ask a question first" }, 400);
      const result = scoreCrops(profile);
      const priorTurns = Array.isArray(body.history)
        ? (body.history as { role: string; content: string }[])
            .slice(-6)
            .filter((m) => m && typeof m.content === "string")
            .map<ChatMessage>((m) => ({
              role: m.role === "assistant" ? "assistant" : "user",
              content: String(m.content).slice(0, 900),
            }))
        : [];

      const deviceKey = deviceKeyOf(body);
      let feedback = "";
      if (deviceKey && env.DATABASE_URL) {
        const bias = await yieldBiasByCrop(env, deviceKey);
        const entries = Object.entries(bias);
        if (entries.length) {
          feedback =
            "\n\nFARMER'S OWN PAST RESULTS (from recorded outcomes — weigh this above the model's estimate):\n" +
            entries.map(([crop, v]) => `- ${crop}: ${v.observations} recorded harvest(s), average ${v.avgYield} q/acre.`).join("\n");
        }
      }

      const messages: ChatMessage[] = [
        { role: "system", content: ADVISOR_RULES },
        { role: "system", content: `CONTEXT\n${engineBrief(result)}${feedback}` },
        ...priorTurns,
        { role: "user", content: `${question}\n\nAnswer in ${LANGUAGE_NAME[language]}.` },
      ];
      const answer = await chat(env, messages, { maxTokens: 700, temperature: 0.35 });
      return json({ answer, language });
    }

    case "/api/plan": {
      if (request.method !== "POST") return json({ error: "Use POST" }, 405);
      const body = await readJson(request);
      const profile = parseProfile(body.profile);
      const language = asLanguage(body.language);
      const crop = typeof body.crop === "string" && CROP_INFO[body.crop] ? body.crop : profile.preferredCrop;
      const chosen = crop ?? scoreCrops(profile).top[0]?.crop;
      if (!chosen) return json({ error: "No crop to plan for" }, 400);
      const steps = buildSeasonPlan(chosen, profile);
      const info = CROP_INFO[chosen]!;
      // The plan is already computed and deterministic. The narration is a
      // convenience on top of it, so losing the language layer must not cost the
      // farmer the plan — degrade and say so instead of failing the whole request.
      let narration = "";
      let narrationNote: string | undefined;
      try {
        narration = await chat(
          env,
          [
            { role: "system", content: ADVISOR_RULES },
            {
              role: "system",
              content:
                `CONTEXT\nCrop: ${info.displayName}. Duration about ${info.durationDays} days. Cost about Rs ${info.costPerAcre}/acre baseline.\n` +
                `PLAN STEPS (these are the facts; narrate them, do not add steps)\n${contextForPlan(chosen, profile)}`,
            },
            {
              role: "user",
              content: `Write the season plan for ${info.displayName} as one flowing paragraph of practical instructions, in ${LANGUAGE_NAME[language]}. Mention the money in rupees.`,
            },
          ],
          { maxTokens: 650, temperature: 0.3 },
        );
      } catch (error) {
        narrationNote = error instanceof Error ? error.message : String(error);
      }
      return json({
        crop: chosen,
        displayName: info.displayName,
        localName: info.localNames[language],
        steps,
        narration,
        narrationAvailable: narration.length > 0,
        ...(narrationNote ? { narrationNote: narrationNote.slice(0, 300) } : {}),
      });
    }

    case "/api/transcribe": {
      if (request.method !== "POST") return json({ error: "Use POST" }, 405);
      const form = await request.formData();
      const file = form.get("audio");
      if (!(file instanceof File)) return json({ error: "Field 'audio' must be an audio file" }, 400);
      if (file.size > 20 * 1024 * 1024) return json({ error: "Audio over 20 MB" }, 413);
      const language = form.get("language");
      const hint = typeof language === "string" && language !== "auto" ? language : undefined;
      const out = await transcribe(env, await file.arrayBuffer(), file.name || "clip.webm", hint);
      return json(out);
    }

    case "/api/speak": {
      if (request.method !== "POST") return json({ error: "Use POST" }, 405);
      const body = await readJson(request);
      const text = typeof body.text === "string" ? body.text : "";
      const language = asLanguage(body.language);
      if (!text.trim()) return json({ error: "Nothing to speak" }, 400);
      if (language !== "en") {
        // Groq's TTS voices are English-only; the client uses browser voices instead.
        return json({ fallback: "client-tts", reason: "Server voice covers English only" }, 200);
      }
      try {
        const audio = await speak(env, text);
        return new Response(audio, {
          headers: { "content-type": "audio/mpeg", "cache-control": "no-store" },
        });
      } catch (error) {
        // A missing server voice is an expected capability gap, not a server
        // error: Groq's TTS models need their terms accepted on the account.
        // The client already falls back to a device voice, so report that.
        return json({
          fallback: "client-tts",
          reason: error instanceof Error ? error.message.slice(0, 200) : "Server voice unavailable",
        });
      }
    }

    case "/api/farms": {
      const deviceKey = deviceKeyOf(request.method === "GET" ? { deviceKey: new URL(request.url).searchParams.get("deviceKey") ?? "" } : await readJson(request));
      if (!deviceKey) return json({ error: "deviceKey required" }, 400);
      if (!env.DATABASE_URL) return json({ error: "Database not configured" }, 503);
      if (request.method === "GET") return json({ farms: await listFarms(env, deviceKey) });
      return json({ error: "Use GET" }, 405);
    }

    case "/api/outcomes": {
      if (request.method === "GET") {
        const deviceKey = new URL(request.url).searchParams.get("deviceKey") ?? "";
        if (!deviceKey) return json({ error: "deviceKey required" }, 400);
        if (!env.DATABASE_URL) return json({ error: "Database not configured" }, 503);
        return json({
          outcomes: await listOutcomes(env, deviceKey),
          bias: await yieldBiasByCrop(env, deviceKey),
        });
      }
      if (request.method !== "POST") return json({ error: "Use GET or POST" }, 405);
      const body = await readJson(request);
      const deviceKey = deviceKeyOf(body);
      if (!deviceKey) return json({ error: "deviceKey required" }, 400);
      if (!env.DATABASE_URL) return json({ error: "Database not configured" }, 503);
      const crop = typeof body.crop === "string" && CROP_INFO[body.crop] ? body.crop : null;
      if (!crop) return json({ error: "Unknown crop" }, 400);
      await recordOutcome(env, deviceKey, {
        id: crypto.randomUUID(),
        recommendationId: typeof body.recommendationId === "string" ? body.recommendationId : null,
        crop,
        areaAcres: typeof body.areaAcres === "number" ? body.areaAcres : null,
        realisedYieldPerAcre: typeof body.realisedYieldPerAcre === "number" ? body.realisedYieldPerAcre : null,
        realisedPricePerQuintal:
          typeof body.realisedPricePerQuintal === "number" ? body.realisedPricePerQuintal : null,
        notes: typeof body.notes === "string" ? body.notes.slice(0, 500) : "",
      });
      return json({ ok: true });
    }

    default:
      return json({ error: `No such route: ${path}` }, 404);
  }
}

function readPriceOverrides(input: unknown): Record<string, number> {
  if (!input || typeof input !== "object") return {};
  const out: Record<string, number> = {};
  for (const [crop, value] of Object.entries(input as Record<string, unknown>)) {
    if (CROP_INFO[crop] && typeof value === "number" && Number.isFinite(value) && value > 0) {
      out[crop] = value;
    }
  }
  return out;
}
