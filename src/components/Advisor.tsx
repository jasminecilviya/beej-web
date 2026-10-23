import { useEffect, useRef, useState } from "react";
import type { CropPlanStep, FarmerProfile, Language } from "../../shared/types.ts";
import { api, type ChatTurn } from "../lib/api.ts";
import type { Dictionary } from "../lib/i18n.ts";
import { Button, Chip, Notice } from "./ui.tsx";

interface Props {
  profile: FarmerProfile;
  language: Language;
  d: Dictionary;
  crop: string | null;
  onToast: (message: string) => void;
}

const SUGGESTIONS: Record<Language, string[]> = {
  en: [
    "Why this crop and not my usual one?",
    "What if the monsoon is 30% short?",
    "How do I cut the cost by a quarter?",
    "What should I do in the first two weeks?",
  ],
  hi: [
    "यह फ़सल क्यों, मेरी पुरानी क्यों नहीं?",
    "मानसून 30% कम रहा तो?",
    "लागत एक चौथाई कैसे घटाऊँ?",
    "पहले दो हफ़्ते में क्या करूँ?",
  ],
  ta: [
    "இந்தப் பயிர் ஏன், பழையது ஏன் இல்லை?",
    "பருவமழை 30% குறைந்தால்?",
    "செலவை கால் பங்கு குறைப்பது எப்படி?",
    "முதல் இரண்டு வாரங்களில் என்ன செய்ய வேண்டும்?",
  ],
};

export function Advisor({ profile, language, d, crop, onToast }: Props) {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [plan, setPlan] = useState<{
    crop: string;
    displayName: string;
    steps: CropPlanStep[];
    narration: string;
    narrationAvailable?: boolean;
  } | null>(null);
  const [planBusy, setPlanBusy] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const logRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [turns, busy]);

  const ask = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || busy) return;
    setError(null);
    const next: ChatTurn[] = [...turns, { role: "user", content: trimmed }];
    setTurns(next);
    setInput("");
    setBusy(true);
    try {
      const res = await api.advice(profile, trimmed, language, turns);
      setTurns([...next, { role: "assistant", content: res.answer }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach the advisor");
    } finally {
      setBusy(false);
    }
  };

  const toggleRecording = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunks, { type: "audio/webm" });
        if (blob.size < 1200) {
          onToast("Too short — hold the button and speak.");
          return;
        }
        setBusy(true);
        try {
          const out = await api.transcribe(blob, language);
          if (out.text) {
            setInput(out.text);
            onToast(`Heard: "${out.text.slice(0, 80)}"`);
          } else {
            onToast("Could not make out speech — try again closer to the mic.");
          }
        } catch (err) {
          onToast(err instanceof Error ? err.message : "Transcription failed");
        } finally {
          setBusy(false);
        }
      };
      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
    } catch {
      onToast("Microphone permission is needed for voice input.");
    }
  };

  const readAloud = async (text: string) => {
    try {
      const blob = await api.speak(text, language);
      if (blob) {
        const url = URL.createObjectURL(blob);
        const audio = audioRef.current ?? new Audio();
        audioRef.current = audio;
        audio.src = url;
        await audio.play();
        return;
      }
    } catch {
      /* fall through to the browser voice */
    }
    // Browser voice: the only option for Hindi and Tamil, and a fallback for English.
    if ("speechSynthesis" in window) {
      const utter = new SpeechSynthesisUtterance(text.slice(0, 600));
      utter.lang = language === "hi" ? "hi-IN" : language === "ta" ? "ta-IN" : "en-IN";
      window.speechSynthesis.speak(utter);
      onToast("Using the device voice for this language.");
    } else {
      onToast("No voice available on this device.");
    }
  };

  const loadPlan = async () => {
    if (!crop) {
      onToast("Pick a crop first from the recommendation.");
      return;
    }
    setPlanBusy(true);
    try {
      const res = await api.plan(profile, crop, language);
      setPlan(res);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not build the plan");
    } finally {
      setPlanBusy(false);
    }
  };

  return (
    <>
      <article className="card card--flush">
        <div style={{ padding: "20px 20px 14px" }}>
          <div className="card__head" style={{ marginBottom: 0 }}>
            <div className="grow">
              <div className="card__eyebrow">{d.advisor}</div>
              <h3 className="card__title">{d.askAnything}</h3>
              <p className="card__sub">
                Answers are grounded in your ranked results — the model decides, the language model only
                explains from those numbers.
              </p>
            </div>
            <Chip tone="accent" mono>
              gpt-oss-120b
            </Chip>
          </div>
        </div>

        <div className="chat">
          <div className="chat__log" ref={logRef} aria-live="polite">
            {turns.length === 0 ? (
              <div className="stack">
                <p className="small muted">
                  Ask about cost, water, risk or timing — in {language === "en" ? "English" : language === "hi" ? "Hindi" : "Tamil"}.
                </p>
                <div className="suggest">
                  {SUGGESTIONS[language].map((s) => (
                    <Button key={s} size="sm" variant="ghost" onClick={() => void ask(s)}>
                      {s}
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}

            {turns.map((turn, index) => (
              <div key={index} className={`msg${turn.role === "user" ? " msg--me" : ""}`}>
                <div className="msg__bubble">
                  <div className="msg__who">{turn.role === "user" ? "You" : "Beej"}</div>
                  {turn.content}
                  {turn.role === "assistant" ? (
                    <div className="msg__composer-actions">
                      <Button size="sm" variant="ghost" onClick={() => void readAloud(turn.content)}>
                        {d.speak}
                      </Button>
                    </div>
                  ) : null}
                </div>
              </div>
            ))}

            {busy ? (
              <div className="msg">
                <div className="msg__bubble">
                  <div className="msg__who">Beej</div>
                  <span className="row">
                    <span className="spin" aria-hidden="true" /> {d.thinking}
                  </span>
                </div>
              </div>
            ) : null}

            {error ? (
              <Notice tone="danger">
                {error}. The engine still works — only the language layer is unavailable.
              </Notice>
            ) : null}
          </div>

          <div className="composer">
            <div className="composer__row">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={d.askPlaceholder}
                aria-label={d.askAnything}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void ask(input);
                  }
                }}
              />
            </div>
            <div className="row row--between">
              <div className="row">
                <Button
                  className="mic"
                  data-recording={recording}
                  onClick={() => void toggleRecording()}
                  aria-label={recording ? d.stopListening : d.listen}
                  title={recording ? d.stopListening : d.listen}
                >
                  <span className={recording ? "pulse" : ""}>{recording ? "■" : "●"}</span>
                  {recording ? d.stopListening : d.listen}
                </Button>
                <Button variant="ghost" onClick={() => void loadPlan()} busy={planBusy} disabled={!crop}>
                  {d.seasonPlan}
                </Button>
              </div>
              <Button variant="primary" onClick={() => void ask(input)} busy={busy} disabled={!input.trim()}>
                Ask
              </Button>
            </div>
          </div>
        </div>
      </article>

      {plan ? (
        <article className="card rise">
          <div className="card__head">
            <div className="grow">
              <div className="card__eyebrow">{d.seasonPlan}</div>
              <h3 className="card__title">
                {plan.displayName} · {plan.steps.length} checkpoints
              </h3>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void readAloud(plan.narration)}
              disabled={!plan.narration}
            >
              {d.speak}
            </Button>
          </div>

          {plan.narration ? (
            <p className="small" style={{ marginBottom: 16 }}>
              {plan.narration}
            </p>
          ) : (
            <div style={{ marginBottom: 16 }}>
              <Notice>
                The written narration is unavailable right now, but the plan below is complete — every
                step is computed by the engine, not by the language model.
              </Notice>
            </div>
          )}

          <div className="timeline">
            {plan.steps.map((step) => (
              <div className="tl-item" key={`${step.phase}-${step.dayOffset}`} data-active={step.dayOffset <= 0}>
                <div className="tl-when">
                  {step.dayOffset < 0 ? `${step.dayOffset}d` : `+${step.dayOffset}d`}
                </div>
                <div className="tl-marker">
                  <div className="tl-dot" />
                  <div className="tl-line" />
                </div>
                <div>
                  <div className="tl-phase">{step.phase}</div>
                  <div className="tl-detail">{step.detail}</div>
                </div>
              </div>
            ))}
          </div>

          <Notice tone="warn">
            Doses and timings are starting points, not prescriptions. Confirm with your block agriculture
            officer before buying inputs.
          </Notice>
        </article>
      ) : null}
    </>
  );
}
