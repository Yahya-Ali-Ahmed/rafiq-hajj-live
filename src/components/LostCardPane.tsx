import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { AlertTriangle, Edit3, PhoneCall, Save, Volume2 } from "lucide-react";
import {
  buildEmergencyPayload,
  buildEmergencySpeechArabic,
  DEFAULT_EMERGENCY_PROFILE,
  type EmergencyProfile,
} from "../lib/lostCard";
import { speakWithBrowserTts } from "../lib/liveClient";
import type { UiLocale } from "../lib/languages";
import { t } from "../i18n/translations";

interface LostCardPaneProps {
  locale: UiLocale;
}

const STORAGE_KEY = "rafiq_lost_card_profile_v1";

const SAMPLE_DEFAULTS: EmergencyProfile = {
  pilgrimName: "Ahmet Yılmaz",
  nationality: "Türkiye (TR)",
  hotelName: "Al Kiswah Towers — Tower 3",
  district: "Jarwal / Haram North",
  groupCode: "TR-DIYANET-42",
  guideName: "Hüseyin Aydın",
  guidePhone: "+966501234567",
  bloodType: "A+",
};

export function LostCardPane({ locale }: LostCardPaneProps) {
  const [profile, setProfile] = useState<EmergencyProfile>(() => {
    if (typeof localStorage === "undefined") return SAMPLE_DEFAULTS;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return SAMPLE_DEFAULTS;
    try {
      return { ...DEFAULT_EMERGENCY_PROFILE, ...(JSON.parse(raw) as EmergencyProfile) };
    } catch {
      return SAMPLE_DEFAULTS;
    }
  });

  const [editing, setEditing] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  useEffect(() => {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    }
    const payload = buildEmergencyPayload(profile);
    void QRCode.toDataURL(payload, {
      width: 240,
      margin: 1,
      color: { dark: "#0b3b2e", light: "#ffffff" },
    }).then(setQrDataUrl);
  }, [profile]);

  const arabicStatement = buildEmergencySpeechArabic(profile);

  return (
    <section className="panel" data-testid="lost-card-pane">
      <div className="lost-hero">
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            fontSize: "1.25rem",
            fontWeight: 800,
          }}
        >
          <AlertTriangle size={26} />
          {t(locale, "lost.bigHeader")}
        </div>
        <p style={{ margin: "8px 0 14px", opacity: 0.92, fontSize: "0.9rem" }}>
          {t(locale, "lost.desc")}
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
          <button
            type="button"
            className="btn btn-gold"
            onClick={() => speakWithBrowserTts(arabicStatement, "ar")}
            data-testid="lost-speak-ar"
          >
            <Volume2 size={18} /> {t(locale, "lost.playArabic")}
          </button>
          {profile.guidePhone && (
            <a
              href={`tel:${profile.guidePhone}`}
              className="btn btn-outline"
              style={{ textDecoration: "none" }}
            >
              <PhoneCall size={18} /> {t(locale, "lost.callGuide")}
            </a>
          )}
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setEditing(!editing)}
            data-testid="lost-edit-toggle"
          >
            <Edit3 size={16} /> {t(locale, "lost.editToggle")}
          </button>
        </div>
      </div>

      {editing && (
        <div
          style={{
            marginTop: 16,
            padding: 16,
            borderRadius: 16,
            background: "#fcfaf5",
            border: "1px solid var(--border)",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 12,
          }}
        >
          <div>
            <label className="field-label">{t(locale, "lost.name")}</label>
            <input
              value={profile.pilgrimName}
              onChange={(e) => setProfile({ ...profile, pilgrimName: e.target.value })}
              data-testid="lost-input-name"
            />
          </div>
          <div>
            <label className="field-label">{t(locale, "lost.nationality")}</label>
            <input
              value={profile.nationality}
              onChange={(e) => setProfile({ ...profile, nationality: e.target.value })}
            />
          </div>
          <div>
            <label className="field-label">{t(locale, "lost.hotel")}</label>
            <input
              value={profile.hotelName}
              onChange={(e) => setProfile({ ...profile, hotelName: e.target.value })}
              data-testid="lost-input-hotel"
            />
          </div>
          <div>
            <label className="field-label">{t(locale, "lost.district")}</label>
            <input
              value={profile.district}
              onChange={(e) => setProfile({ ...profile, district: e.target.value })}
            />
          </div>
          <div>
            <label className="field-label">{t(locale, "lost.groupCode")}</label>
            <input
              value={profile.groupCode}
              onChange={(e) => setProfile({ ...profile, groupCode: e.target.value })}
            />
          </div>
          <div>
            <label className="field-label">{t(locale, "lost.guideName")}</label>
            <input
              value={profile.guideName}
              onChange={(e) => setProfile({ ...profile, guideName: e.target.value })}
            />
          </div>
          <div>
            <label className="field-label">{t(locale, "lost.guidePhone")}</label>
            <input
              value={profile.guidePhone}
              onChange={(e) => setProfile({ ...profile, guidePhone: e.target.value })}
            />
          </div>
          <div>
            <label className="field-label">{t(locale, "lost.blood")}</label>
            <input
              value={profile.bloodType ?? ""}
              onChange={(e) => setProfile({ ...profile, bloodType: e.target.value })}
            />
          </div>
          <div style={{ display: "flex", alignItems: "end" }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setEditing(false)}
              data-testid="lost-save-btn"
            >
              <Save size={16} /> {t(locale, "lost.save")}
            </button>
          </div>
        </div>
      )}

      <div className="lost-grid">
        <div className="lost-info-card">
          <div
            dir="rtl"
            style={{
              background: "#fff5f5",
              padding: "12px 14px",
              borderRadius: 12,
              marginBottom: 12,
              fontWeight: 700,
              fontSize: "1.05rem",
              color: "#7a1610",
            }}
          >
            {arabicStatement}
          </div>

          <div className="lost-row">
            <strong>الاسم / Name</strong>
            <span data-testid="lost-display-name">{profile.pilgrimName || "—"}</span>
          </div>
          <div className="lost-row">
            <strong>الجنسية / Nationality</strong>
            <span>{profile.nationality || "—"}</span>
          </div>
          <div className="lost-row">
            <strong>الفندق / Hotel</strong>
            <span data-testid="lost-display-hotel">{profile.hotelName || "—"}</span>
          </div>
          <div className="lost-row">
            <strong>المنطقة / District</strong>
            <span>{profile.district || "—"}</span>
          </div>
          <div className="lost-row">
            <strong>الحملة / Group</strong>
            <span>{profile.groupCode || "—"}</span>
          </div>
          <div className="lost-row">
            <strong>المرشد / Guide</strong>
            <span>
              {profile.guideName || "—"} · {profile.guidePhone || "—"}
            </span>
          </div>
          {profile.bloodType && (
            <div className="lost-row">
              <strong>فصيلة الدم / Blood Type</strong>
              <span>{profile.bloodType}</span>
            </div>
          )}
          <div
            style={{
              marginTop: 12,
              padding: "8px 10px",
              borderRadius: 10,
              background: "var(--surface-alt)",
              fontSize: "0.82rem",
              fontWeight: 700,
            }}
          >
            {t(locale, "lost.emergencyNums")}
          </div>
        </div>

        <div className="qr-box">
          {qrDataUrl && <img src={qrDataUrl} alt="Offline Emergency QR Code" data-testid="lost-qr-img" />}
          <div style={{ fontSize: "0.8rem", color: "var(--muted)", marginTop: 6 }}>
            Offline Bilingual QR (SVG/PNG DataURI · Zero network required)
          </div>
        </div>
      </div>
    </section>
  );
}
