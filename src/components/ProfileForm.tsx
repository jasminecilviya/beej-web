import { useMemo } from "react";
import type { FarmerProfile, Season, WaterSecurity, RiskAppetite, SoilTest } from "../../shared/types.ts";
import { ALL_CROPS, CROP_INFO } from "../../shared/crops.ts";
import type { Dictionary } from "../lib/i18n.ts";
import { SUPPORTED_STATES, districtsFor, estimateClimate, estimateSoil } from "../lib/climate.ts";
import { Button, Field, Segmented, Notice } from "./ui.tsx";

interface Props {
  profile: FarmerProfile;
  onChange: (next: FarmerProfile) => void;
  onSubmit: () => void;
  busy: boolean;
  d: Dictionary;
}

export function ProfileForm({ profile, onChange, onSubmit, busy, d }: Props) {
  const districts = useMemo(() => districtsFor(profile.state), [profile.state]);

  const patch = (part: Partial<FarmerProfile>) => onChange({ ...profile, ...part });
  const patchSoil = (part: Partial<SoilTest>) => onChange({ ...profile, soil: { ...profile.soil, ...part } });

  const numberInput = (
    value: number,
    onValue: (n: number) => void,
    step = 1,
    min = 0,
  ) => (
    <input
      className="input"
      type="number"
      inputMode="decimal"
      step={step}
      min={min}
      value={Number.isFinite(value) ? Math.round(value * 1000) / 1000 : ""}
      onChange={(e) => onValue(Number(e.target.value))}
    />
  );

  const applyDistrictDefaults = () => {
    patch({
      climate: estimateClimate(profile.state, profile.district, profile.season),
      climateSource: "auto",
      ...(profile.soilSource === "estimated" ? { soil: estimateSoil(profile.state) } : {}),
    });
  };

  const seasonOptions: { value: Season; label: string }[] = [
    { value: "kharif", label: d.kharif },
    { value: "rabi", label: d.rabi },
    { value: "zaid", label: d.zaid },
  ];

  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <div className="card__head">
        <div className="grow">
          <div className="card__eyebrow">{d.field}</div>
          <h2 className="card__title">{d.yourField}</h2>
          <p className="card__sub">{d.yourFieldSub}</p>
        </div>
      </div>

      <div className="section">
        <h3 className="card__eyebrow" style={{ marginBottom: 12 }}>
          {d.location}
        </h3>
        <div className="grid-form">
          <div className="grid-2">
            <Field label={d.state} htmlFor="state">
              <select
                id="state"
                className="select"
                value={profile.state}
                onChange={(e) => {
                  const state = e.target.value;
                  const nextDistricts = districtsFor(state);
                  patch({
                    state,
                    district: nextDistricts[0] ?? "",
                    climate: estimateClimate(state, nextDistricts[0] ?? "", profile.season),
                  });
                }}
              >
                {SUPPORTED_STATES.map((state) => (
                  <option key={state} value={state}>
                    {state}
                  </option>
                ))}
              </select>
            </Field>

            <Field
              label={d.district}
              htmlFor="district"
              hint={districts.length ? undefined : "District averages available for Jharkhand only"}
            >
              {districts.length ? (
                <select
                  id="district"
                  className="select"
                  value={profile.district}
                  onChange={(e) => patch({ district: e.target.value })}
                >
                  {districts.map((district) => (
                    <option key={district} value={district}>
                      {district}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="district"
                  className="input"
                  value={profile.district}
                  placeholder="Optional"
                  onChange={(e) => patch({ district: e.target.value })}
                />
              )}
            </Field>
          </div>

          <Segmented
            label={d.season}
            value={profile.season}
            options={seasonOptions}
            onChange={(season) => {
              patch({
                season,
                climate: estimateClimate(profile.state, profile.district, season),
              });
            }}
          />

          <div className="grid-3">
            <Field label={d.landAcres} htmlFor="land">
              {numberInput(profile.landAcres, (landAcres) => patch({ landAcres }), 0.1, 0.1)}
            </Field>
            <Field label={d.budget} htmlFor="budget">
              {numberInput(profile.budgetPerAcre, (budgetPerAcre) => patch({ budgetPerAcre }), 500, 0)}
            </Field>
            <Field label={d.preferredCrop} htmlFor="preferred" hint={d.preferredCropHint}>
              <select
                id="preferred"
                className="select"
                value={profile.preferredCrop ?? ""}
                onChange={(e) =>
                  patch({ preferredCrop: e.target.value ? e.target.value : undefined })
                }
              >
                <option value="">{d.none}</option>
                {ALL_CROPS.map((crop) => (
                  <option key={crop} value={crop}>
                    {CROP_INFO[crop]!.displayName}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Segmented<WaterSecurity>
            label={d.water}
            value={profile.water}
            options={[
              { value: "rainfed", label: d.rainfed },
              { value: "limited", label: d.limited },
              { value: "assured", label: d.assured },
            ]}
            onChange={(water) => patch({ water })}
          />

          <Segmented<RiskAppetite>
            label={d.risk}
            value={profile.riskAppetite}
            options={[
              { value: "low", label: d.low },
              { value: "medium", label: d.medium },
              { value: "high", label: d.high },
            ]}
            onChange={(riskAppetite) => patch({ riskAppetite })}
          />
        </div>
      </div>

      <hr className="divider" />

      <div className="section">
        <div className="row row--between" style={{ marginBottom: 12 }}>
          <h3 className="card__eyebrow">{d.soilTitle}</h3>
          <label className="check" style={{ fontSize: "0.8rem" }}>
            <input
              type="checkbox"
              checked={profile.soilSource === "lab"}
              onChange={(e) => patch({ soilSource: e.target.checked ? "lab" : "estimated" })}
            />
            <span>
              {d.haveLabReport}
              {profile.soilSource !== "lab" ? (
                <span className="faint"> — {d.notTested}</span>
              ) : null}
            </span>
          </label>
        </div>
        <p className="tiny muted" style={{ marginBottom: 12 }}>
          {d.soilSub}
        </p>
        <div className="grid-3">
          <Field label={d.soilN} htmlFor="soil-n">
            {numberInput(profile.soil.N, (N) => patchSoil({ N }))}
          </Field>
          <Field label={d.soilP} htmlFor="soil-p">
            {numberInput(profile.soil.P, (P) => patchSoil({ P }))}
          </Field>
          <Field label={d.soilK} htmlFor="soil-k">
            {numberInput(profile.soil.K, (K) => patchSoil({ K }))}
          </Field>
          <Field label={d.soilPh} htmlFor="soil-ph">
            {numberInput(profile.soil.ph, (ph) => patchSoil({ ph }), 0.1, 0)}
          </Field>
        </div>
      </div>

      <hr className="divider" />

      <div className="section">
        <div className="row row--between" style={{ marginBottom: 12 }}>
          <h3 className="card__eyebrow">{d.climateTitle}</h3>
          <Button type="button" size="sm" variant="ghost" onClick={applyDistrictDefaults}>
            {d.useDistrictAvg}
          </Button>
        </div>
        <div className="grid-3">
          <Field label={d.temperature} htmlFor="temp">
            {numberInput(profile.climate.temperature, (temperature) =>
              patch({ climate: { ...profile.climate, temperature }, climateSource: "manual" }),
            0.5, 0)}
          </Field>
          <Field label={d.humidity} htmlFor="hum">
            {numberInput(profile.climate.humidity, (humidity) =>
              patch({ climate: { ...profile.climate, humidity }, climateSource: "manual" }),
            1, 0)}
          </Field>
          <Field label={d.rainfall} htmlFor="rain">
            {numberInput(profile.climate.rainfall, (rainfall) =>
              patch({ climate: { ...profile.climate, rainfall }, climateSource: "manual" }),
            10, 0)}
          </Field>
        </div>
        {profile.climateSource === "auto" ? (
          <div style={{ marginTop: 12 }}>
            <Notice>
              Climate pre-filled from {profile.district || profile.state} averages — indicative, not a
              live forecast. Overwrite if you know better.
            </Notice>
          </div>
        ) : null}
      </div>

      <hr className="divider" />

      <div className="row row--between">
        <span className="tiny faint">
          {d.engineLine}: Gaussian Naive Bayes · 22 crops · 7 inputs
        </span>
        <Button type="submit" variant="primary" busy={busy}>
          {busy ? d.analysing : d.analyse}
        </Button>
      </div>
    </form>
  );
}
