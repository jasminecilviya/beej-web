/**
 * Beej suitability engine.
 *
 * Design rule: the numbers are computed here, deterministically. An LLM never
 * invents agronomy — it only phrases what this engine already proved.
 *
 * Scoring is a Gaussian Naive Bayes factorisation. Because the log-likelihood
 * factorises into independent per-feature terms, the engine can attribute a
 * score to "your rainfall is 2.1σ below what paddy wants" without a second
 * model or a guessed explanation.
 */
import { CROP_CLASSES, FEATURES, MODEL_META, type FeatureKey } from "./model.ts";
import { SOIL_AMENDMENT_HINT, cropInfo } from "./crops.ts";
import type {
  Climate,
  Constraint,
  ConstraintKind,
  CropPlanStep,
  CropRecommendation,
  Economics,
  EngineDiagnostics,
  Factor,
  FarmerProfile,
  RecommendationResult,
  Season,
  WhyNot,
} from "./types.ts";

const ENGINE_VERSION = "1.2.0";

const FEATURE_WEIGHT: Record<FeatureKey, number> = {
  N: 0.1,
  P: 0.08,
  K: 0.08,
  temperature: 0.18,
  humidity: 0.14,
  ph: 0.12,
  rainfall: 0.2,
};

const FEATURE_META: Record<
  FeatureKey,
  { label: string; unit: string; kind: ConstraintKind; decimals: number }
> = {
  N: { label: "Soil nitrogen (N)", unit: "kg/ha", kind: "soil", decimals: 0 },
  P: { label: "Soil phosphorus (P)", unit: "kg/ha", kind: "soil", decimals: 0 },
  K: { label: "Soil potassium (K)", unit: "kg/ha", kind: "soil", decimals: 0 },
  temperature: { label: "Average temperature", unit: "°C", kind: "climate", decimals: 1 },
  humidity: { label: "Relative humidity", unit: "%", kind: "climate", decimals: 0 },
  ph: { label: "Soil pH", unit: "", kind: "soil", decimals: 1 },
  rainfall: { label: "Seasonal rainfall", unit: "mm", kind: "climate", decimals: 0 },
};

const WATER_RANK: Record<string, number> = { rainfed: 0, limited: 1, assured: 2 };

const round = (x: number, dp = 0): number => {
  const p = 10 ** dp;
  return Math.round(x * p) / p;
};

/**
 * The public dataset expresses rainfall on its own 20-300 index rather than in
 * IMD seasonal millimetres, so feeding millimetres straight in produced a
 * nonsense z-score. This affine calibration reconciles the two scales and is
 * inverted for display, so the farmer always reads millimetres.
 */
const RAIN_SEASON_MIN = 250;
const RAIN_SEASON_MAX = 1500;
const RAIN_INDEX_MIN = 20;
const RAIN_INDEX_MAX = 299;

/**
 * Fit floor. A weighted mean of fits tolerates a single zero, so the floor only
 * needs to keep the maths finite — it must stay small or it erases the
 * difference between "bad" and "hopeless" and destroys the dry-season signal.
 */
const FIT_FLOOR = 1e-3;

/**
 * Rainfall tolerance band.
 *
 * The trained variance for rainfall is only a few tens of index units wide —
 * about ±100 mm. That is a property of a coarse public dataset, not agronomy:
 * paddy is not ruined by a season 10% off its ideal total. Feeding millimetres
 * through the raw Gaussian made rainfall collapse onto the floor for every crop
 * at the same time, so a 100 mm season and a 1600 mm season produced almost the
 * same ranking — flattening exactly the decision a farmer needs most.
 *
 * So rainfall alone is scored on an agronomic plateau instead: a full fit
 * anywhere inside the crop's tolerance band, then a linear decay that reaches
 * the floor three band-widths out. Because each crop's band is anchored on its
 * own trained mean, crops keep their order at the extremes (paddy still reads
 * strong at 1600 mm while maize is at the floor) instead of all saturating
 * together. The band is the wider of a fraction of the crop's own ideal and a
 * fixed guard band, so a 400 mm melon and a 1200 mm paddy both get sane slack.
 */
const RAIN_BAND_FRACTION = 0.35;
const RAIN_BAND_MIN_MM = 220;
const RAIN_BAND_FALLOFF = 3;

function rainfallToIndex(mm: number): number {
  const clamped = Math.min(Math.max(mm, RAIN_SEASON_MIN), RAIN_SEASON_MAX);
  const t = (clamped - RAIN_SEASON_MIN) / (RAIN_SEASON_MAX - RAIN_SEASON_MIN);
  return RAIN_INDEX_MIN + t * (RAIN_INDEX_MAX - RAIN_INDEX_MIN);
}

function indexToRainfall(index: number): number {
  const t = (index - RAIN_INDEX_MIN) / (RAIN_INDEX_MAX - RAIN_INDEX_MIN);
  return RAIN_SEASON_MIN + t * (RAIN_SEASON_MAX - RAIN_SEASON_MIN);
}

/**
 * Plateau-plus-falloff suitability for seasonal rainfall, in millimetres.
 * Returns the tolerance used so the UI can state the band it judged against.
 */
function rainfallBandFit(mm: number, idealMm: number): { fit: number; tolerance: number } {
  const tolerance = Math.max(RAIN_BAND_MIN_MM, idealMm * RAIN_BAND_FRACTION);
  const distance = Math.abs(mm - idealMm);
  if (distance <= tolerance) return { fit: 1, tolerance };
  const over = (distance - tolerance) / (tolerance * (RAIN_BAND_FALLOFF - 1));
  const fit = Math.max(1 - over * (1 - FIT_FLOOR), FIT_FLOOR);
  return { fit, tolerance };
}

function featureValue(profile: FarmerProfile, key: FeatureKey): number {
  if (key === "N" || key === "P" || key === "K" || key === "ph") {
    return profile.soil[key];
  }
  if (key === "rainfall") return rainfallToIndex(profile.climate.rainfall);
  return profile.climate[key];
}

/** Human-facing value for a feature, in the units the farmer typed. */
function displayValueOf(profile: FarmerProfile, key: FeatureKey): number {
  return key === "rainfall" ? profile.climate.rainfall : featureValue(profile, key);
}

function displayIdealOf(key: FeatureKey, modelMean: number): number {
  return key === "rainfall" ? indexToRainfall(modelMean) : modelMean;
}

function gaussianFit(x: number, mean: number, sigma: number): { fit: number; z: number } {
  const safeSigma = sigma > 0 ? sigma : 1e-3;
  const z = (x - mean) / safeSigma;
  const fit = Math.max(Math.exp(-0.5 * z * z), FIT_FLOOR);
  return { fit, z };
}

function verdictOf(fit: number): Factor["verdict"] {
  if (fit >= 0.72) return "strong";
  if (fit >= 0.38) return "fair";
  return "weak";
}

function factorNote(f: Factor, cropLabel: string, displayName: string): string {
  const { label, displayValue, displayIdeal, z, unit, verdict, kind } = f;
  const u = unit ? ` ${unit}` : "";
  const meanTxt = `${fmtValue(displayIdeal, label)}${u}`;
  if (verdict === "strong") {
    return `${label} at ${fmtValue(displayValue, label)}${u} sits right inside ${displayName}'s comfort band (around ${meanTxt}).`;
  }
  const direction = z < 0 ? "below" : "above";
  const magnitude = Math.abs(z) >= 1.75 ? "well" : "a little";
  // Only a deficiency is a fertiliser problem. A value above the crop's
  // preference is a crop-choice signal, so never tell the farmer to add more.
  const action =
    kind === "soil"
      ? z < 0
        ? ` — ${SOIL_AMENDMENT_HINT[f.feature] ?? "correct the soil test value"}.`
        : " — already above what this crop prefers, so adding more will not help and excess can block other nutrients."
      : kind === "climate"
        ? " — you cannot change this, so treat it as a hard filter for the crop."
        : ".";
  return `${label} at ${fmtValue(displayValue, label)}${u} is ${magnitude} ${direction} what ${cropLabel} prefers (${meanTxt})${action}`;
}

function fmtValue(v: number, label: string): string {
  if (label === "Soil pH" || label === "Average temperature") return v.toFixed(1);
  return String(Math.round(v));
}

// ---------------------------------------------------------------- constraints

function seasonConstraint(cropSeasons: Season[], season: Season): Constraint | null {
  if (cropSeasons.includes(season)) return null;
  return {
    kind: "season",
    label: "Out of season",
    penalty: 0.3,
    reason: `This crop is normally grown in the ${cropSeasons.join(" / ")} season, not ${season}. Sowing now is a real gamble unless you have a specific local practice for it.`,
    actionable: false,
  };
}

function waterConstraint(
  needed: string,
  demandMm: number,
  available: string,
  rainfall: number,
): Constraint | null {
  const need = WATER_RANK[needed] ?? 0;
  const have = WATER_RANK[available] ?? 0;
  if (need <= have) return null;
  const gap = need - have;
  return {
    kind: "water",
    label: "Water shortfall",
    penalty: gap >= 2 ? 0.35 : 0.6,
    reason:
      `Needs ${needed} water (~${demandMm} mm a season) but your supply is ${available}` +
      ` and the season's rainfall is about ${Math.round(rainfall)} mm. ` +
      (demandMm - rainfall > 250
        ? `That is roughly a ${Math.round(demandMm - rainfall)} mm irrigation gap to cover.`
        : "Assured irrigation would close the gap."),
    actionable: true,
  };
}

function regionConstraint(state: string, jharkhand: "high" | "medium" | "low", note: string): Constraint | null {
  if (jharkhand === "high") return null;
  const isJharkhand = state.trim().toLowerCase().startsWith("jharkhand");
  return {
    kind: "region",
    label: isJharkhand ? "Weak fit for your state" : "Weak regional track record",
    penalty: jharkhand === "medium" ? 0.9 : 0.55,
    reason: `${note}${isJharkhand ? "" : " The regional weighting is tuned for Jharkhand; treat it as a weaker signal elsewhere."}`,
    actionable: false,
  };
}

function budgetConstraint(costPerAcre: number, budgetPerAcre: number): Constraint | null {
  if (budgetPerAcre <= 0 || costPerAcre <= budgetPerAcre) return null;
  const cover = budgetPerAcre / costPerAcre;
  return {
    kind: "budget",
    label: "Above your budget",
    penalty: Math.max(0.4, cover),
    reason: `Season cost is about ₹${round(costPerAcre).toLocaleString("en-IN")} per acre against your ₹${round(budgetPerAcre).toLocaleString("en-IN")} budget — you would need to fund roughly ${Math.round(cover * 100)}% of it.`,
    actionable: true,
  };
}

// ---------------------------------------------------------------- scoring

export interface ScoreOptions {
  priceOverrides?: Record<string, number>;
}

function scoreOne(
  label: string,
  profile: FarmerProfile,
  opts: ScoreOptions,
): CropRecommendation {
  const cls = CROP_CLASSES.find((c) => c.label === label);
  if (!cls) throw new Error(`model has no class for ${label}`);
  const info = cropInfo(label);

  const factors: Factor[] = FEATURES.map((key, j) => {
    const meta = FEATURE_META[key];
    const value = featureValue(profile, key);
    const modelMean = cls.mean[j] ?? 0;
    const sigma = Math.sqrt(cls.variance[j] ?? 1);
    const gaussian = gaussianFit(value, modelMean, sigma);
    // Rainfall is graded on its agronomic band; z stays in model units so the
    // "how far off" sentence is still a fact about the trained distribution.
    const band = rainfallBandFit(profile.climate.rainfall, indexToRainfall(modelMean));
    const fit = key === "rainfall" ? band.fit : gaussian.fit;
    const { z } = gaussian;
    const base: Factor = {
      feature: key,
      label: meta.label,
      unit: meta.unit,
      value,
      idealMean: modelMean,
      idealSigma: key === "rainfall" ? round(band.tolerance, 0) : round(sigma, 3),
      displayValue: displayValueOf(profile, key),
      displayIdeal: displayIdealOf(key, modelMean),
      fit: round(fit, 4),
      z: round(z, 2),
      verdict: verdictOf(fit),
      kind: meta.kind,
      note: "",
    };
    base.note = factorNote(base, label, info.displayName);
    return base;
  });

  const weightSum = FEATURES.reduce((s, k) => s + FEATURE_WEIGHT[k], 0);
  const rawMatch = (factors.reduce((s, f) => s + FEATURE_WEIGHT[f.feature] * f.fit, 0) / weightSum) * 100;

  const constraints: Constraint[] = [
    seasonConstraint(info.seasons, profile.season),
    waterConstraint(info.waterNeed, info.waterDemandMm, profile.water, profile.climate.rainfall),
    regionConstraint(profile.state, info.jharkhand, info.note),
    budgetConstraint(info.costPerAcre, profile.budgetPerAcre),
  ].filter((c): c is Constraint => c !== null);

  const penalty = constraints.reduce((p, c) => p * c.penalty, 1);
  const match = Math.max(0, Math.min(100, rawMatch * penalty));

  // Economics: poor fit means you get less of the crop's potential.
  const yieldFactor = 0.55 + 0.45 * (match / 100);
  const override = opts.priceOverrides?.[label];
  const pricePerQuintal = override ?? info.pricePerQuintal;
  const yieldPerAcre = round(info.yieldPerAcre * yieldFactor, 1);
  const grossPerAcre = yieldPerAcre * pricePerQuintal;
  const netPerAcre = grossPerAcre - info.costPerAcre;
  const economics: Economics = {
    landAcres: profile.landAcres,
    costPerAcre: info.costPerAcre,
    yieldPerAcre,
    potentialYieldPerAcre: info.yieldPerAcre,
    yieldAtPctOfPotential: round((yieldFactor * 100), 0),
    pricePerQuintal,
    priceIsOverride: override !== undefined,
    grossRevenue: round(grossPerAcre * profile.landAcres),
    netMargin: round(netPerAcre * profile.landAcres),
    roiPct: info.costPerAcre > 0 ? round((netPerAcre / info.costPerAcre) * 100, 1) : 0,
    breakEvenPricePerQuintal: yieldPerAcre > 0 ? round(info.costPerAcre / yieldPerAcre, 0) : 0,
  };

  const strong = factors.filter((f) => f.verdict === "strong");
  const weak = factors.filter((f) => f.verdict === "weak");

  const reasons: string[] = [];
  if (strong.length) {
    reasons.push(
      `${strong.length} of ${factors.length} conditions already line up — ${strong
        .slice(0, 3)
        .map((f) => f.label.toLowerCase())
        .join(", ")}.`,
    );
  }
  if (constraints.length === 0) {
    reasons.push("No seasonal, water, regional or budget constraint is blocking it.");
  } else {
    for (const c of constraints) reasons.push(`${c.label}: ${c.reason}`);
  }
  if (economics.netMargin > 0) {
    reasons.push(
      `Modelled net margin about ₹${economics.netMargin.toLocaleString("en-IN")} on ${profile.landAcres} acre${profile.landAcres === 1 ? "" : "s"} at ${Math.round(pricePerQuintal).toLocaleString("en-IN")} ₹/quintal.`,
    );
  } else {
    reasons.push(
      `Modelled net margin is negative (₹${economics.netMargin.toLocaleString("en-IN")}) at the baseline price, before any subsidy.`,
    );
  }

  const caveats: string[] = [];
  for (const f of weak.slice(0, 2)) caveats.push(f.note);
  if (info.durationDays >= 300) {
    caveats.push(
      `${info.displayName} is a long-cycle crop (~${info.durationDays} days); cash returns arrive late, so plan finance for the gap.`,
    );
  }
  if (!economics.priceIsOverride) {
    caveats.push("Price is a planning baseline, not a live mandi quote — override it in Settings with today's rate.");
  }
  if (profile.riskAppetite === "low" && info.jharkhand !== "high") {
    caveats.push("You told us you prefer low risk, and this crop is outside the region's mainstream practice.");
  }

  return {
    crop: label,
    displayName: info.displayName,
    localName: info.localNames[profile.language] ?? info.displayName,
    rank: 0,
    match: round(match, 1),
    confidence: 0,
    rawMatch: round(rawMatch, 1),
    factors,
    blockers: [...factors].sort((a, b) => a.fit - b.fit).slice(0, 3),
    constraints,
    economics,
    durationDays: info.durationDays,
    seasons: info.seasons,
    waterNeed: info.waterNeed,
    waterDemandMm: info.waterDemandMm,
    regional: info.jharkhand,
    reasons,
    caveats,
  };
}

/**
 * Score one named crop in isolation. Used by the why-not counterfactual and by
 * tests, where depending on the top-8 shortlist would be brittle.
 */
export function scoreCrop(
  label: string,
  profile: FarmerProfile,
  opts: ScoreOptions = {},
): CropRecommendation {
  return scoreOne(label, profile, opts);
}

function computeConfidence(ranked: CropRecommendation[], diagnostics: EngineDiagnostics): CropRecommendation[] {
  return ranked.map((rec, i) => {
    const next = ranked[i + 1];
    const margin = next ? rec.match - next.match : Math.min(12, rec.match * 0.2);
    // A narrow margin means several crops genuinely fit, so we say so.
    const marginScore = Math.min(1, margin / 18);
    const confidence = 40 + 45 * marginScore + 15 * diagnostics.dataCompleteness;
    return { ...rec, confidence: round(Math.min(97, confidence), 0) };
  });
}

function buildDiagnostics(profile: FarmerProfile): EngineDiagnostics {
  const soilKnown = profile.soilSource !== "estimated";
  const climateKnown = profile.climateSource !== "estimated";
  const completeness = ((soilKnown ? 1 : 0.55) + (climateKnown ? 1 : 0.75)) / 2;
  return {
    dataCompleteness: round(completeness, 2),
    climateInData: climateKnown,
    soilInData: soilKnown,
    spread: 0,
    note: soilKnown
      ? "Soil values came from a lab report."
      : "Soil values were estimated, not tested — the ranking is directionally useful but a ₹200 soil test would sharpen it.",
  };
}

export function scoreCrops(profile: FarmerProfile, opts: ScoreOptions = {}): RecommendationResult {
  const diagnostics = buildDiagnostics(profile);
  const all = CROP_CLASSES.map((cls) => scoreOne(cls.label, profile, opts));

  const ranked = [...all].sort((a, b) => b.match - a.match);
  const withConfidence = computeConfidence(ranked, diagnostics);
  const spread = ranked[0] && ranked[1] ? ranked[0].match - ranked[1].match : 0;

  const finalRanked = withConfidence.map((r, i) => ({ ...r, rank: i + 1 }));

  const top = finalRanked.slice(0, 3);
  const runnersUp = finalRanked.slice(3, 8);

  let whyNot: WhyNot | null = null;
  if (profile.preferredCrop) {
    const target = finalRanked.find((r) => r.crop === profile.preferredCrop);
    if (target) {
      const binding = target.blockers[0] ?? null;
      const improved = binding ? matchIfFixed(target, binding, profile, opts) : target.match;
      whyNot = {
        crop: target.crop,
        displayName: target.displayName,
        localName: target.localName,
        match: target.match,
        gapToWinner: round((finalRanked[0]?.match ?? target.match) - target.match, 1),
        bindingConstraint: binding,
        // Only a deficiency can be bought out with inputs.
        actionable: binding?.kind === "soil" && binding.z < 0,
        headline: binding ? binding.note : "Nothing in the data is holding this crop back.",
        fix: describeFix(binding),
        improvedMatchIfFixed: round(Math.max(improved, target.match), 1),
      };
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    engine: {
      algorithm: MODEL_META.algorithm,
      trainedOn: MODEL_META.trainedOn,
      classes: MODEL_META.crops,
      version: ENGINE_VERSION,
    },
    profile,
    top,
    runnersUp,
    whyNot,
    diagnostics: { ...diagnostics, spread: round(spread, 1) },
  };
}

function describeFix(binding: Factor | null): string {
  if (!binding) return "Nothing in the data is holding this crop back.";
  const ideal = Math.round(binding.displayIdeal);
  const unit = binding.unit ? ` ${binding.unit}` : "";
  if (binding.kind === "soil") {
    return binding.z < 0
      ? `Correcting ${binding.label.toLowerCase()} from ${Math.round(binding.displayValue)}${unit} toward ${ideal}${unit} would make this crop realistically competitive.`
      : `${binding.label} is already ${Math.round(binding.displayValue)}${unit}, above the ${ideal}${unit} this crop prefers. Adding more will not help — this is a crop-choice signal, not a fertiliser problem.`;
  }
  if (binding.kind === "water") {
    return "Water is the limit, not soil — plan irrigation or pick a lower-demand crop instead of fighting the climate.";
  }
  if (binding.kind === "climate") {
    return "This is a climate limit. It will recur every season, so switching crop is usually cheaper than compensating for it.";
  }
  if (binding.kind === "season") {
    return "This is a calendar problem. Sow it in its own season instead of trying to force it into this one.";
  }
  if (binding.kind === "budget") {
    return "This is a cash problem. A smaller area, a credit line or a cheaper crop would help more than any soil correction.";
  }
  return "This is a structural limit rather than something a soil correction can fix.";
}

function matchIfFixed(
  target: CropRecommendation,
  binding: Factor,
  profile: FarmerProfile,
  opts: ScoreOptions,
): number {
  if (binding.kind !== "soil") return target.match;
  const patched: FarmerProfile = {
    ...profile,
    soil: { ...profile.soil, [binding.feature]: round(binding.idealMean, binding.feature === "ph" ? 1 : 0) },
  };
  return scoreOne(target.crop, patched, opts).match;
}

// ---------------------------------------------------------------- season plan

export function buildSeasonPlan(crop: string, profile: FarmerProfile): CropPlanStep[] {
  const info = cropInfo(crop);
  const d = info.durationDays;
  const at = (frac: number) => Math.round(d * frac);
  const steps: CropPlanStep[] = [
    {
      phase: "Land preparation",
      dayOffset: -14,
      detail: `Two passes of tillage; add farmyard manure before sowing. Budget ₹${round(info.costPerAcre * 0.15).toLocaleString("en-IN")}/acre for this stage.`,
    },
    {
      phase: "Sowing window",
      dayOffset: 0,
      detail: `Sow at the start of ${info.seasons.join(" / ")} with certified seed. ${info.waterNeed === "assured" ? "Ensure the seedbed is moist." : "Sow on residual moisture to establish before any dry spell."}`,
    },
    {
      phase: "Basal fertiliser",
      dayOffset: 7,
      detail: "Apply the full phosphorus and potassium at sowing and split nitrogen into two doses rather than one.",
    },
    {
      phase: "First irrigation + weeding",
      dayOffset: at(0.25),
      detail: profile.water === "rainfed"
        ? "Rainfed plot: weed early and mulch to hold moisture; skip irrigation if rainfall has been normal."
        : "Irrigate at this stage and hand-weed once; this is the highest-return intervention in the season.",
    },
    {
      phase: "Top-dress nitrogen",
      dayOffset: at(0.4),
      detail: "Split the remaining nitrogen; avoid a single heavy dose that lodging and leaching will waste.",
    },
    {
      phase: "Pest and disease scouting",
      dayOffset: at(0.55),
      detail: "Scout weekly from here. Treat only above the economic threshold — blanket spraying destroys the natural predators.",
    },
    {
      phase: "Critical water stage",
      dayOffset: at(0.65),
      detail: "Protect this window; water stress here costs the most yield per millimetre saved.",
    },
    {
      phase: "Pre-harvest",
      dayOffset: at(0.9),
      detail: "Stop irrigation 10–14 days out, arrange labour and drying space before maturity so harvest is not delayed by weather.",
    },
    {
      phase: "Harvest and sell",
      dayOffset: d,
      detail: `Plan storage and sale against the mandi calendar. Break-even price modelled at ₹${Math.round(info.costPerAcre / info.yieldPerAcre).toLocaleString("en-IN")}/quintal.`,
    },
  ];
  return steps;
}

// ---------------------------------------------------------------- helpers

export function describeClimate(climate: Climate): string {
  return `${Math.round(climate.temperature)}°C, ${Math.round(climate.humidity)}% RH, ${Math.round(climate.rainfall)} mm`;
}

export { FEATURE_META, FEATURE_WEIGHT, ENGINE_VERSION, round as roundTo };
