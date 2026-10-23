# Beej — pitch deck content

Copy-ready slide text for the SIH 2025 submission (problem statement SIH25030, Govt. of Jharkhand).
Every number here is traceable to the code or to a test in this repository.

---

## Title

**Beej — From Soil Test to Sowing Decision**

Tagline options, in order of preference:

1. *Agronomy you can argue with.*
2. *A crop recommendation that shows its work.*
3. *Explainable crop planning for the smallholder.*

Subtitle for the title slide:
> A deterministic crop-suitability engine that turns a soil card, a season and a budget into a
> ranked, costed, explainable plan — in the farmer's own language and voice.

---

## Problem statement

**Short version (say this):**

> A smallholder in Jharkhand has four numbers off a soil health card, one season, two acres and a
> limited budget. What they do not have is a defensible answer to "which crop should I sow, and why
> not the one I always sow?" Today that answer comes from a fertiliser dealer, a neighbour, or a
> generic app that names a crop and refuses to explain itself.

**Expanded problem statement (slide body):**

- Crop choice is the highest-leverage decision a smallholder makes, and it is made once per season
  with no room for a retry.
- The inputs already exist: soil health cards carry N, P, K and pH; the season carries rainfall and
  temperature; the household carries a budget, a land size and a water source.
- What is missing is **integration and accountability**. The data sits in four disconnected places,
  and the advice that comes back is either a single crop name with no reasoning, or a wall of
  generic agronomy that ignores the farmer's actual constraints.
- The cost of a wrong choice is not a bad recommendation — it is a lost season: wasted seed, wasted
  irrigation, and a loan that has to be repaid from a harvest that was never going to work.

**Why existing solutions do not close this gap**

| Existing approach | What it does | Where it breaks |
| --- | --- | --- |
| Government portals and package-of-practices PDFs | State-level crop and input guidance | Not personalised to the field, not costed for the household, not conversational |
| Fertiliser shop / dealer advice | Fast, local, trusted | Conflicted by what is in stock; nutrient-led, not crop-led |
| Generic ML crop-recommendation demos | Train a classifier on the public crop dataset, print the top label | Report 99% accuracy on a toy dataset, ignore season/water/budget, and cannot explain a single prediction |
| LLM chat assistants | Fluent answers in any language | Hallucinate prices, dosages and schemes; no arithmetic guarantee; no audit trail |
| Weather and mandi apps | Rainfall and price feeds | Tell you the conditions, not what to sow given them |

The gap is not "more data" or "a bigger model". It is **a decision that is personalised, costed,
and explainable — with the language model kept away from the agronomy.**

---

## How Beej overcomes the existing solutions

Six concrete differences, each one visible in the running product:

**1. The model is not asked to be clever; it is asked to be accountable.**
Beej trains Gaussian Naive Bayes over 2,200 rows and 22 crops, then uses the learned per-crop
mean/variance as each crop's **ideal envelope**. A recommendation is a weighted per-feature fit,
so every point of the score has an owner. The classifier never speaks; the engine computes.

**2. Constraints are first-class, not post-processing.**
Season, water security, regional track record and budget each apply a visible multiplier. The UI
shows both the raw model score and the reduced score, so "the model liked this, but you cannot
afford it" is a statement the app can make and prove. A generic classifier has no way to express
this at all.

**3. Every recommendation is attributable by construction.**
Because the score is a weighted sum of independent per-feature terms, Beej can say *"rainfall at
1,100 mm is 2.1σ above what maize wants"* without a second model, a SHAP approximation, or an LLM
guess. Attribution is the arithmetic, not a story told about the arithmetic.

**4. The LLM is a language layer with a hard fence around it.**
Groq's model receives a factual brief generated from the engine output and seven hard rules:
never invent or contradict a number, never invent a mandi price or dosage, never suggest fighting
the climate, always answer in the requested language, never claim to be an official source. If the
engine did not compute it, the advisor says the data is missing. This is the difference between an
assistant that sounds right and one that cannot quietly be wrong about arithmetic.

**5. The advice is economic, in rupees, per acre and per season.**
Cost, modelled yield, net margin, ROI, and break-even price per quintal — all scaled to the
farmer's actual holding. The farmer can override any baseline price with today's mandi rate and
every margin recalculates. Advice that ignores the budget is not advice.

**6. It answers the question farmers actually ask: "why not my crop?"**
Pick the crop you were going to sow and Beej returns the binding constraint, the gap to the
winner, whether that constraint is **actionable**, and what the score would become if it were
fixed. It distinguishes a nutrient deficiency you can buy out from an excess you cannot, and from
a climate, calendar or cash limit where the right answer is to change crop, not to spend.

**And it closes the loop.** The farmer records what the season actually yielded and what it sold
for. Those outcomes are injected into the advisor's context as first-hand evidence, weighted above
the model's estimate — the system gets more local every season it is used.

---

## Novelty

State it as four technical claims, not adjectives:

1. **Explainable-by-construction scoring.** A Gaussian Naive Bayes factorisation is used as a
   per-crop envelope model, then recombined with agronomic weights and explicit constraint
   multipliers. Because the factorisation is additive in log-likelihood, per-feature attribution
   is exact and free — no surrogate explainer, no LLM narration of the maths.
2. **Unit reconciliation as a first-class problem.** The public dataset expresses rainfall on a
   20–299 index, not IMD millimetres. Beej calibrates millimetres onto that index, inverts the
   mapping for display, and scores rainfall on an **agronomic tolerance plateau** (full fit inside
   the crop's band, linear falloff to a floor) instead of a raw Gaussian. This was measured, not
   assumed: the naive version let a 16× swing in rainfall move rice by 2.5 points and maize by
   zero. After the fix, a dry season and a deluge produce a genuine top-1 flip between maize and
   paddy — locked in by tests.
3. **Grounding contract between the engine and the LLM.** The model is given a pre-computed brief
   and forbidden from generating agronomy; it phrases, translates and transcribes only. The
   numbers a farmer hears are the numbers the engine proved.
4. **Counterfactual "why not" with actionability typing.** The binding constraint is labelled
   soil / water / climate / season / budget / region, and only a *deficiency* is marked
   actionable. An above-ideal nutrient is reported as a crop-choice signal, never as "add more
   fertiliser" — a failure mode that is common, expensive, and actively harmful.

Supporting novelty: fully vernacular with a voice path (Hindi and Tamil in Devanagari/Tamil
script, Whisper transcription, spoken replies); honest data-quality signalling (an estimated soil
value lowers confidence and says so); anonymous device-scoped persistence so the product does not
pretend to have accounts it does not have; and a single edge-deployed Worker that serves both the
app and the API, so it works on a low-end phone with no install.

---

## Full flow

### Farmer flow (what the demo shows)

```
1. FIELD        State → district → season → water source → land → budget → risk appetite
                Soil N/P/K/pH (lab, or a state-typical estimate) 
                Climate temperature/humidity/rainfall (auto-filled per district-season, editable)
                Optional: the crop I was going to sow
                        ↓  POST /api/recommend
2. RANKING      Top 3 + 5 runners-up, each with: match score, confidence, net margin in ₹,
                expected yield, cost per acre, season, duration, regional fit
                → per-feature attribution bars (N, P, K, temp, humidity, pH, rainfall)
                → blockers ranked by fit, each with a signed z-score
                → constraint notices: out of season / water shortfall / weak region / over budget
                → "Why not <my crop>?" card: binding limit, gap, actionable?, score if fixed
                → record the outcome: realised yield, realised price, notes
                        ↓
3. ADVISOR      Chat grounded on the same computed ranking, in en / hi / ta
                Voice in: hold to record → Whisper → text
                Voice out: server voice (English) or device voice (Hindi/Tamil)
                Season plan: land prep → sowing → basal fertiliser → irrigation + weeding →
                top-dress N → scouting → critical water stage → pre-harvest → harvest & sell,
                with day offsets and a rupee cost per stage
```

### System flow (architecture slide)

```
Browser (React + Vite, no install)
   │  JSON over HTTPS, same origin
   ▼
Cloudflare Worker  ── serves the static bundle via env.ASSETS
   │
   ├── /api/recommend   → shared/engine.ts  (deterministic, no network)
   ├── /api/advice      → engine brief → Groq chat (grounded, fenced)
   ├── /api/plan        → buildSeasonPlan → Groq chat (narrates, does not invent steps)
   ├── /api/transcribe  → Groq Whisper
   ├── /api/speak       → Groq TTS (English) | client-voice fallback
   ├── /api/outcomes    → Neon Postgres (record + read back)
   ├── /api/farms       → Neon Postgres
   └── /api/health      → db + key readiness
                        │
                        ▼
              Neon serverless Postgres over HTTP
              farms · recommendations · outcomes
              (device-key scoped, parameterised SQL)
```

**Key architectural rule:** the ranking path never touches the network. `/api/recommend` is pure
computation, so the core product still answers when the LLM is down, rate-limited, or out of
budget. Degradation is graceful and explicit, not silent.

---

## Features

| # | Feature | What the farmer gets |
| --- | --- | --- |
| 1 | Personalised ranking | 22 crops scored against this field, this season, this budget |
| 2 | Explainable score | Per-feature fit + signed z-score + a plain-language sentence per factor |
| 3 | Constraint transparency | Season, water, region and budget penalties shown as named, costed objections |
| 4 | Water-aware ranking | Crop irrigation demand vs the farmer's actual supply, with the mm irrigation gap |
| 5 | Full economics | Cost/acre, modelled yield, net margin, ROI, break-even price, per season total |
| 6 | Price override | Drop in today's mandi rate; every margin recalculates |
| 7 | "Why not my crop?" | Binding constraint, gap to winner, actionable or structural, score if fixed |
| 8 | Confidence + data quality | Confidence reflects margin *and* whether the soil was lab-tested or estimated |
| 9 | Season plan | Nine stages with day offsets, from land prep to sale, with rupee costs |
| 10 | Grounded advisor | Chat that can only phrase what the engine computed; refuses to invent prices |
| 11 | Vernacular | English, Hindi, Tamil — UI, crop names, advice, and plan |
| 12 | Voice in / voice out | Speak the question, hear the answer; device voice fallback where needed |
| 13 | Outcome feedback | Record realised yield and price; own results outweigh the model next season |
| 14 | Saved recommendations | Persisted per device, no account, no password, no personal data |
| 15 | Honest failure | Explicit messages for offline, 503, missing DB or missing key — never a fake answer |

---

## Evidence slide (use real numbers only)

- **25/25** unit tests pass (`vitest run`, exit 0), covering unit calibration, dry-vs-wet ranking,
  constraint direction, why-not actionability, and season-plan ordering.
- **35/35** end-to-end API checks pass against the running stack, including preflight, foreign-origin
  rejection, save-and-read-back, and health reporting.
- **22 crops · 2,200 training rows · 7 features · engine v1.2.0.**
- Rainfall fix, measured before vs after: a 16× swing in seasonal rainfall previously moved rice by
  **2.5 points** and maize by **0**; now a dry season and a deluge produce a **top-1 flip** between
  maize and paddy.
- Deployed and verified live: assets serve with correct content types, `/api/health` reports the
  database connected, a ranking POST persists to Postgres and returns an id, and CORS preflight
  returns 204 with the right headers while a foreign-origin mutation is rejected with 403.

**Stated limitations (say these before a judge does):** the dataset is a coarse public
crop-recommendation set, so yields and costs are planning baselines rather than local trials; the
district climate table is indicative, not a live IMD feed; English server TTS requires the Groq
org to accept model terms, otherwise the app falls back to the device voice; and the engine is
validated by unit tests and measured behaviour, not by a multi-season field trial.

---

# Slide-by-slide deck contents

Fifteen slides, roughly ten minutes with a live demo. Each slide lists what goes **on screen** and
what to **say**.

### Slide 1 — Title
On screen: *Beej — From Soil Test to Sowing Decision.* Subtitle: explainable crop planning for the
smallholder. Team name, institution, SIH 2025 · SIH25030 · Govt. of Jharkhand.
Say: "Beej is the Hindi and Bengali word for seed. We built the decision that happens before the
seed goes in the ground."

### Slide 2 — The decision
On screen: one line — *Four soil numbers, one season, two acres, one shot.* Three small facts:
crop choice is made once per season; it is made with incomplete, disconnected data; the cost of
being wrong is a whole season.
Say: the framing sentence from the problem statement. Land the emotional cost, not the technology.

### Slide 3 — Why today's answers fail
On screen: the comparison table (portals / dealer / ML demo / LLM chat / weather app) with one
short "where it breaks" per row.
Say: "Every one of these gives an answer. None of them gives an answer you can argue with."

### Slide 4 — What Beej is
On screen: the three-step strip — **Field → Ranking → Advisor** — with one line under each.
Say: one sentence per step. Do not explain the model yet.

### Slide 5 — Live demo, part 1: the field
On screen: the running app. Change state to Jharkhand → Ranchi, kharif, limited water, 2 acres,
₹20,000 budget. Show that climate auto-fills and the soil estimate is labelled as an estimate.
Say: point at the "estimated, not tested" note — the app is honest about weak inputs before it
gives any advice.

### Slide 6 — Live demo, part 2: the ranking
On screen: the top-3 cards, then scroll to the attribution bars and the constraint notices.
Say: "This score is the sum of these seven conditions, and each bar is that condition's own
contribution. The card below shows a lower score than the raw model score — that difference is a
named constraint, and both numbers stay visible so you can see exactly what it cost."

### Slide 7 — Live demo, part 3: "why not my crop?"
On screen: set the preferred crop to the farmer's usual crop, re-rank, show the why-not card.
Say: "It does not just tell you what to sow. It tells you what is stopping the crop you wanted,
whether money can fix it, and what the score would be if it were fixed. For a crop that prefers
little potassium, it says your potassium is already above its ideal — so the fix is a different
crop, not more potash."

### Slide 8 — Live demo, part 4: the advisor and the plan
On screen: ask a question in Hindi, show the answer; hit read-aloud; load the season plan.
Say: "Same numbers, same reasoning, in the farmer's language. The model here is not allowed to
invent a price or a dosage — it is phrasing a brief the engine already computed."

### Slide 9 — How the engine works
On screen: the pipeline — dataset → Gaussian Naive Bayes per-crop mean/variance → weighted
per-feature fit → constraint multipliers → ranked, attributed result.
Say: the one-sentence version of novelty #1, then the "not a black box" line: attribution is the
arithmetic, not an explanation added afterwards.

### Slide 10 — The water bug we found and fixed
On screen: the before/after table of rainfall vs rice/maize scores, and the sentence *a 16× swing
in rainfall moved rice by 2.5 points.*
Say: the most credible slide in the deck. We measured the model, found the water signal had
collapsed onto a floor, diagnosed the unit mismatch (dataset index vs IMD millimetres), replaced
the raw Gaussian with an agronomic tolerance band, and locked the fix with tests. Dry season now
picks maize; a deluge picks paddy.

### Slide 11 — Novelty
On screen: the four claims, one line each — explainable by construction; unit reconciliation;
grounding contract with the LLM; actionability-typed counterfactuals.
Say: do not read the slide. Pick the one claim that matters to this audience and expand it.

### Slide 12 — Architecture
On screen: the system diagram. Highlight that `/api/recommend` has no network dependency.
Say: "The ranking still works when the LLM is down. That is a design requirement, not a fallback
we bolted on."

### Slide 13 — Validation
On screen: 25/25 tests · 35/35 end-to-end checks · live deployment verified · limitations stated.
Say: read the limitations out loud. Judges trust the team that names its own weak points.

### Slide 14 — Impact and scale
On screen: four boxes — **Better decision** (right crop for the field), **Better margin** (costed
per acre and per season), **Less risk** (water, season and budget objections surfaced before
sowing), **Inclusion** (vernacular, voice, no install, no account).
Say: the scaling path — swap the district climate table for a live IMD/agri-API feed, add
district-level mandi prices, add more languages, and let recorded outcomes tune the regional
weights. None of it changes the engine contract.

### Slide 15 — Close
On screen: *Agronomy you can argue with.* Repo / live URL / QR code.
Say: "Every farmer deserves an answer they can question. That is what we built."

---

## Appendix — likely questions and honest answers

**"Your dataset only has 22 crops and 2,200 rows. Is this real?"**
No, and we do not claim it is. It is a public agronomic dataset used as a prior. The value is in
the architecture: replace the class statistics with district trial data and the engine, the
attribution, the constraints and the UI all keep working unchanged.

**"Why Naive Bayes? Isn't it weak?"**
Because the requirement is attribution, not a leaderboard. Naive Bayes factorises into independent
per-feature terms, which is exactly the property that makes "your rainfall is 2.1σ off" a fact
rather than an approximation. Accuracy on a toy dataset was never the goal.

**"What stops the LLM from making things up?"**
A factual brief generated from engine output, seven hard rules in the system prompt, no tools, no
price lookup, and a refusal path when a number is absent. The LLM never computes a score.

**"What if there is no internet?"**
The ranking is client-independent but server-computed; the deploy target is an edge Worker, so the
API is co-located with the user. Offline support would require moving the engine into the client
bundle — the engine is already platform-neutral TypeScript, so that is a packaging change, not a
rewrite. Be honest that it is not implemented today.

**"How is this different from e-Kisan / state advisories?"**
Those are broadcast and state-level. Beej is field-level, costed in rupees, and answers "why not
the crop I wanted" — the question a broadcast advisory structurally cannot answer.

**"Who pays for it?"**
Not answered by the prototype. The plausible paths are institutional licensing to state
agriculture departments, or a freemium input-retailer partnership with the conflict-of-interest
problem made explicit. Say that the prototype deliberately does not monetise advice.
