import { describe, expect, it } from "vitest";
import { buildSeasonPlan, scoreCrop, scoreCrops } from "../shared/engine.ts";
import { CROP_CLASSES } from "../shared/model.ts";
import { ALL_CROPS } from "../shared/crops.ts";
import type { FarmerProfile } from "../shared/types.ts";

const baseProfile = (over: Partial<FarmerProfile> = {}): FarmerProfile => ({
  state: "Jharkhand",
  district: "Ranchi",
  landAcres: 2,
  season: "kharif",
  water: "assured",
  budgetPerAcre: 25000,
  riskAppetite: "medium",
  soil: { N: 90, P: 42, K: 43, ph: 6.5 },
  climate: { temperature: 23, humidity: 82, rainfall: 220 },
  language: "en",
  soilSource: "lab",
  climateSource: "auto",
  ...over,
});

describe("model parity", () => {
  it("ships a class for every crop the catalogue describes", () => {
    const modelLabels = CROP_CLASSES.map((c) => c.label).sort();
    expect(modelLabels).toEqual([...ALL_CROPS].sort());
    expect(modelLabels).toHaveLength(22);
  });

  it("has priors that sum to 1 and positive variances", () => {
    const priorSum = CROP_CLASSES.reduce((s, c) => s + c.prior, 0);
    expect(priorSum).toBeCloseTo(1, 6);
    for (const c of CROP_CLASSES) {
      expect(c.variance.every((v) => v > 0)).toBe(true);
      expect(c.count).toBeGreaterThan(0);
    }
  });
});

describe("scoring", () => {
  it("scores every crop, ranks them, and puts the best first", () => {
    const res = scoreCrops(baseProfile());
    const total = res.top.length + res.runnersUp.length;
    expect(total).toBe(8);
    expect(res.top[0]!.rank).toBe(1);
    expect(res.top[0]!.match).toBeGreaterThanOrEqual(res.top[1]!.match);
    expect(res.top[1]!.match).toBeGreaterThanOrEqual(res.top[2]!.match);
    expect(res.top.every((r) => r.match >= 0 && r.match <= 100)).toBe(true);
  });

  it("is deterministic for the same profile", () => {
    const a = scoreCrops(baseProfile());
    const b = scoreCrops(baseProfile());
    expect(a.top.map((r) => [r.crop, r.match])).toEqual(b.top.map((r) => [r.crop, r.match]));
  });

  it("keeps rawMatch as the unpenalised score, so penalties can be shown", () => {
    const res = scoreCrops(baseProfile({ season: "rabi" }));
    for (const rec of [...res.top, ...res.runnersUp]) {
      expect(rec.rawMatch).toBeGreaterThanOrEqual(rec.match);
    }
  });

  it("prefers a rainfed-class crop when the field is rainfed with heavy rain", () => {
    const res = scoreCrops(baseProfile({ water: "rainfed", season: "kharif" }));
    const paddy = res.top.find((r) => r.crop === "rice") ?? res.runnersUp.find((r) => r.crop === "rice");
    expect(paddy).toBeDefined();
    // Paddy needs assured water; with a rainfed field it must carry a water constraint.
    expect(paddy!.constraints.some((c) => c.kind === "water")).toBe(true);
  });

  it("penalises a crop that is out of season", () => {
    const kharif = scoreCrops(baseProfile({ season: "kharif" }));
    const rabi = scoreCrops(baseProfile({ season: "rabi" }));
    const appleKharif = kharif.top.find((r) => r.crop === "apple") ??
      kharif.runnersUp.find((r) => r.crop === "apple");
    const appleRabi = rabi.top.find((r) => r.crop === "apple") ??
      rabi.runnersUp.find((r) => r.crop === "apple");
    // Apple is a rabi crop, so kharif must score it no higher than rabi does.
    if (appleKharif && appleRabi) {
      expect(appleKharif.match).toBeLessThanOrEqual(appleRabi.match);
    }
    const outOfSeason = kharif.top.find((r) => r.seasons.length && !r.seasons.includes("kharif"));
    if (outOfSeason) {
      expect(outOfSeason.constraints.some((c) => c.kind === "season")).toBe(true);
    }
  });

  it("penalises an unaffordable crop when the budget is tight", () => {
    const tight = scoreCrops(baseProfile({ budgetPerAcre: 5000, season: "rabi" }));
    const coconut = tight.top.find((r) => r.crop === "coconut") ??
      tight.runnersUp.find((r) => r.crop === "coconut");
    if (coconut) {
      expect(coconut.constraints.some((c) => c.kind === "budget")).toBe(true);
    }
  });

  it("attributes the score to factors that sum to the weighted mean", () => {
    const res = scoreCrops(baseProfile());
    const rec = res.top[0]!;
    expect(rec.factors).toHaveLength(7);
    for (const f of rec.factors) {
      expect(f.fit).toBeGreaterThan(0);
      expect(f.fit).toBeLessThanOrEqual(1);
      expect(Number.isFinite(f.z)).toBe(true);
    }
    const worst = [...rec.factors].sort((a, b) => a.fit - b.fit)[0]!;
    expect(rec.blockers[0]!.feature).toBe(worst.feature);
  });
});

describe("economics", () => {
  it("keeps margin consistent with revenue minus cost across the holding", () => {
    const res = scoreCrops(baseProfile({ landAcres: 3 }));
    for (const rec of res.top) {
      const cost = rec.economics.costPerAcre * rec.economics.landAcres;
      expect(rec.economics.netMargin).toBeCloseTo(rec.economics.grossRevenue - cost, 0);
    }
  });

  it("uses an overriding price when one is supplied", () => {
    const withOverride = scoreCrops(baseProfile(), { priceOverrides: { maize: 9999 } });
    const maize = withOverride.top.find((r) => r.crop === "maize") ??
      withOverride.runnersUp.find((r) => r.crop === "maize");
    if (maize) {
      expect(maize.economics.pricePerQuintal).toBe(9999);
      expect(maize.economics.priceIsOverride).toBe(true);
    }
  });

  it("scales modelled yield down when fit is poor", () => {
    const res = scoreCrops(baseProfile());
    for (const rec of res.top) {
      expect(rec.economics.yieldPerAcre).toBeLessThanOrEqual(rec.economics.potentialYieldPerAcre);
      expect(rec.economics.yieldAtPctOfPotential).toBeGreaterThanOrEqual(55);
      expect(rec.economics.yieldAtPctOfPotential).toBeLessThanOrEqual(100);
    }
  });
});

describe("confidence and diagnostics", () => {
  it("keeps confidence bounded and lower when the field is unsure", () => {
    const confident = scoreCrops(baseProfile({ soilSource: "lab", climateSource: "auto" }));
    const unsure = scoreCrops(baseProfile({ soilSource: "estimated", climateSource: "estimated" }));
    for (const r of confident.top) {
      expect(r.confidence).toBeGreaterThanOrEqual(0);
      expect(r.confidence).toBeLessThanOrEqual(97);
    }
    expect(confident.diagnostics.dataCompleteness).toBeGreaterThan(
      unsure.diagnostics.dataCompleteness,
    );
    expect(unsure.diagnostics.note).toMatch(/estimated/i);
  });
});

describe("why-not counterfactual", () => {
  it("explains the binding constraint and shows the recovery if it is fixed", () => {
    const res = scoreCrops(
      baseProfile({
        preferredCrop: "chickpea",
        season: "kharif",
        soil: { N: 10, P: 5, K: 5, ph: 8.9 },
      }),
    );
    expect(res.whyNot).not.toBeNull();
    const wn = res.whyNot!;
    expect(wn.crop).toBe("chickpea");
    expect(wn.headline.length).toBeGreaterThan(10);
    expect(wn.improvedMatchIfFixed).toBeGreaterThanOrEqual(wn.match);
  });

  it("marks climate limits as structural rather than fixable", () => {
    const res = scoreCrops(
      baseProfile({
        preferredCrop: "rice",
        water: "rainfed",
        climate: { temperature: 34, humidity: 30, rainfall: 40 },
      }),
    );
    const wn = res.whyNot;
    expect(wn).not.toBeNull();
    expect(wn!.fix).toMatch(/climate|water|soil/i);
  });

  it("stays null when the farmer expressed no preference", () => {
    expect(scoreCrops(baseProfile()).whyNot).toBeNull();
  });
});

describe("rainfall unit calibration", () => {
  it("converts seasonal millimetres onto the model's rainfall index", () => {
    // 1,100 mm is an ordinary Jharkhand kharif total. Before calibration this
    // produced z = 65, because the dataset's rainfall feature is a 20-300 index.
    const wet = scoreCrops(
      baseProfile({ water: "assured", climate: { temperature: 24, humidity: 82, rainfall: 1100 } }),
    );
    const rice = [...wet.top, ...wet.runnersUp].find((r) => r.crop === "rice");
    expect(rice).toBeDefined();
    const rain = rice!.factors.find((f) => f.feature === "rainfall")!;
    expect(rain.displayValue).toBe(1100);
    expect(rain.fit).toBeGreaterThan(0.2);
    expect(Math.abs(rain.z)).toBeLessThan(6);
  });

  it("prefers low-water crops when the season is dry", () => {
    const dry = baseProfile({ climate: { temperature: 30, humidity: 45, rainfall: 350 } });
    const rainFit = (crop: string) =>
      scoreCrop(crop, dry).factors.find((f) => f.feature === "rainfall")!.fit;
    // Watermelon and muskmelon are the dataset's driest crops; paddy is the wettest.
    expect(rainFit("watermelon")).toBeGreaterThan(rainFit("rice"));
    expect(rainFit("mungbean")).toBeGreaterThan(rainFit("rice"));
  });
});

describe("water drives the ranking", () => {
  const season = (rainfall: number, water: FarmerProfile["water"]) =>
    baseProfile({ water, climate: { temperature: 24, humidity: 78, rainfall } });
  const rainFit = (crop: string, profile: FarmerProfile) =>
    scoreCrop(crop, profile).factors.find((f) => f.feature === "rainfall")!.fit;

  it("switches the top crop between a drought season and a deluge", () => {
    // Measured: with only limited irrigation a 100 mm kharif favours maize
    // (52.7 against paddy's 34.2); at 1600 mm paddy takes the lead (45.0
    // against maize's 41.6). Before the band fix both seasons returned maize,
    // because rainfall was saturated at the floor for every crop at once.
    expect(scoreCrops(season(100, "limited")).top[0]!.crop).toBe("maize");
    expect(scoreCrops(season(1600, "limited")).top[0]!.crop).toBe("rice");
  });

  it("grades a thirsty crop up as the season gets wetter", () => {
    const rice = (mm: number) => rainFit("rice", season(mm, "assured"));
    expect(rice(600)).toBeGreaterThan(rice(350));
    expect(rice(900)).toBeGreaterThan(rice(600));
    expect(rice(1600)).toBeGreaterThanOrEqual(rice(900));
  });

  it("punishes excess rain for a crop with a low ideal", () => {
    const maize = (mm: number) => rainFit("maize", season(mm, "assured"));
    expect(maize(600)).toBeGreaterThan(maize(1200));
    expect(maize(1200)).toBeGreaterThanOrEqual(maize(1600));
  });

  it("no longer clamps the driest seasons onto a single value", () => {
    // The index calibration bottomed out at 250 mm, so 100 mm and 200 mm were
    // literally the same number. The band is now graded directly in millimetres.
    expect(rainFit("maize", season(200, "assured"))).toBeGreaterThan(
      rainFit("maize", season(100, "assured")),
    );
  });

  it("reports the rainfall band in millimetres so the UI can state it", () => {
    const rain = scoreCrop("rice", season(1100, "assured")).factors.find(
      (f) => f.feature === "rainfall",
    )!;
    // Paddy's ideal sits above 1100 mm and its band is a millimetre width, not
    // the trained index-unit sigma (~23) it used to expose.
    expect(rain.displayIdeal).toBeGreaterThan(1100);
    expect(rain.idealSigma).toBeGreaterThanOrEqual(220);
    expect(rain.idealSigma).toBeLessThan(800);
  });
});

describe("why-not direction", () => {
  it("treats an above-ideal nutrient as a crop-choice signal, not a fertiliser fix", () => {
    // Cotton prefers little potassium; the base profile's K of 43 is above that,
    // so no amount of potash makes cotton the right crop here.
    const res = scoreCrops(baseProfile({ preferredCrop: "cotton" }));
    const wn = res.whyNot;
    expect(wn).not.toBeNull();
    const binding = wn!.bindingConstraint;
    expect(binding).not.toBeNull();
    expect(binding!.feature).toBe("K");
    expect(binding!.z).toBeGreaterThan(0);
    expect(wn!.actionable).toBe(false);
    expect(wn!.fix).toMatch(/above/i);
  });
});

describe("season plan", () => {
  it("returns an ordered plan from land prep to harvest", () => {
    const plan = buildSeasonPlan("maize", baseProfile());
    expect(plan.length).toBeGreaterThanOrEqual(8);
    const offsets = plan.map((p) => p.dayOffset);
    expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
    expect(offsets[0]).toBeLessThan(0);
    expect(plan.at(-1)!.phase).toMatch(/harvest/i);
  });
});
