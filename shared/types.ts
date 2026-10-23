import type { FeatureKey } from "./model.ts";

export type Season = "kharif" | "rabi" | "zaid";
export type WaterSecurity = "rainfed" | "limited" | "assured";
export type RiskAppetite = "low" | "medium" | "high";
export type Language = "en" | "hi" | "ta";

export interface SoilTest {
  N: number;
  P: number;
  K: number;
  ph: number;
}

export interface Climate {
  temperature: number;
  humidity: number;
  rainfall: number;
}

export interface FarmerProfile {
  state: string;
  district: string;
  landAcres: number;
  season: Season;
  water: WaterSecurity;
  budgetPerAcre: number;
  riskAppetite: RiskAppetite;
  soil: SoilTest;
  climate: Climate;
  /** Optional crop the farmer is already leaning toward — powers the "why not" answer. */
  preferredCrop?: string;
  language: Language;
  /** Where the soil numbers came from — drives honesty about data quality. */
  soilSource?: "lab" | "estimated";
  /** Where the climate numbers came from. */
  climateSource?: "auto" | "manual" | "estimated";
}

export interface PriceOverride {
  crop: string;
  pricePerQuintal: number;
}

export type FactorVerdict = "strong" | "fair" | "weak";
export type ConstraintKind = "soil" | "climate" | "water" | "season" | "region" | "budget";

export interface Factor {
  feature: FeatureKey;
  label: string;
  unit: string;
  value: number;
  idealMean: number;
  /**
   * Spread of the crop's preference. Model units for every feature except
   * rainfall, where the engine grades on an agronomic band and this is that
   * band's half-width in millimetres.
   */
  idealSigma: number;
  /** What the farmer should read (millimetres for rainfall, raw value otherwise). */
  displayValue: number;
  /** The crop's preferred value in the same human units as displayValue. */
  displayIdeal: number;
  /** 0..1 — how well this single value sits inside the crop's preference. */
  fit: number;
  /** Signed z-score: negative means below the crop's ideal, positive above. */
  z: number;
  verdict: FactorVerdict;
  kind: ConstraintKind;
  /** One deterministic sentence — never model-generated. */
  note: string;
}

export interface Constraint {
  kind: ConstraintKind;
  label: string;
  /** Multiplier applied to the match score (0..1). */
  penalty: number;
  reason: string;
  actionable: boolean;
}

export interface Economics {
  /** The farmer's holding, so money fields can be read as season totals. */
  landAcres: number;
  costPerAcre: number;
  /** Modelled yield given how well the crop fits. */
  yieldPerAcre: number;
  /** The crop's own potential, for comparison. */
  potentialYieldPerAcre: number;
  yieldAtPctOfPotential: number;
  pricePerQuintal: number;
  /** Season totals across landAcres. */
  grossRevenue: number;
  netMargin: number;
  roiPct: number;
  breakEvenPricePerQuintal: number;
  priceIsOverride: boolean;
}

export interface CropPlanStep {
  phase: string;
  dayOffset: number;
  detail: string;
}

export interface CropRecommendation {
  crop: string;
  displayName: string;
  localName: string;
  rank: number;
  /** 0..100 — how well the field sits inside this crop's envelope. */
  match: number;
  /** 0..100 — how separated this crop is from the runner-up. */
  confidence: number;
  /** Unpenalised model score, kept so the UI can show what a constraint cost. */
  rawMatch: number;
  factors: Factor[];
  blockers: Factor[];
  constraints: Constraint[];
  economics: Economics;
  durationDays: number;
  seasons: Season[];
  waterNeed: string;
  waterDemandMm: number;
  regional: "high" | "medium" | "low";
  reasons: string[];
  caveats: string[];
}

export interface WhyNot {
  crop: string;
  displayName: string;
  localName: string;
  match: number;
  gapToWinner: number;
  bindingConstraint: Factor | null;
  actionable: boolean;
  headline: string;
  fix: string;
  improvedMatchIfFixed: number;
}

export interface EngineDiagnostics {
  dataCompleteness: number;
  climateInData: boolean;
  soilInData: boolean;
  spread: number;
  note: string;
}

export interface RecommendationResult {
  generatedAt: string;
  engine: {
    algorithm: string;
    trainedOn: number;
    classes: number;
    version: string;
  };
  profile: FarmerProfile;
  top: CropRecommendation[];
  runnersUp: CropRecommendation[];
  whyNot: WhyNot | null;
  diagnostics: EngineDiagnostics;
}

export interface ApiError {
  error: string;
  detail?: string;
}
