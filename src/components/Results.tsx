import { useMemo, useState, type CSSProperties } from "react";
import type { CropRecommendation, FarmerProfile } from "../../shared/types.ts";
import type { RecommendationResponse } from "../lib/api.ts";
import type { Dictionary } from "../lib/i18n.ts";
import { Button, Chip, Dial, Field, Meter, Notice, Stat } from "./ui.tsx";

const inr = (n: number): string =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(Math.round(n));

interface Props {
  result: RecommendationResponse;
  profile: FarmerProfile;
  d: Dictionary;
  onRecordOutcome: (payload: {
    recommendationId: string | null;
    crop: string;
    areaAcres: number | null;
    realisedYieldPerAcre: number | null;
    realisedPricePerQuintal: number | null;
    notes: string;
  }) => Promise<void>;
  onFeedback: (message: string) => void;
}

export function Results({ result, profile, d, onRecordOutcome, onFeedback }: Props) {
  const [focusIndex, setFocusIndex] = useState(0);
  const [outcomeOpen, setOutcomeOpen] = useState(false);
  const [yieldValue, setYieldValue] = useState("");
  const [priceValue, setPriceValue] = useState("");
  const [notes, setNotes] = useState("");
  const [savingOutcome, setSavingOutcome] = useState(false);

  const all = useMemo(() => [...result.top, ...result.runnersUp], [result]);
  const focused: CropRecommendation | undefined = all[focusIndex] ?? result.top[0];
  if (!focused) return null;

  const money = focused.economics;

  const submitOutcome = async () => {
    setSavingOutcome(true);
    try {
      await onRecordOutcome({
        recommendationId: result.recommendationId,
        crop: focused.crop,
        areaAcres: profile.landAcres,
        realisedYieldPerAcre: yieldValue ? Number(yieldValue) : null,
        realisedPricePerQuintal: priceValue ? Number(priceValue) : null,
        notes,
      });
      setOutcomeOpen(false);
      setNotes("");
      onFeedback("Recorded. Beej will weigh your own results above the model next time.");
    } catch (error) {
      onFeedback(error instanceof Error ? error.message : d.saveFailed);
    } finally {
      setSavingOutcome(false);
    }
  };

  return (
    <div>
      <article className="card rise" style={{ "--delay": "0ms" } as CSSProperties}>
        <div className="row row--between" style={{ marginBottom: 16 }}>
          <Chip tone="accent">Rank #{focused.rank}</Chip>
          <div className="row">
            <Chip>{focused.seasons.join(" / ")}</Chip>
            <Chip mono>{focused.durationDays}d</Chip>
            {focused.regional !== "high" ? (
              <Chip tone={focused.regional === "medium" ? "warn" : "danger"}>
                {focused.regional === "medium" ? "Regional fit: moderate" : "Regional fit: weak"}
              </Chip>
            ) : null}
          </div>
        </div>

        <div className="scoreband">
          <Dial pct={focused.match} value={focused.match.toFixed(0)} unit={d.matchScore} />
          <div className="grow" style={{ minWidth: 220, flex: 1 }}>
            <h2>{focused.displayName}</h2>
            <p className="muted small" style={{ marginTop: 4 }}>
              {focused.localName !== focused.displayName ? `${focused.localName} · ` : ""}
              {d.confidence} {focused.confidence}%
            </p>
            <div className="row" style={{ marginTop: 14, gap: 20 }}>
              <Stat value={`₹${inr(money.netMargin)}`} label={`${d.netMargin} · ${d.seasonTotal}`} />
              <Stat value={`${money.yieldPerAcre} q`} label={`${d.expectedYield} ${d.perAcre}`} />
              <Stat value={`₹${inr(money.costPerAcre)}`} label={`${d.cost} ${d.perAcre}`} />
            </div>
          </div>
        </div>

        {focused.constraints.length ? (
          <div style={{ marginTop: 18 }} className="stack">
            {focused.constraints.map((c) => (
              <Notice key={c.kind} tone={c.penalty < 0.7 ? "warn" : "neutral"}>
                <strong>{c.label}.</strong> {c.reason}
              </Notice>
            ))}
          </div>
        ) : (
          <div style={{ marginTop: 18 }}>
            <Notice tone="accent">
              No seasonal, water, regional or budget constraint is holding this crop back — the model
              score stands as it is.
            </Notice>
          </div>
        )}
      </article>

      <article className="card rise" style={{ "--delay": "60ms" } as CSSProperties}>
        <div className="card__head">
          <div className="grow">
            <div className="card__eyebrow">{d.whyThis}</div>
            <h3 className="card__title">Attribution, not a black box</h3>
            <p className="card__sub">
              Each bar is that one condition's own contribution to the score. Raw model score{" "}
              {focused.rawMatch}/100
              {focused.rawMatch !== focused.match
                ? `, reduced to ${focused.match} by the constraints above.`
                : "."}
            </p>
          </div>
        </div>
        <div className="stack">
          {focused.factors.map((f) => (
            <Meter
              key={f.feature}
              label={`${f.label} · ${Math.round(f.displayValue)}${f.unit ? ` ${f.unit}` : ""} vs ideal ${Math.round(f.displayIdeal)}`}
              value={f.fit * 100}
              verdict={f.verdict}
              valueText={`${Math.round(f.fit * 100)}% · z${f.z > 0 ? "+" : ""}${f.z}`}
            />
          ))}
        </div>

        {focused.blockers.length ? (
          <>
            <hr className="divider" />
            <h4 className="card__eyebrow" style={{ marginBottom: 10 }}>
              {d.blockersTitle}
            </h4>
            <div className="stack">
              {focused.blockers.map((b) => (
                <p key={b.feature} className="small muted">
                  {b.note}
                </p>
              ))}
            </div>
          </>
        ) : null}
      </article>

      {result.whyNot ? (
        <article className="card rise" style={{ "--delay": "120ms" } as CSSProperties}>
          <div className="card__head">
            <div className="grow">
              <div className="card__eyebrow">{d.whyNot}</div>
              <h3 className="card__title">{result.whyNot.displayName}</h3>
              <p className="card__sub">
                It scored {result.whyNot.match}/100 — {result.whyNot.gapToWinner} points behind the
                winner.
              </p>
            </div>
            <Chip tone={result.whyNot.actionable ? "warn" : "danger"}>
              {result.whyNot.actionable ? "Fixable with inputs" : "Not a quick fix"}
            </Chip>
          </div>
          <p className="small" style={{ marginBottom: 12 }}>
            {result.whyNot.headline}
          </p>
          <Notice tone={result.whyNot.actionable ? "accent" : "warn"}>
            {result.whyNot.fix}
            {result.whyNot.improvedMatchIfFixed > result.whyNot.match ? (
              <>
                {" "}
                Correcting it would lift the score from {result.whyNot.match} to{" "}
                <strong>{result.whyNot.improvedMatchIfFixed}</strong>.
              </>
            ) : null}
          </Notice>
        </article>
      ) : null}

      <article className="card rise" style={{ "--delay": "180ms" } as CSSProperties}>
        <div className="card__head">
          <div className="grow">
            <div className="card__eyebrow">{d.economics}</div>
            <h3 className="card__title">{focused.displayName} on {profile.landAcres} acre{profile.landAcres === 1 ? "" : "s"}</h3>
            <p className="card__sub">
              Yield is modelled at {money.yieldAtPctOfPotential}% of the crop's potential, given how well
              your field matched.
            </p>
          </div>
        </div>
        <div className="kv">
          <div className="kv__row">
            <span className="kv__k">{d.cost} ({d.perAcre} ₹{inr(money.costPerAcre)})</span>
            <span className="kv__v">₹{inr(money.costPerAcre * money.landAcres)}</span>
          </div>
          <div className="kv__row">
            <span className="kv__k">
              {d.expectedYield} · {money.yieldPerAcre} q × ₹{inr(money.pricePerQuintal)}
            </span>
            <span className="kv__v">₹{inr(money.grossRevenue)}</span>
          </div>
          <div className="kv__row">
            <span className="kv__k">{d.netMargin}</span>
            <span className={`kv__v ${money.netMargin >= 0 ? "kv__v--pos" : "kv__v--neg"}`}>
              ₹{inr(money.netMargin)}
            </span>
          </div>
          <div className="kv__row">
            <span className="kv__k">{d.roi}</span>
            <span className="kv__v">{money.roiPct}%</span>
          </div>
          <div className="kv__row">
            <span className="kv__k">{d.breakEven}</span>
            <span className="kv__v">₹{inr(money.breakEvenPricePerQuintal)}/q</span>
          </div>
        </div>
        <p className="tiny faint" style={{ marginTop: 12 }}>
          {money.priceIsOverride
            ? "Using your own price for this crop."
            : `${d.baselinePrices} — change it in ${d.settings}.`}
        </p>
      </article>

      <article className="card rise" style={{ "--delay": "240ms" } as CSSProperties}>
        <div className="card__head">
          <div className="grow">
            <div className="card__eyebrow">{d.runnersUp}</div>
            <h3 className="card__title">The rest of the shortlist</h3>
          </div>
        </div>
        <div className="stack">
          {all.map((rec, index) => (
            <button
              key={rec.crop}
              type="button"
              className="btn btn--ghost"
              style={{ justifyContent: "space-between", minHeight: 52 }}
              aria-pressed={index === focusIndex}
              onClick={() => setFocusIndex(index)}
            >
              <span className="row" style={{ gap: 10 }}>
                <Chip mono>#{rec.rank}</Chip>
                <span style={{ fontWeight: 570 }}>{rec.displayName}</span>
              </span>
              <span className="row" style={{ gap: 12 }}>
                <span className={`mono ${rec.economics.netMargin >= 0 ? "muted" : ""}`}>
                  ₹{inr(rec.economics.netMargin)}
                </span>
                <span className="mono" style={{ color: "var(--accent)" }}>
                  {rec.match.toFixed(0)}%
                </span>
              </span>
            </button>
          ))}
        </div>
      </article>

      <article className="card rise" style={{ "--delay": "300ms" } as CSSProperties}>
        <div className="row row--between">
          <div>
            <h3>{d.recordOutcome}</h3>
            <p className="card__sub">
              Your real numbers beat the model's estimate next season — this is the feedback loop.
            </p>
          </div>
          <Button variant="ghost" onClick={() => setOutcomeOpen((v) => !v)} aria-expanded={outcomeOpen}>
            {outcomeOpen ? "Close" : d.recordOutcome}
          </Button>
        </div>

        {outcomeOpen ? (
          <div className="grid-form" style={{ marginTop: 16 }}>
            <div className="grid-2">
              <Field label={`Actual yield (q ${d.perAcre})`} htmlFor="o-yield">
                <input
                  id="o-yield"
                  className="input"
                  type="number"
                  inputMode="decimal"
                  value={yieldValue}
                  onChange={(e) => setYieldValue(e.target.value)}
                />
              </Field>
              <Field label="Price actually received (₹/q)" htmlFor="o-price">
                <input
                  id="o-price"
                  className="input"
                  type="number"
                  inputMode="decimal"
                  value={priceValue}
                  onChange={(e) => setPriceValue(e.target.value)}
                />
              </Field>
            </div>
            <Field label="Notes" htmlFor="o-notes" hint="Pest attack? Rain failed? Labour cost?" >
              <input
                id="o-notes"
                className="input"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </Field>
            <div className="row row--between">
              <span className="tiny faint">
                {result.recommendationId
                  ? "Linked to this saved recommendation."
                  : "Saved standalone — tick Save to my records to link it."}
              </span>
              <Button variant="primary" busy={savingOutcome} onClick={submitOutcome}>
                Save outcome
              </Button>
            </div>
          </div>
        ) : null}
      </article>
    </div>
  );
}
