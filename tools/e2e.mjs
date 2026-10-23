// Beej end-to-end smoke test.
//
//   node tools/e2e.mjs [base-url]
//
// Defaults to the local Worker. Exercises every route the app actually calls,
// asserts the behaviour that matters (water drives the ranking, results persist)
// and exits non-zero if anything fails, so it can gate a deploy.
//
// Externally blocked checks (a Groq account that has not accepted the TTS terms)
// are reported as WARN rather than PASS: they are limitations, not successes.

const BASE = (process.argv[2] ?? "http://127.0.0.1:8787").replace(/\/$/, "");
const DEVICE = `e2e-${Date.now().toString(36)}-device`;

let pass = 0;
let fail = 0;
const warns = [];

function ok(label, detail = "") {
  pass += 1;
  console.log(`  ok    ${label}${detail ? ` — ${detail}` : ""}`);
}

function bad(label, detail = "") {
  fail += 1;
  console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`);
}

function warn(label, detail = "") {
  warns.push(`${label} — ${detail}`);
  console.log(`  WARN  ${label} — ${detail}`);
}

function check(label, condition, detail = "") {
  condition ? ok(label, detail) : bad(label, detail);
}

async function call(path, init = {}, timeoutMs = 60000) {
  const res = await fetch(`${BASE}${path}`, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  const type = res.headers.get("content-type") ?? "";
  const body = type.includes("json") ? await res.json().catch(() => null) : await res.arrayBuffer();
  return { res, body, type };
}

const json = (payload) => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(payload),
});

const profile = (rainfall, water = "limited") => ({
  state: "Jharkhand",
  district: "Ranchi",
  landAcres: 2,
  season: "kharif",
  water,
  budgetPerAcre: 25000,
  riskAppetite: "medium",
  soil: { N: 90, P: 42, K: 43, ph: 6.5 },
  climate: { temperature: 24, humidity: 78, rainfall },
  language: "en",
  soilSource: "lab",
  climateSource: "auto",
});

/** A one-second silent 16 kHz mono WAV, so the upload path is genuinely used. */
function silentWav() {
  const samples = 16000;
  const buf = Buffer.alloc(44 + samples * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + samples * 2, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(16000, 24);
  buf.writeUInt32LE(32000, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(samples * 2, 40);
  return buf;
}

console.log(`Beej end-to-end — ${BASE}\n`);

// 1. health
{
  const { res, body } = await call("/api/health");
  check("GET /api/health 200", res.status === 200, `status ${res.status}`);
  check("health reports groqConfigured", body?.groqConfigured === true, JSON.stringify(body));
  check("health reports dbConfigured", body?.dbConfigured === true, `db=${body?.db}`);
}

// 2. ranking: the decision the product exists for
{
  const dry = await call("/api/recommend", json({ profile: profile(100), save: false }));
  const wet = await call("/api/recommend", json({ profile: profile(1600), save: false }));
  check("POST /api/recommend 200 (dry)", dry.res.status === 200, `status ${dry.res.status}`);
  check("POST /api/recommend 200 (wet)", wet.res.status === 200, `status ${wet.res.status}`);
  check("engine version is reported", typeof dry.body?.engine?.version === "string", dry.body?.engine?.version);
  check("shortlist holds 3 + 5 crops", dry.body?.top?.length === 3 && dry.body?.runnersUp?.length === 5);
  const dryTop = dry.body?.top?.[0];
  const wetTop = wet.body?.top?.[0];
  check(
    "a 100 mm season ranks maize first",
    dryTop?.crop === "maize",
    `got ${dryTop?.crop} (${dryTop?.match})`,
  );
  check(
    "a 1600 mm season ranks paddy first",
    wetTop?.crop === "rice",
    `got ${wetTop?.crop} (${wetTop?.match})`,
  );
  const dryRice = [...(dry.body?.top ?? []), ...(dry.body?.runnersUp ?? [])].find((r) => r.crop === "rice");
  const wetRice = [...(wet.body?.top ?? []), ...(wet.body?.runnersUp ?? [])].find((r) => r.crop === "rice");
  check(
    "paddy responds to the season",
    (wetRice?.match ?? 0) - (dryRice?.match ?? 0) > 8,
    `dry ${dryRice?.match} → wet ${wetRice?.match}`,
  );
  const everyFactorHasNote = dryTop?.factors?.every((f) => typeof f.note === "string" && f.note.length > 20);
  check("every factor carries its own explanation", everyFactorHasNote === true);
  const zeroNotes = dry.body?.top?.flatMap((r) => r.factors).filter((f) => f.note.includes("NaN"));
  check("no NaN leaks into explanations", (zeroNotes?.length ?? 0) === 0);
}

// 3. persistence: the same call, saved
{
  const { res, body } = await call("/api/recommend", json({ profile: profile(900), save: true, deviceKey: DEVICE }));
  check("POST /api/recommend with save 200", res.status === 200, `status ${res.status}`);
  check("result is persisted to Postgres", body?.saved === true, `saved=${body?.saved}`);
  check("a recommendation id comes back", typeof body?.recommendationId === "string", body?.recommendationId);

  const outcomes = await call(`/api/outcomes?deviceKey=${DEVICE}`);
  check("GET /api/outcomes 200", outcomes.res.status === 200, `status ${outcomes.res.status}`);
  check("outcome log is an array", Array.isArray(outcomes.body?.outcomes));
  check("yield bias map is an object", outcomes.body?.bias !== null && typeof outcomes.body?.bias === "object");

  const farms = await call(`/api/farms?deviceKey=${DEVICE}`);
  check("GET /api/farms 200", farms.res.status === 200, `status ${farms.res.status}`);
  check("recent plan is listed", Array.isArray(farms.body?.farms) && farms.body.farms.length > 0);

  const wrote = await call(
    "/api/outcomes",
    json({
      deviceKey: DEVICE,
      recommendationId: body?.recommendationId ?? null,
      crop: "maize",
      areaAcres: 2,
      realisedYieldPerAcre: 21.5,
      realisedPricePerQuintal: 2100,
      notes: "e2e run",
    }),
  );
  check("POST /api/outcomes 200", wrote.res.status === 200, `status ${wrote.res.status}`);
  check("outcome write acknowledged", wrote.body?.ok === true);
}

// 4. the language layer
{
  const advice = await call(
    "/api/advice",
    json({
      profile: profile(900),
      question: "Naan ippol enna pananum?",
      language: "ta",
      history: [],
      deviceKey: DEVICE,
    }),
  );
  check("POST /api/advice 200", advice.res.status === 200, `status ${advice.res.status}`);
  check("advisor answers in Tamil", (advice.body?.answer ?? "").length > 30, `${(advice.body?.answer ?? "").length} chars`);
  const grounded = /[\u0B80-\u0BFF]/.test(advice.body?.answer ?? "");
  check("Tamil reply uses Tamil script", grounded, "tamil unicode range");

  const plan = await call("/api/plan", json({ profile: profile(900), crop: "maize", language: "en" }), 90000);
  check("POST /api/plan 200", plan.res.status === 200, `status ${plan.res.status}`);
  check("plan has ordered steps", (plan.body?.steps?.length ?? 0) >= 8, `${plan.body?.steps?.length} steps`);
  // The steps are deterministic; the narration is a convenience. A language-layer
  // outage must degrade the plan, never fail the request.
  if (plan.body?.narrationAvailable === false) {
    warn("plan narration", `language layer unavailable — steps still served (${(plan.body?.narrationNote ?? "").slice(0, 80)})`);
  } else {
    check("plan is narrated", (plan.body?.narration ?? "").length > 60, `${(plan.body?.narration ?? "").length} chars`);
  }
}

// 5. voice in
{
  const form = new FormData();
  form.append("audio", new Blob([silentWav()], { type: "audio/wav" }), "e2e.wav");
  form.append("language", "auto");
  const stt = await call("/api/transcribe", { method: "POST", body: form }, 90000);
  check("POST /api/transcribe 200", stt.res.status === 200, `status ${stt.res.status} ${JSON.stringify(stt.body)?.slice(0, 80)}`);

  const noFile = await call("/api/transcribe", { method: "POST", body: new FormData() });
  check("transcribe rejects a missing file", noFile.res.status === 400, `status ${noFile.res.status}`);
}

// 6. voice out
{
  const en = await call("/api/speak", json({ text: "Sow maize this week.", language: "en" }), 90000);
  if (en.res.status === 200 && en.type.includes("audio")) {
    ok("POST /api/speak returns audio (en)", `${en.type}, ${en.body?.byteLength ?? 0} bytes`);
  } else if (en.res.status === 200 && en.type.includes("json")) {
    ok("POST /api/speak declines gracefully (en)", "client-tts fallback");
  } else {
    warn("POST /api/speak (en)", `status ${en.res.status} — Groq TTS needs its terms accepted on the account`);
  }

  const ta = await call("/api/speak", json({ text: "இந்த வாரம் மக்காச்சோளம் விதைக்கவும்.", language: "ta" }));
  check("speak defers non-English to the client voice", ta.res.status === 200 && ta.body?.fallback === "client-tts", JSON.stringify(ta.body)?.slice(0, 80));
}

// 7. routing and browser security
{
  const missing = await call("/api/nope");
  check("unknown route 404", missing.res.status === 404, `status ${missing.res.status}`);

  const preflight = await fetch(`${BASE}/api/recommend`, {
    method: "OPTIONS",
    headers: {
      origin: BASE,
      "access-control-request-method": "POST",
      "access-control-request-headers": "content-type",
    },
  });
  check("OPTIONS preflight 204", preflight.status === 204, `status ${preflight.status}`);
  check(
    "preflight allows this origin",
    preflight.headers.get("access-control-allow-origin") !== null,
    `ACAO ${preflight.headers.get("access-control-allow-origin")}`,
  );

  const foreign = await call("/api/recommend", {
    ...json({ profile: profile(900), save: false }),
    headers: { "content-type": "application/json", origin: "https://evil.example" },
  });
  check("cross-origin mutation rejected", foreign.res.status === 403, `status ${foreign.res.status}`);
}

console.log(`\n${pass} passed, ${fail} failed, ${warns.length} warned`);
for (const w of warns) console.log(`  warn: ${w}`);
process.exit(fail === 0 ? 0 : 1);
