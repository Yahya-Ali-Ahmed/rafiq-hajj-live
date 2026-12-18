import { useMemo, useState } from "react";
import { BookOpen, Volume2 } from "lucide-react";
import { MANASIK_TERMS } from "../lib/glossaryGuard";
import { speakWithBrowserTts } from "../lib/liveClient";
import type { UiLocale } from "../lib/languages";
import { t } from "../i18n/translations";

interface GlossaryPaneProps {
  locale: UiLocale;
}

export function GlossaryPane({ locale }: GlossaryPaneProps) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return MANASIK_TERMS;
    return MANASIK_TERMS.filter((term) => {
      const haystack = [
        term.id,
        term.arabic,
        ...term.arabicAliases,
        ...Object.values(term.canonical).flat(),
        term.brief[locale],
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [query, locale]);

  return (
    <section className="panel" data-testid="glossary-pane">
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <BookOpen size={22} color="#0b3b2e" />
        <div>
          <h2 style={{ margin: 0, fontSize: "1.15rem" }}>{t(locale, "gl.title")}</h2>
          <p style={{ margin: "2px 0 0", fontSize: "0.86rem", color: "var(--muted)" }}>
            {t(locale, "gl.desc")}
          </p>
        </div>
      </div>

      <div style={{ marginTop: 14 }}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(locale, "gl.search")}
          data-testid="glossary-search"
        />
      </div>

      <div className="glossary-grid">
        {filtered.map((term) => (
          <article key={term.id} className="glossary-card">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
              }}
            >
              <strong style={{ fontSize: "1.15rem", color: "var(--emerald)" }}>
                {term.arabic}
              </strong>
              <button
                type="button"
                className="sample-chip"
                onClick={() => speakWithBrowserTts(term.arabic, "ar")}
                title="Pronounce Arabic term"
              >
                <Volume2 size={14} />
              </button>
            </div>
            <div style={{ marginTop: 6, fontSize: "0.85rem", fontWeight: 700 }}>
              TR: {term.canonical.tr[0]} · UR: {term.canonical.ur[0]} · ID:{" "}
              {term.canonical.id[0]} · EN: {term.canonical.en[0]}
            </div>
            <p style={{ margin: "8px 0 6px", fontSize: "0.84rem", lineHeight: 1.4 }}>
              {term.brief[locale] ?? term.brief.en}
            </p>
            <div style={{ fontSize: "0.76rem", color: "var(--danger)" }}>
              {t(locale, "gl.avoids")}{" "}
              {term.forbiddenLiteralizations.slice(0, 2).join(", ")}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
