import { useEffect, useState } from "react";
import { Droplets, Sun, Thermometer, Umbrella } from "lucide-react";
import {
  fetchMakkahHeatWeather,
  type MakkahWeatherSnapshot,
} from "../lib/heatAlert";
import type { UiLocale } from "../lib/languages";
import { t } from "../i18n/translations";

interface HeatBannerProps {
  locale: UiLocale;
}

export function HeatBanner({ locale }: HeatBannerProps) {
  const [city, setCity] = useState<"Makkah" | "Mina">("Makkah");
  const [weather, setWeather] = useState<MakkahWeatherSnapshot | null>(null);
  const [remainingSec, setRemainingSec] = useState(20 * 60);

  useEffect(() => {
    let active = true;
    void fetchMakkahHeatWeather(city).then((snap) => {
      if (!active) return;
      setWeather(snap);
      setRemainingSec(snap.risk.hydrationIntervalMin * 60);
    });
    return () => {
      active = false;
    };
  }, [city]);

  useEffect(() => {
    const timer = setInterval(() => {
      setRemainingSec((prev) => (prev <= 1 ? (weather?.risk.hydrationIntervalMin ?? 30) * 60 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [weather]);

  const mins = Math.floor(remainingSec / 60);
  const secs = String(remainingSec % 60).padStart(2, "0");

  return (
    <section
      className={`heat-banner ${weather?.risk.level ?? "normal"}`}
      data-testid="heat-banner"
    >
      <div className="heat-metrics">
        <Thermometer size={22} />
        <div>
          <div style={{ fontWeight: 700, fontSize: "0.86rem" }}>
            {t(locale, "heat.title")} ·{" "}
            <button
              type="button"
              className="sample-chip"
              onClick={() => setCity(city === "Makkah" ? "Mina" : "Makkah")}
              data-testid="heat-city-toggle"
            >
              {city === "Makkah" ? t(locale, "heat.makkah") : t(locale, "heat.mina")}
            </button>
          </div>
          {weather ? (
            <div style={{ fontSize: "0.82rem", marginTop: 2 }}>
              <span className="heat-temp">{weather.temperatureC}°C</span>{" "}
              · {t(locale, "heat.feelsLike")} {weather.apparentTempC}°C ·{" "}
              {t(locale, "heat.humidity")} {weather.humidityPct}% · UV {weather.uvIndex}
              <div style={{ marginTop: 3 }}>{t(locale, weather.risk.restAdviceKey)}</div>
            </div>
          ) : (
            <div style={{ fontSize: "0.82rem" }}>Loading Makkah / Mina Open-Meteo...</div>
          )}
        </div>
      </div>

      <div className="heat-actions">
        {weather?.risk.umbrellaRequired && (
          <span className="badge badge-warn">
            <Umbrella size={14} /> {t(locale, "heat.umbrella")}
          </span>
        )}
        <span className="badge badge-ok">
          <Sun size={14} /> {t(locale, "heat.nextReminder")}: {mins}:{secs}
        </span>
        <button
          type="button"
          className="btn btn-outline"
          style={{ padding: "6px 10px", fontSize: "0.8rem" }}
          onClick={() =>
            setRemainingSec((weather?.risk.hydrationIntervalMin ?? 30) * 60)
          }
        >
          <Droplets size={15} /> {t(locale, "heat.hydrateReset")}
        </button>
      </div>
    </section>
  );
}
