import { useEffect, useState } from "react";
import { Radio, RefreshCw, Send, Users, Volume2 } from "lucide-react";
import {
  getDirection,
  SUPPORTED_LANGUAGES,
  type LangCode,
  type UiLocale,
} from "../lib/languages";
import { speakWithBrowserTts, translateViaFallbackApi } from "../lib/liveClient";
import {
  generateRoomCode,
  publishGroupMessage,
  subscribeGroupRoom,
  type GroupBroadcastMessage,
} from "../lib/roomSync";
import { t } from "../i18n/translations";

interface GroupModePaneProps {
  locale: UiLocale;
}

export function GroupModePane({ locale }: GroupModePaneProps) {
  const [role, setRole] = useState<"guide" | "pilgrim">("guide");
  const [roomCode, setRoomCode] = useState("RAFIQ-4210");
  const [guideLang, setGuideLang] = useState<LangCode>("ar");
  const [pilgrimLang, setPilgrimLang] = useState<LangCode>("tr");
  const [guideText, setGuideText] = useState("");
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<GroupBroadcastMessage[]>([]);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setMessages([]);
    const unsubscribe = subscribeGroupRoom(roomCode, (incoming) => {
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => `${m.id}-${m.sourceText}`));
        const added = incoming.filter(
          (m) => !seen.has(`${m.id}-${m.sourceText}`)
        );
        if (added.length > 0 && autoSpeak && role === "pilgrim") {
          const newest = added[added.length - 1];
          const text = newest.translations[pilgrimLang] || newest.sourceText;
          speakWithBrowserTts(text, pilgrimLang);
        }
        return [...added.reverse(), ...prev].slice(0, 30);
      });
    });
    return unsubscribe;
  }, [roomCode, pilgrimLang, autoSpeak, role]);

  const handleBroadcast = async () => {
    const clean = guideText.trim();
    if (!clean) return;
    setBusy(true);
    setNotice("");

    const targetList: LangCode[] = ["ar", "tr", "ur", "id", "en"].filter(
      (c): c is LangCode => c !== guideLang
    );
    const primaryTarget = targetList[0] ?? "tr";

    let translations: Record<string, string> = { [guideLang]: clean };
    try {
      const resp = await translateViaFallbackApi({
        sourceLang: guideLang,
        targetLang: primaryTarget,
        text: clean,
        groupTargetLangs: targetList,
      });
      translations = {
        [guideLang]: clean,
        [primaryTarget]: resp.translatedText,
        ...(resp.groupTranslations ?? {}),
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      setNotice(
        msg === "SERVERLESS_API_UNAVAILABLE" || !msg
          ? t(locale, "tr.staticNotice")
          : msg
      );
    }

    await publishGroupMessage({
      roomCode,
      speakerLang: guideLang,
      sourceText: clean,
      translations,
    });
    setGuideText("");
    setBusy(false);
  };

  return (
    <section className="panel" data-testid="group-pane">
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Users size={22} color="#0b3b2e" />
        <div>
          <h2 style={{ margin: 0, fontSize: "1.15rem" }}>{t(locale, "grp.title")}</h2>
          <p style={{ margin: "2px 0 0", fontSize: "0.86rem", color: "var(--muted)" }}>
            {t(locale, "grp.desc")}
          </p>
        </div>
      </div>

      <div className="controls-row">
        <button
          type="button"
          className={role === "guide" ? "btn btn-primary" : "btn btn-outline"}
          onClick={() => setRole("guide")}
          data-testid="role-guide-btn"
        >
          <Radio size={16} /> {t(locale, "grp.roleGuide")}
        </button>
        <button
          type="button"
          className={role === "pilgrim" ? "btn btn-primary" : "btn btn-outline"}
          onClick={() => setRole("pilgrim")}
          data-testid="role-pilgrim-btn"
        >
          <Users size={16} /> {t(locale, "grp.rolePilgrim")}
        </button>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr auto 1fr",
          gap: 10,
          marginTop: 14,
          alignItems: "end",
        }}
      >
        <div>
          <label className="field-label">{t(locale, "grp.roomCode")}</label>
          <input
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
            data-testid="room-code-input"
          />
        </div>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => setRoomCode(generateRoomCode())}
        >
          <RefreshCw size={16} /> {t(locale, "grp.newRoom")}
        </button>
        <div>
          <label className="field-label">
            {role === "guide" ? t(locale, "tr.from") : t(locale, "grp.myLang")}
          </label>
          <select
            value={role === "guide" ? guideLang : pilgrimLang}
            onChange={(e) => {
              const v = e.target.value as LangCode;
              if (role === "guide") setGuideLang(v);
              else setPilgrimLang(v);
            }}
            data-testid="group-lang-select"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {role === "guide" ? (
        <div style={{ marginTop: 14 }}>
          <textarea
            dir={getDirection(guideLang)}
            value={guideText}
            onChange={(e) => setGuideText(e.target.value)}
            placeholder={t(locale, "grp.broadcastPlaceholder")}
            data-testid="guide-broadcast-input"
          />
          <div className="controls-row">
            <button
              type="button"
              className="btn btn-gold"
              disabled={busy || !guideText.trim()}
              onClick={() => void handleBroadcast()}
              data-testid="guide-broadcast-btn"
            >
              <Send size={16} /> {t(locale, "grp.broadcastBtn")}
            </button>
          </div>
        </div>
      ) : (
        <div style={{ marginTop: 12 }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
            <input
              type="checkbox"
              style={{ width: "auto" }}
              checked={autoSpeak}
              onChange={(e) => setAutoSpeak(e.target.checked)}
            />
            {t(locale, "grp.autoSpeak")}
          </label>
        </div>
      )}

      {notice && <div className="notice-box">{notice}</div>}

      <div className="turn-list" data-testid="group-feed">
        {messages.length === 0 ? (
          <div style={{ textAlign: "center", color: "var(--muted)", padding: 20 }}>
            {t(locale, "grp.noMessages")}
          </div>
        ) : (
          messages.map((msg) => {
            const localized =
              role === "pilgrim"
                ? msg.translations[pilgrimLang] || msg.sourceText
                : msg.translations[pilgrimLang] || msg.translations.tr || msg.sourceText;
            const displayLang = role === "pilgrim" ? pilgrimLang : pilgrimLang;
            return (
              <article key={`${msg.id}-${msg.createdAtMs}`} className="turn-card">
                <div className="turn-meta">
                  <span>
                    {msg.roomCode} · {msg.speakerLang.toUpperCase()}
                  </span>
                  <button
                    type="button"
                    className="sample-chip"
                    onClick={() => speakWithBrowserTts(localized, displayLang)}
                  >
                    <Volume2 size={14} /> {t(locale, "tr.speak")}
                  </button>
                </div>
                <div className="turn-source" dir={getDirection(msg.speakerLang as LangCode)}>
                  {msg.sourceText}
                </div>
                <div
                  className="turn-target"
                  dir={getDirection(displayLang)}
                  data-testid="group-subtitle-item"
                >
                  {localized}
                </div>
                {role === "guide" && (
                  <div className="glossary-pills">
                    {Object.entries(msg.translations).map(([code, txt]) => (
                      <span key={code} className="badge badge-term">
                        {code.toUpperCase()}: {txt.slice(0, 48)}
                        {txt.length > 48 ? "…" : ""}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
