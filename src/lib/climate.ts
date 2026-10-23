import type { Climate, Season } from "../../shared/types.ts";

/**
 * Indicative district climate averages used to pre-fill the form.
 *
 * These are planning values, not a live weather feed — the UI labels them as
 * estimates and the farmer can overwrite every number. A production build would
 * replace this table with an IMD/OpenWeather lookup keyed by coordinates.
 */
interface DistrictClimate {
  kharif: Climate;
  rabi: Climate;
  zaid: Climate;
}

const j = (t: number, h: number, r: number): Climate => ({ temperature: t, humidity: h, rainfall: r });

const JHARKHAND: Record<string, DistrictClimate> = {
  Ranchi: { kharif: j(24, 82, 1100), rabi: j(18, 58, 90), zaid: j(31, 46, 120) },
  Dhanbad: { kharif: j(27, 80, 1050), rabi: j(19, 56, 80), zaid: j(32, 44, 110) },
  Bokaro: { kharif: j(26, 81, 1080), rabi: j(19, 57, 85), zaid: j(31, 45, 115) },
  "East Singhbhum": { kharif: j(27, 83, 1250), rabi: j(20, 60, 100), zaid: j(32, 50, 140) },
  "West Singhbhum": { kharif: j(26, 84, 1300), rabi: j(20, 61, 110), zaid: j(31, 52, 150) },
  Palamu: { kharif: j(28, 76, 950), rabi: j(18, 55, 70), zaid: j(33, 42, 100) },
  Latehar: { kharif: j(27, 78, 1000), rabi: j(18, 55, 75), zaid: j(32, 44, 105) },
  Garhwa: { kharif: j(29, 74, 900), rabi: j(18, 53, 65), zaid: j(34, 40, 95) },
  Chatra: { kharif: j(27, 78, 980), rabi: j(18, 55, 75), zaid: j(32, 44, 105) },
  Hazaribagh: { kharif: j(25, 80, 1120), rabi: j(17, 57, 90), zaid: j(31, 45, 120) },
  Koderma: { kharif: j(27, 77, 1020), rabi: j(18, 55, 80), zaid: j(32, 43, 110) },
  Giridih: { kharif: j(26, 79, 1060), rabi: j(18, 56, 85), zaid: j(31, 45, 112) },
  Ramgarh: { kharif: j(26, 80, 1090), rabi: j(18, 57, 88), zaid: j(31, 45, 118) },
  Khunti: { kharif: j(25, 83, 1160), rabi: j(18, 59, 95), zaid: j(31, 47, 125) },
  Gumla: { kharif: j(25, 84, 1200), rabi: j(18, 60, 100), zaid: j(31, 48, 130) },
  Simdega: { kharif: j(25, 84, 1240), rabi: j(18, 60, 105), zaid: j(31, 49, 135) },
  Lohardaga: { kharif: j(26, 81, 1100), rabi: j(18, 57, 88), zaid: j(31, 46, 118) },
  Dumka: { kharif: j(27, 82, 1180), rabi: j(19, 60, 95), zaid: j(32, 50, 130) },
  Deoghar: { kharif: j(27, 81, 1150), rabi: j(19, 59, 92), zaid: j(32, 49, 125) },
  Godda: { kharif: j(28, 82, 1200), rabi: j(19, 60, 98), zaid: j(32, 51, 135) },
  Pakur: { kharif: j(28, 83, 1250), rabi: j(20, 61, 105), zaid: j(32, 52, 140) },
  Sahibganj: { kharif: j(28, 84, 1300), rabi: j(20, 62, 108), zaid: j(33, 54, 145) },
  Jamtara: { kharif: j(27, 81, 1140), rabi: j(19, 59, 92), zaid: j(32, 49, 124) },
  Saraikela: { kharif: j(27, 83, 1240), rabi: j(20, 60, 102), zaid: j(32, 51, 138) },
};

const STATE_FALLBACK: Record<string, DistrictClimate> = {
  Jharkhand: { kharif: j(26, 81, 1130), rabi: j(19, 58, 88), zaid: j(31, 47, 120) },
  Bihar: { kharif: j(28, 80, 1050), rabi: j(18, 62, 80), zaid: j(32, 48, 110) },
  "West Bengal": { kharif: j(29, 84, 1450), rabi: j(21, 65, 120), zaid: j(33, 58, 160) },
  Odisha: { kharif: j(28, 84, 1350), rabi: j(22, 65, 110), zaid: j(33, 58, 150) },
  "Uttar Pradesh": { kharif: j(29, 76, 950), rabi: j(18, 62, 75), zaid: j(34, 45, 100) },
  "Madhya Pradesh": { kharif: j(27, 76, 1050), rabi: j(19, 55, 70), zaid: j(33, 40, 95) },
  Maharashtra: { kharif: j(27, 79, 900), rabi: j(22, 55, 60), zaid: j(33, 42, 80) },
  "Tamil Nadu": { kharif: j(29, 76, 750), rabi: j(25, 78, 550), zaid: j(32, 65, 220) },
  Karnataka: { kharif: j(26, 80, 900), rabi: j(23, 60, 130), zaid: j(31, 50, 140) },
  Punjab: { kharif: j(30, 68, 650), rabi: j(16, 70, 180), zaid: j(34, 42, 110) },
  Gujarat: { kharif: j(29, 76, 800), rabi: j(23, 58, 55), zaid: j(33, 45, 60) },
  Rajasthan: { kharif: j(31, 66, 620), rabi: j(20, 55, 45), zaid: j(35, 35, 55) },
  Assam: { kharif: j(28, 85, 1600), rabi: j(20, 72, 140), zaid: j(30, 70, 260) },
  Kerala: { kharif: j(27, 87, 1800), rabi: j(26, 82, 700), zaid: j(29, 78, 500) },
  Telangana: { kharif: j(29, 76, 850), rabi: j(23, 58, 70), zaid: j(34, 42, 90) },
  "Andhra Pradesh": { kharif: j(29, 78, 850), rabi: j(24, 63, 90), zaid: j(33, 50, 110) },
};

export const SUPPORTED_STATES = Object.keys(STATE_FALLBACK).sort();

export const JHARKHAND_DISTRICTS = Object.keys(JHARKHAND).sort();

export function districtsFor(state: string): string[] {
  if (state.trim().toLowerCase().startsWith("jharkhand")) return JHARKHAND_DISTRICTS;
  return [];
}

export function estimateClimate(state: string, district: string, season: Season): Climate {
  if (state.trim().toLowerCase().startsWith("jharkhand") && JHARKHAND[district]) {
    return JHARKHAND[district]![season];
  }
  const fallback = STATE_FALLBACK[state] ?? STATE_FALLBACK.Jharkhand!;
  return fallback[season];
}

export function estimateSoil(state: string): { N: number; P: number; K: number; ph: number } {
  // Typical red-and-laterite upland soils of the Chota Nagpur plateau: acidic,
  // low in nitrogen, moderate phosphorus and potassium.
  if (state.trim().toLowerCase().startsWith("jharkhand")) {
    return { N: 78, P: 38, K: 42, ph: 5.9 };
  }
  return { N: 90, P: 45, K: 45, ph: 6.5 };
}
