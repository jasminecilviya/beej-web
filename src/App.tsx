import { useCallback, useEffect, useMemo, useState } from "react";
import type { FarmerProfile, Language } from "../shared/types.ts";
import { ALL_CROPS, CROP_INFO } from "../shared/crops.ts";
import { api, type RecommendationResponse } from "./lib/api.ts";
import { t } from "./lib/i18n.ts";
import { estimateClimate, estimateSoil } from "./lib/climate.ts";
import { deviceKey, prefs } from "./lib/store.ts";
import { ProfileForm } from "./components/ProfileForm.tsx";
import { Results } from "./components/Results.tsx";
import { Advisor } from "./components/Advisor.tsx";
import { Button, Chip, Field, Notice } from "./components/ui.tsx";

type View = "field" | "result" | "advisor";

const DEFAULT_PROFILE: FarmerProfile = {
  state: "Jharkhand",
  district: "Ranchi",
  landAcres: 2,
  season: "kharif",
  water: "limited",
  budgetPerAcre: 20000,
  riskAppetite: "medium",
  soil: estimateSoil("Jharkhand"),
  climate: estimateClimate("Jharkhand", "Ranchi", "kharif"),
  language: "en",
  soilSource: "estimated",
  climateSource: "auto",
};

const inr = (n: number): string =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(n));

export default function App() {
  const [profile, setProfile] = useState<FarmerProfile>(() => {
    const saved = prefs.get<FarmerProfile | null>("profile", null);
    return saved ? { ...DEFAULT_PROFILE, ...saved } : DEFAULT_PROFILE;
  });
  const [language, setLanguage] = useState<Language>(() => prefs.get<Language>("language", "en"));
  const [theme, setTheme] = useState<"dark" | "light">(() => prefs.get<"dark" | "light">("theme", "dark"));
  const [view, setView] = useState<View>("field");
  const [result, setResult] = useState<RecommendationResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<string, number>>(() =>
    prefs.get<Record<string, number>>("prices", {}),
  );
  const [health, setHealth] = useState<{ db: boolean; dbConfigured: boolean; groqConfigured: boolean } | null>(null);
  const [records, setRecords] = useState<{
    outcomes: { id: string; crop: string; notes: string; createdAt: string }[];
    bias: Record<string, { observations: number; avgYield: number }>;
  } | null>(null);

  const d = useMemo(() => t(language), [language]);

  useEffect(() => {
    prefs.set("profile", profile);
  }, [profile]);
  useEffect(() => {
    prefs.set("language", language);
    setProfile((p) => ({ ...p, language }));
  }, [language]);
  useEffect(() => {
    prefs.set("theme", theme);
    const root = document.documentElement;
    // Suppress transitions during the flip so the switch snaps instead of smearing.
    root.classList.add("theme-switching");
    root.setAttribute("data-theme", theme);
    void root.offsetHeight;
    root.classList.remove("theme-switching");
  }, [theme]);
  useEffect(() => {
    prefs.set("prices", overrides);
  }, [overrides]);

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(null));
    deviceKey();
  }, []);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast((current) => (current === message ? null : current)), 4200);
  }, []);

  const analyse = async (save = false) => {
    setBusy(true);
    try {
      const res = await api.recommend(profile, { save, priceOverrides: overrides });
      setResult(res);
      setView("result");
      if (save) notify(d.saved);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not run the model");
    } finally {
      setBusy(false);
    }
  };

  const saveCurrent = async () => {
    if (!result) return;
    setBusy(true);
    try {
      const res = await api.recommend(profile, { save: true, priceOverrides: overrides });
      setResult(res);
      notify(res.saved ? d.saved : "Server could not persist — database is not configured.");
    } catch (error) {
      notify(error instanceof Error ? error.message : d.saveFailed);
    } finally {
      setBusy(false);
    }
  };

  const recordOutcome = async (payload: Parameters<typeof api.recordOutcome>[0]) => {
    await api.recordOutcome(payload);
    const fresh = await api.outcomes();
    setRecords(fresh);
  };

  const loadRecords = async () => {
    try {
      setRecords(await api.outcomes());
    } catch {
      notify("Could not load records");
    }
  };

  const focusedCrop = result?.top[0]?.crop ?? null;
  const overridableCrops = useMemo(() => {
    const inPlay = new Set<string>([...(result?.top ?? []).map((r) => r.crop)]);
    return ALL_CROPS.filter((c) => inPlay.has(c) || overrides[c] !== undefined);
  }, [result, overrides]);

  return (
    <div className="app">
      <header className="topbar">
        <div className="shell topbar__inner">
          <a className="brand" href="#top" onClick={(e) => { e.preventDefault(); setView("field"); }}>
            <span className="brand__mark" aria-hidden="true">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 21c0-6 3-10 8-12-1 7-4 10-8 12Z" />
                <path d="M12 21C12 14 9 10 4 8c1 7 4 10 8 13Z" />
              </svg>
            </span>
            <span>
              Beej
              <small>{d.tagline}</small>
            </span>
          </a>

          <div className="topbar__spacer" />

          <div className="topbar__tools">
            <label className="sr-only" htmlFor="lang">
              {d.language}
            </label>
            <select
              id="lang"
              className="select"
              style={{ width: "auto", minHeight: 38 }}
              value={language}
              onChange={(e) => setLanguage(e.target.value as Language)}
            >
              <option value="en">English</option>
              <option value="hi">हिन्दी</option>
              <option value="ta">தமிழ்</option>
            </select>
            <Button
              variant="ghost"
              className="btn--icon"
              aria-label={`${d.theme}: ${theme}`}
              title={`${d.theme}: ${theme}`}
              onClick={() => setTheme((v) => (v === "dark" ? "light" : "dark"))}
            >
              {theme === "dark" ? "☾" : "☀"}
            </Button>
          </div>
        </div>
      </header>

      <main className="shell layout" id="top">
        <div>
          <div className="steps" style={{ marginBottom: 20 }}>
            {(
              [
                ["field", `1. ${d.field}`],
                ["result", `2. ${d.result}`],
                ["advisor", `3. ${d.advisor}`],
              ] as [View, string][]
            ).map(([id, labelText]) => (
              <button
                key={id}
                type="button"
                className="step"
                aria-current={view === id}
                onClick={() => {
                  if (id !== "field" && !result) {
                    notify("Run the ranking first.");
                    return;
                  }
                  setView(id);
                }}
              >
                {labelText}
              </button>
            ))}
          </div>

          {view === "field" ? (
            <ProfileForm profile={profile} onChange={setProfile} onSubmit={() => void analyse(false)} busy={busy} d={d} />
          ) : null}

          {view === "result" && result ? (
            <Results
              result={result}
              profile={profile}
              d={d}
              onRecordOutcome={recordOutcome}
              onFeedback={notify}
            />
          ) : null}

          {view === "advisor" && result ? (
            <Advisor profile={profile} language={language} d={d} crop={focusedCrop} onToast={notify} />
          ) : null}
        </div>

        <aside className="rail">
          <section className="card card--quiet">
            <div className="card__eyebrow">{d.result}</div>
            <h3 style={{ marginTop: 4 }}>
              {result ? result.top[0]?.displayName : "Nothing ranked yet"}
            </h3>
            {result ? (
              <>
                <div className="row" style={{ marginTop: 10, gap: 8 }}>
                  <Chip tone="accent">{result.top[0]?.match.toFixed(0)}% {d.matchScore}</Chip>
                  <Chip>{result.top[0]?.confidence}% {d.confidence}</Chip>
                </div>
                <hr className="divider" />
                <div className="kv">
                  <div className="kv__row">
                    <span className="kv__k">{d.netMargin}</span>
                    <span className="kv__v">₹{inr(result.top[0]?.economics.netMargin ?? 0)}</span>
                  </div>
                  <div className="kv__row">
                    <span className="kv__k">{d.landAcres}</span>
                    <span className="kv__v">{profile.landAcres}</span>
                  </div>
                </div>
                <div className="stack" style={{ marginTop: 16 }}>
                  <Button variant="primary" block onClick={() => setView("advisor")}>
                    {d.advisor}
                  </Button>
                  <Button block onClick={() => void saveCurrent()} busy={busy}>
                    {d.saveThis}
                  </Button>
                </div>
              </>
            ) : (
              <p className="small muted" style={{ marginTop: 8 }}>
                Fill the field form and rank your crops.
              </p>
            )}
          </section>

          <section className="card card--quiet">
            <div className="card__eyebrow">{d.dataQuality}</div>
            <p className="small" style={{ marginTop: 8 }}>
              {result?.diagnostics.note ?? "Run the model to see how trustworthy today's inputs are."}
            </p>
            {result ? (
              <p className="tiny faint" style={{ marginTop: 8 }}>
                {d.engineLine} {result.engine.algorithm}, trained on{" "}
                {result.engine.trainedOn.toLocaleString("en-IN")} records across {result.engine.classes} crops.
                Engine v{result.engine.version}.
              </p>
            ) : null}
            {health ? (
              <div className="row" style={{ marginTop: 12, gap: 6 }}>
                <Chip tone={health.groqConfigured ? "accent" : "danger"}>
                  Groq {health.groqConfigured ? "ready" : "missing key"}
                </Chip>
                <Chip tone={health.db ? "accent" : "warn"}>
                  Neon {health.db ? "connected" : "not connected"}
                </Chip>
              </div>
            ) : null}
          </section>

          {result ? (
            <section className="card card--quiet">
              <div className="card__eyebrow">{d.settings}</div>
              <p className="small muted" style={{ marginTop: 8, marginBottom: 12 }}>
                {d.baselinePrices}. Put in today's rate and every margin recalculates.
              </p>
              <div className="stack">
                {overridableCrops.map((crop) => (
                  <Field key={crop} label={CROP_INFO[crop]!.displayName} htmlFor={`price-${crop}`}>
                    <input
                      id={`price-${crop}`}
                      className="input"
                      type="number"
                      inputMode="decimal"
                      placeholder={String(CROP_INFO[crop]!.pricePerQuintal)}
                      value={overrides[crop] ?? ""}
                      onChange={(e) => {
                        const value = Number(e.target.value);
                        setOverrides((prev) => {
                          const next = { ...prev };
                          if (!e.target.value || !Number.isFinite(value) || value <= 0) {
                            delete next[crop];
                          } else {
                            next[crop] = value;
                          }
                          return next;
                        });
                      }}
                    />
                  </Field>
                ))}
              </div>
              <div className="row" style={{ marginTop: 12 }}>
                <Button size="sm" variant="ghost" onClick={() => void analyse(false)} busy={busy}>
                  Recalculate
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setOverrides({})}>
                  Reset prices
                </Button>
              </div>
            </section>
          ) : null}

          <section className="card card--quiet">
            <div className="row row--between">
              <div className="card__eyebrow">{d.history}</div>
              <Button size="sm" variant="ghost" onClick={() => void loadRecords()}>
                Load
              </Button>
            </div>
            {records ? (
              records.outcomes.length ? (
                <>
                  <div className="stack" style={{ marginTop: 10 }}>
                    {records.outcomes.slice(0, 5).map((o) => (
                      <div key={o.id} className="kv__row">
                        <span className="kv__k">{CROP_INFO[o.crop]?.displayName ?? o.crop}</span>
                        <span className="tiny faint mono">{o.createdAt.slice(0, 10)}</span>
                      </div>
                    ))}
                  </div>
                  <hr className="divider" />
                  <p className="tiny muted">
                    Beej now weighs your own harvests above the model's estimate for{" "}
                    {Object.keys(records.bias).length} crop(s).
                  </p>
                </>
              ) : (
                <p className="small muted" style={{ marginTop: 8 }}>
                  No outcomes recorded yet. Recording one is what makes the advice personal.
                </p>
              )
            ) : (
              <p className="tiny faint" style={{ marginTop: 8 }}>
                {d.dbNote}
              </p>
            )}
          </section>

          <Notice tone="warn">{d.disclaimer}</Notice>
        </aside>
      </main>

      <footer className="foot">
        <div className="shell">
          Beej · prototype for SIH 2025 problem SIH25030 (Govt. of Jharkhand). Suitability model trained
          on a public crop-recommendation dataset; language layer by Groq ({result ? "gpt-oss-120b" : "gpt-oss-120b"});
          persistence on Neon Postgres. Not affiliated with AICTE or the Ministry of Education.
        </div>
      </footer>

      {toast ? (
        <div className="toast">
          <div className="toast__body" role="status">
            {toast}
          </div>
        </div>
      ) : null}
    </div>
  );
}
