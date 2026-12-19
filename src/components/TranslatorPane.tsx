import { useRef, useState } from "react";
import {
  ArrowLeftRight,
  CheckCircle2,
  KeyRound,
  Mic,
  Radio,
  Send,
  ShieldAlert,
  Square,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import {
  getDirection,
  SUPPORTED_LANGUAGES,
  type LangCode,
  type UiLocale,
} from "../lib/languages";
import {
  arrayBufferToBase64,
  clearByokGeminiKey,
  getByokGeminiKey,
  RafiqLiveSessionManager,
  setByokGeminiKey,
  speakWithBrowserTts,
  translateViaFallbackApi,
  type LiveConnectionState,
  type TranslationTurn,
} from "../lib/liveClient";
import { MANASIK_TERMS, type ManasikTerm } from "../lib/glossaryGuard";
import { t } from "../i18n/translations";

interface TranslatorPaneProps {
  locale: UiLocale;
}

const QUICK_SAMPLES: Array<{
  label: string;
  sourceLang: LangCode;
  targetLang: LangCode;
  text: string;
}> = [
  {
    label: "AR → TR (İhram & Mikât)",
    sourceLang: "ar",
    targetLang: "tr",
    text: "أين يقع الميقات لندخل في الإحرام ونبدأ التلبية؟",
  },
  {
    label: "TR → AR (Tavaf & Sa'y)",
    sourceLang: "tr",
    targetLang: "ar",
    text: "Tavaf sonrası Makâm-ı İbrahim arkasında namaz kılıp Safa ile Merve arasında sa'y yapacağız.",
  },
  {
    label: "UR → AR (Arafat & Müzdelife)",
    sourceLang: "ur",
    targetLang: "ar",
    text: "عرفات میں وقوف کے بعد ہم مزدلفہ اور منیٰ جائیں گے۔",
  },
  {
    label: "ID → AR (Nusuk & Ravza)",
    sourceLang: "id",
    targetLang: "ar",
    text: "Apakah pintu ini menuju Raudhah dengan izin Nusuk di Masjid Nabawi?",
  },
];

export function TranslatorPane({ locale }: TranslatorPaneProps) {
  const [sourceLang, setSourceLang] = useState<LangCode>("ar");
  const [targetLang, setTargetLang] = useState<LangCode>("tr");
  const [inputText, setInputText] = useState("");
  const [liveState, setLiveState] = useState<LiveConnectionState>("idle");
  const [liveDetail, setLiveDetail] = useState<string>("");
  const [interimIn, setInterimIn] = useState("");
  const [interimOut, setInterimOut] = useState("");
  const [isRecordingPtt, setIsRecordingPtt] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [apiNotice, setApiNotice] = useState<string>("");
  const [turns, setTurns] = useState<TranslationTurn[]>([]);
  const [selectedTerm, setSelectedTerm] = useState<ManasikTerm | null>(null);
  const [byokKey, setByokKey] = useState<string>(() => getByokGeminiKey());

  const liveManagerRef = useRef<RafiqLiveSessionManager | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const pttChunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSwap = () => {
    setSourceLang(targetLang);
    setTargetLang(sourceLang);
  };

  const addTurn = (turn: TranslationTurn) => {
    setTurns((prev) => [turn, ...prev].slice(0, 20));
    speakWithBrowserTts(turn.translatedText, turn.targetLang);
  };

  const toggleLive = async () => {
    if (liveState === "connected" || liveState === "connecting") {
      await liveManagerRef.current?.stop();
      setLiveState("idle");
      setInterimIn("");
      setInterimOut("");
      return;
    }

    setApiNotice("");
    const mgr = new RafiqLiveSessionManager();
    liveManagerRef.current = mgr;
    try {
      await mgr.start({
        sourceLang,
        targetLang,
        onState: (st, detail) => {
          setLiveState(st);
          setLiveDetail(detail ?? "");
        },
        onInterim: (inTxt, outTxt) => {
          setInterimIn(inTxt);
          setInterimOut(outTxt);
        },
        onTurnComplete: (turn) => {
          setTurns((prev) => [turn, ...prev].slice(0, 20));
          setInterimIn("");
          setInterimOut("");
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Live session unavailable";
      setApiNotice(
        msg === "SERVERLESS_API_UNAVAILABLE" ? t(locale, "tr.staticNotice") : msg
      );
    }
  };

  const togglePushToTalk = async () => {
    if (isRecordingPtt) {
      mediaRecorderRef.current?.stop();
      setIsRecordingPtt(false);
      return;
    }
    setApiNotice("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      pttChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) pttChunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(pttChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        await sendAudioBlobForTranslation(blob, recorder.mimeType || "audio/webm");
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingPtt(true);
    } catch (err) {
      setApiNotice(err instanceof Error ? err.message : "Microphone access denied");
    }
  };

  const sendAudioBlobForTranslation = async (blob: Blob, mimeType: string) => {
    setIsBusy(true);
    setApiNotice("");
    try {
      const buf = await blob.arrayBuffer();
      const audioBase64 = arrayBufferToBase64(buf);
      const data = await translateViaFallbackApi({
        sourceLang,
        targetLang,
        audioBase64,
        audioMimeType: mimeType,
      });
      addTurn({
        id: `${Date.now()}`,
        mode: "ptt-flash",
        sourceLang,
        targetLang,
        sourceText: data.sourceTranscript,
        translatedText: data.translatedText,
        glossaryVerification: data.glossaryVerification,
        latencyMs: data.latencyMs,
        createdAtIso: new Date().toISOString(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Audio translation failed";
      setApiNotice(
        msg === "SERVERLESS_API_UNAVAILABLE" ? t(locale, "tr.staticNotice") : msg
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleTextTranslate = async (
    overrideText?: string,
    overrideSrc?: LangCode,
    overrideDst?: LangCode
  ) => {
    const text = (overrideText ?? inputText).trim();
    const src = overrideSrc ?? sourceLang;
    const dst = overrideDst ?? targetLang;
    if (!text) return;

    setIsBusy(true);
    setApiNotice("");
    try {
      const data = await translateViaFallbackApi({
        sourceLang: src,
        targetLang: dst,
        text,
      });
      addTurn({
        id: `${Date.now()}`,
        mode: "text-flash",
        sourceLang: src,
        targetLang: dst,
        sourceText: data.sourceTranscript || text,
        translatedText: data.translatedText,
        glossaryVerification: data.glossaryVerification,
        latencyMs: data.latencyMs,
        createdAtIso: new Date().toISOString(),
      });
      if (!overrideText) setInputText("");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Translation failed";
      setApiNotice(
        msg === "SERVERLESS_API_UNAVAILABLE" ? t(locale, "tr.staticNotice") : msg
      );
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section className="panel" data-testid="translator-pane">
      <div className="byok-box" data-testid="byok-box">
        <div className="byok-header">
          <span className="byok-title">
            <KeyRound size={15} /> {t(locale, "byok.title")}
          </span>
          {byokKey.trim() && (
            <span className="badge badge-ok" data-testid="byok-active-badge">
              {t(locale, "byok.active")}
            </span>
          )}
        </div>
        <div className="byok-row">
          <input
            type="password"
            value={byokKey}
            onChange={(e) => {
              const next = e.target.value;
              setByokKey(next);
              setByokGeminiKey(next);
              if (next.trim()) setApiNotice("");
            }}
            placeholder={t(locale, "byok.placeholder")}
            autoComplete="off"
            spellCheck={false}
            data-testid="byok-key-input"
          />
          <button
            type="button"
            className="btn btn-outline"
            disabled={!byokKey}
            onClick={() => {
              setByokKey("");
              clearByokGeminiKey();
            }}
            data-testid="byok-clear-btn"
          >
            <Trash2 size={15} /> {t(locale, "byok.clear")}
          </button>
        </div>
        <div className="byok-note">{t(locale, "byok.note")}</div>
      </div>

      <div className="lang-pair-bar">
        <div>
          <label className="field-label">{t(locale, "tr.from")}</label>
          <select
            value={sourceLang}
            onChange={(e) => {
              const next = e.target.value as LangCode;
              if (next === targetLang) setTargetLang(sourceLang);
              setSourceLang(next);
            }}
            data-testid="select-source-lang"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeName} ({l.code.toUpperCase()})
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          className="btn btn-outline"
          onClick={handleSwap}
          aria-label={t(locale, "tr.swap")}
          data-testid="swap-langs-btn"
        >
          <ArrowLeftRight size={18} />
        </button>

        <div>
          <label className="field-label">{t(locale, "tr.to")}</label>
          <select
            value={targetLang}
            onChange={(e) => {
              const next = e.target.value as LangCode;
              if (next === sourceLang) setSourceLang(targetLang);
              setTargetLang(next);
            }}
            data-testid="select-target-lang"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeName} ({l.code.toUpperCase()})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="controls-row">
        <button
          type="button"
          className={liveState === "connected" ? "btn btn-danger" : "btn btn-primary"}
          onClick={() => void toggleLive()}
          data-testid="live-toggle-btn"
        >
          {liveState === "connected" ? <Square size={18} /> : <Radio size={18} />}
          {liveState === "connected" ? t(locale, "tr.liveStop") : t(locale, "tr.liveStart")}
        </button>

        <button
          type="button"
          className={isRecordingPtt ? "btn btn-danger" : "btn btn-gold"}
          onClick={() => void togglePushToTalk()}
          disabled={isBusy}
          data-testid="ptt-btn"
        >
          {isRecordingPtt ? <Square size={18} /> : <Mic size={18} />}
          {isRecordingPtt ? t(locale, "tr.pttRelease") : t(locale, "tr.pttHold")}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          style={{ display: "none" }}
          data-testid="audio-upload-input"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              void sendAudioBlobForTranslation(file, file.type || "audio/wav");
              e.target.value = "";
            }
          }}
        />
        <button
          type="button"
          className="btn btn-outline"
          disabled={isBusy}
          onClick={() => fileInputRef.current?.click()}
          data-testid="audio-upload-btn"
        >
          <Upload size={16} /> {t(locale, "tr.uploadAudio")}
        </button>

        {liveState === "connected" && (
          <span className="live-pulse" data-testid="live-connected-badge">
            <span className="dot" /> Live WebSocket ({liveDetail || "gemini-4-live"})
          </span>
        )}
      </div>

      {(interimIn || interimOut) && (
        <div className="turn-card" style={{ marginTop: 12, borderStyle: "dashed" }}>
          <div className="turn-source">{interimIn}</div>
          <div className="turn-target">{interimOut}</div>
        </div>
      )}

      <div style={{ marginTop: 14, display: "flex", gap: 8, alignItems: "stretch" }}>
        <textarea
          dir={getDirection(sourceLang)}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={t(locale, "tr.placeholder")}
          data-testid="translator-text-input"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void handleTextTranslate();
            }
          }}
        />
        <button
          type="button"
          className="btn btn-primary"
          disabled={isBusy || !inputText.trim()}
          onClick={() => void handleTextTranslate()}
          data-testid="translate-submit-btn"
        >
          <Send size={18} />
          {t(locale, "tr.translateBtn")}
        </button>
      </div>

      <div style={{ marginTop: 12 }}>
        <span className="field-label">{t(locale, "tr.sampleTitle")}</span>
        <div className="sample-chips">
          {QUICK_SAMPLES.map((s) => (
            <button
              key={s.label}
              type="button"
              className="sample-chip"
              onClick={() => {
                setSourceLang(s.sourceLang);
                setTargetLang(s.targetLang);
                setInputText(s.text);
                void handleTextTranslate(s.text, s.sourceLang, s.targetLang);
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {apiNotice && (
        <div className="notice-box" data-testid="translator-notice">
          {apiNotice}
        </div>
      )}

      {selectedTerm && (
        <div
          className="notice-box"
          style={{ background: "var(--gold-soft)", borderColor: "#ead193", color: "#4d3305" }}
        >
          <strong>
            {selectedTerm.arabic} ({selectedTerm.canonical[targetLang]?.[0]})
          </strong>
          : {selectedTerm.brief[locale] ?? selectedTerm.brief.en}
          <button
            type="button"
            className="sample-chip"
            style={{ marginInlineStart: 10 }}
            onClick={() => setSelectedTerm(null)}
          >
            ✕
          </button>
        </div>
      )}

      <div className="turn-list" data-testid="turn-list">
        {turns.length === 0 ? (
          <div style={{ textAlign: "center", color: "var(--muted)", padding: "22px 10px" }}>
            {t(locale, "tr.empty")}
          </div>
        ) : (
          turns.map((turn) => (
            <article key={turn.id} className="turn-card" data-testid="translation-card">
              <div className="turn-meta">
                <span>
                  {turn.sourceLang.toUpperCase()} → {turn.targetLang.toUpperCase()} ·{" "}
                  <strong>{turn.mode}</strong> · {t(locale, "tr.latency")}:{" "}
                  {turn.latencyMs} ms
                </span>
                <button
                  type="button"
                  className="sample-chip"
                  onClick={() => speakWithBrowserTts(turn.translatedText, turn.targetLang)}
                >
                  <Volume2 size={14} /> {t(locale, "tr.speak")}
                </button>
              </div>

              <div className="turn-source" dir={getDirection(turn.sourceLang)}>
                {turn.sourceText}
              </div>
              <div
                className="turn-target"
                dir={getDirection(turn.targetLang)}
                data-testid="translated-output"
              >
                {turn.translatedText}
              </div>

              <div className="glossary-pills">
                {turn.glossaryVerification.passed ? (
                  <span className="badge badge-ok" data-testid="glossary-verified-badge">
                    <CheckCircle2 size={14} /> {t(locale, "tr.verified")} (
                    {Math.round(turn.glossaryVerification.preservationRate * 100)}%)
                  </span>
                ) : (
                  <span className="badge badge-warn">
                    <ShieldAlert size={14} /> {t(locale, "tr.missed")}:{" "}
                    {turn.glossaryVerification.missedTerms.join(", ")}
                  </span>
                )}
                {turn.glossaryVerification.expectedTerms.map((term) => (
                  <button
                    key={term.id}
                    type="button"
                    className="badge badge-term"
                    onClick={() =>
                      setSelectedTerm(
                        MANASIK_TERMS.find((m) => m.id === term.id) ?? term
                      )
                    }
                  >
                    {term.arabic} → {term.canonical[turn.targetLang]?.[0] ?? term.id}
                  </button>
                ))}
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
