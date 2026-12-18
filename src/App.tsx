import { useEffect, useState } from "react";
import { AlertTriangle, BookOpen, Languages, ShieldCheck, Users } from "lucide-react";
import { GlossaryPane } from "./components/GlossaryPane";
import { GroupModePane } from "./components/GroupModePane";
import { HeatBanner } from "./components/HeatBanner";
import { LostCardPane } from "./components/LostCardPane";
import { TranslatorPane } from "./components/TranslatorPane";
import { t } from "./i18n/translations";
import { getDirection, type UiLocale } from "./lib/languages";

type ActiveTab = "translator" | "group" | "lost" | "glossary";

const LOCALE_LABELS: Array<{ code: UiLocale; label: string }> = [
  { code: "ar", label: "العربية" },
  { code: "tr", label: "Türkçe" },
  { code: "ur", label: "اردو" },
  { code: "id", label: "Bahasa" },
  { code: "en", label: "English" },
];

export function App() {
  const [locale, setLocale] = useState<UiLocale>("tr");
  const [tab, setTab] = useState<ActiveTab>("translator");

  useEffect(() => {
    const dir = getDirection(locale);
    document.documentElement.dir = dir;
    document.documentElement.lang = locale;
  }, [locale]);

  return (
    <div className="rafiq-shell" dir={getDirection(locale)}>
      <header className="rafiq-header">
        <div className="header-top">
          <div className="brand-group">
            <img
              src={`${import.meta.env.BASE_URL}icons/rafiq-icon.svg`}
              alt="Rafiq"
              className="brand-logo"
            />
            <div>
              <h1 className="brand-title">{t(locale, "app.name")}</h1>
              <div className="brand-tagline">{t(locale, "app.tagline")}</div>
            </div>
          </div>

          <div className="locale-bar" role="group" aria-label="UI Language">
            {LOCALE_LABELS.map((item) => (
              <button
                key={item.code}
                type="button"
                className={`locale-pill ${locale === item.code ? "active" : ""}`}
                onClick={() => setLocale(item.code)}
                data-testid={`locale-${item.code}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <p style={{ margin: "10px 0 0", fontSize: "0.88rem", opacity: 0.92 }}>
          {t(locale, "app.subtitle")}
        </p>

        <div className="privacy-strip">
          <ShieldCheck size={15} /> {t(locale, "privacy.badge")}
        </div>
      </header>

      <HeatBanner locale={locale} />

      <nav className="nav-tabs" aria-label="Rafiq Sections">
        <button
          type="button"
          className={`nav-btn ${tab === "translator" ? "active" : ""}`}
          onClick={() => setTab("translator")}
          data-testid="tab-translator"
        >
          <Languages size={18} />
          <span>{t(locale, "nav.translator")}</span>
        </button>

        <button
          type="button"
          className={`nav-btn ${tab === "group" ? "active" : ""}`}
          onClick={() => setTab("group")}
          data-testid="tab-group"
        >
          <Users size={18} />
          <span>{t(locale, "nav.group")}</span>
        </button>

        <button
          type="button"
          className={`nav-btn emergency-tab ${tab === "lost" ? "active" : ""}`}
          onClick={() => setTab("lost")}
          data-testid="tab-lost"
        >
          <AlertTriangle size={18} />
          <span>{t(locale, "nav.lost")}</span>
        </button>

        <button
          type="button"
          className={`nav-btn ${tab === "glossary" ? "active" : ""}`}
          onClick={() => setTab("glossary")}
          data-testid="tab-glossary"
        >
          <BookOpen size={18} />
          <span>{t(locale, "nav.glossary")}</span>
        </button>
      </nav>

      <main>
        {tab === "translator" && <TranslatorPane locale={locale} />}
        {tab === "group" && <GroupModePane locale={locale} />}
        {tab === "lost" && <LostCardPane locale={locale} />}
        {tab === "glossary" && <GlossaryPane locale={locale} />}
      </main>
    </div>
  );
}

export default App;
