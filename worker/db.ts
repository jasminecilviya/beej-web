/**
 * Neon Postgres persistence.
 *
 * Uses the Neon serverless HTTP driver, which works inside a Cloudflare Worker
 * without a TCP socket. Every statement is parameterised.
 *
 * Records are anonymous and scoped by a device key the client generates, so we
 * never claim to have accounts we do not have.
 */
import { neon } from "@neondatabase/serverless";
import type { Env } from "./env.ts";

type Sql = ReturnType<typeof neon>;

let cached: Sql | null = null;
let schemaReady = false;

/**
 * Connection strings arrive in several shapes: raw, or wrapped in double/single
 * quotes when copied out of a .env file. Wrangler's local .dev.vars parser
 * strips quotes but the deployed secret does not, so normalise here — without
 * this the driver receives `"postgresql://..."` and rejects it as an invalid URL.
 */
function normalizeConnectionString(value: string): string {
  let v = value.trim();
  const quoted =
    (v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"));
  if (quoted && v.length >= 2) v = v.slice(1, -1).trim();
  return v;
}

function connection(env: Env): Sql | null {
  if (!env.DATABASE_URL) return null;
  if (!cached) cached = neon(normalizeConnectionString(env.DATABASE_URL));
  return cached;
}

export function dbConfigured(env: Env): boolean {
  return Boolean(env.DATABASE_URL);
}

const SCHEMA = `
create table if not exists farms (
  id text primary key,
  device_key text not null,
  label text not null,
  state text not null,
  district text not null default '',
  land_acres numeric not null,
  season text not null,
  water text not null,
  budget_per_acre numeric not null,
  risk text not null,
  soil jsonb not null,
  climate jsonb not null,
  language text not null,
  created_at timestamptz not null default now()
);
create index if not exists farms_device_idx on farms (device_key, created_at desc);

create table if not exists recommendations (
  id text primary key,
  farm_id text references farms(id) on delete cascade,
  device_key text not null,
  crop text not null,
  match numeric not null,
  confidence numeric not null,
  engine_version text not null,
  result jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists recs_device_idx on recommendations (device_key, created_at desc);

create table if not exists outcomes (
  id text primary key,
  recommendation_id text references recommendations(id) on delete cascade,
  device_key text not null,
  crop text not null,
  area_acres numeric,
  realised_yield_per_acre numeric,
  realised_price_per_quintal numeric,
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists outcomes_device_idx on outcomes (device_key, created_at desc);
`;

export async function ensureSchema(env: Env): Promise<Sql> {
  const sql = connection(env);
  if (!sql) throw new Error("DATABASE_URL is not configured");
  if (!schemaReady) {
    for (const statement of SCHEMA.split(";")) {
      const trimmed = statement.trim();
      if (!trimmed) continue;
      await sql.query(trimmed);
    }
    schemaReady = true;
  }
  return sql;
}

export interface SavedFarm {
  id: string;
  label: string;
  state: string;
  district: string;
  landAcres: number;
  season: string;
  water: string;
  budgetPerAcre: number;
  risk: string;
  soil: unknown;
  climate: unknown;
  language: string;
  createdAt: string;
}

export async function saveFarm(
  env: Env,
  deviceKey: string,
  farm: Omit<SavedFarm, "createdAt">,
): Promise<void> {
  const sql = await ensureSchema(env);
  await sql.query(
    `insert into farms (id, device_key, label, state, district, land_acres, season, water,
       budget_per_acre, risk, soil, climate, language)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     on conflict (id) do update set
       label = excluded.label, state = excluded.state, district = excluded.district,
       land_acres = excluded.land_acres, season = excluded.season, water = excluded.water,
       budget_per_acre = excluded.budget_per_acre, risk = excluded.risk,
       soil = excluded.soil, climate = excluded.climate, language = excluded.language`,
    [
      farm.id,
      deviceKey,
      farm.label,
      farm.state,
      farm.district,
      farm.landAcres,
      farm.season,
      farm.water,
      farm.budgetPerAcre,
      farm.risk,
      JSON.stringify(farm.soil),
      JSON.stringify(farm.climate),
      farm.language,
    ],
  );
}

export async function saveRecommendation(
  env: Env,
  deviceKey: string,
  rec: {
    id: string;
    farmId: string | null;
    crop: string;
    match: number;
    confidence: number;
    engineVersion: string;
    result: unknown;
  },
): Promise<void> {
  const sql = await ensureSchema(env);
  await sql.query(
    `insert into recommendations (id, farm_id, device_key, crop, match, confidence, engine_version, result)
     values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      rec.id,
      rec.farmId,
      deviceKey,
      rec.crop,
      rec.match,
      rec.confidence,
      rec.engineVersion,
      JSON.stringify(rec.result),
    ],
  );
}

export async function listFarms(env: Env, deviceKey: string): Promise<SavedFarm[]> {
  const sql = await ensureSchema(env);
  const rows = await sql.query(
    `select id, label, state, district, land_acres, season, water, budget_per_acre,
            risk, soil, climate, language, created_at
       from farms where device_key = $1 order by created_at desc limit 25`,
    [deviceKey],
  );
  return (rows as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    label: String(r.label),
    state: String(r.state),
    district: String(r.district ?? ""),
    landAcres: Number(r.land_acres),
    season: String(r.season),
    water: String(r.water),
    budgetPerAcre: Number(r.budget_per_acre),
    risk: String(r.risk),
    soil: r.soil,
    climate: r.climate,
    language: String(r.language),
    createdAt: String(r.created_at),
  }));
}

export async function recordOutcome(
  env: Env,
  deviceKey: string,
  outcome: {
    id: string;
    recommendationId: string | null;
    crop: string;
    areaAcres: number | null;
    realisedYieldPerAcre: number | null;
    realisedPricePerQuintal: number | null;
    notes: string;
  },
): Promise<void> {
  const sql = await ensureSchema(env);
  await sql.query(
    `insert into outcomes (id, recommendation_id, device_key, crop, area_acres,
       realised_yield_per_acre, realised_price_per_quintal, notes)
     values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      outcome.id,
      outcome.recommendationId,
      deviceKey,
      outcome.crop,
      outcome.areaAcres,
      outcome.realisedYieldPerAcre,
      outcome.realisedPricePerQuintal,
      outcome.notes,
    ],
  );
}

export interface OutcomeRow {
  id: string;
  crop: string;
  realisedYieldPerAcre: number | null;
  realisedPricePerQuintal: number | null;
  notes: string;
  createdAt: string;
}

export async function listOutcomes(env: Env, deviceKey: string): Promise<OutcomeRow[]> {
  const sql = await ensureSchema(env);
  const rows = await sql.query(
    `select id, crop, realised_yield_per_acre, realised_price_per_quintal, notes, created_at
       from outcomes where device_key = $1 order by created_at desc limit 50`,
    [deviceKey],
  );
  return (rows as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    crop: String(r.crop),
    realisedYieldPerAcre:
      r.realised_yield_per_acre === null ? null : Number(r.realised_yield_per_acre),
    realisedPricePerQuintal:
      r.realised_price_per_quintal === null ? null : Number(r.realised_price_per_quintal),
    notes: String(r.notes ?? ""),
    createdAt: String(r.created_at),
  }));
}

/**
 * The feedback loop: realised yield per crop, so the advisor can say
 * "your field has beaten the model's estimate on these crops twice".
 */
export async function yieldBiasByCrop(
  env: Env,
  deviceKey: string,
): Promise<Record<string, { observations: number; avgYield: number }>> {
  const rows = await listOutcomes(env, deviceKey);
  const acc: Record<string, { n: number; sum: number }> = {};
  for (const row of rows) {
    if (row.realisedYieldPerAcre === null) continue;
    const cur = acc[row.crop] ?? { n: 0, sum: 0 };
    cur.n += 1;
    cur.sum += row.realisedYieldPerAcre;
    acc[row.crop] = cur;
  }
  return Object.fromEntries(
    Object.entries(acc).map(([crop, v]) => [
      crop,
      { observations: v.n, avgYield: Math.round((v.sum / v.n) * 10) / 10 },
    ]),
  );
}

export async function dbHealth(env: Env): Promise<boolean> {
  try {
    const sql = connection(env);
    if (!sql) return false;
    await sql.query("select 1");
    return true;
  } catch {
    return false;
  }
}
