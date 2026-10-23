import type { CropRecommendation, FarmerProfile } from "../../shared/types.ts";

const NS = "beej.v1";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`${NS}.${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(`${NS}.${key}`, JSON.stringify(value));
  } catch {
    /* storage disabled — the app still works without persistence */
  }
}

/** Stable anonymous id so saved records are recoverable on this device. */
export function deviceKey(): string {
  let key = read<string>("device", "");
  if (!key || key.length < 8) {
    key = crypto.randomUUID();
    write("device", key);
  }
  return key;
}

export const prefs = {
  get<T>(key: string, fallback: T): T {
    return read<T>(key, fallback);
  },
  set(key: string, value: unknown): void {
    write(key, value);
  },
};

export interface PriceOverrides {
  [crop: string]: number;
}

export function lastCrop(rec: CropRecommendation): string {
  return rec.crop;
}

export function profileSummary(profile: FarmerProfile): string {
  return [
    profile.district || profile.state,
    `${profile.landAcres} ac`,
    profile.season,
    profile.water,
  ].join(" · ");
}
