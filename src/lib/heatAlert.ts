export type HeatRiskLevel = "normal" | "caution" | "high" | "extreme";

export interface HeatRiskAssessment {
  level: HeatRiskLevel;
  effectiveTempC: number;
  hydrationIntervalMin: number;
  umbrellaRequired: boolean;
  restAdviceKey:
    | "heat.advice.normal"
    | "heat.advice.caution"
    | "heat.advice.high"
    | "heat.advice.extreme";
}

export interface MakkahWeatherSnapshot {
  locationName: "Makkah" | "Mina";
  temperatureC: number;
  apparentTempC: number;
  humidityPct: number;
  uvIndex: number;
  fetchedAtIso: string;
  source: "open-meteo" | "cached" | "fallback";
  risk: HeatRiskAssessment;
}

const STORAGE_KEY = "rafiq_heat_cache_v1";

export function classifyHeatRisk(
  tempC: number,
  apparentTempC?: number,
  uvIndex = 0
): HeatRiskAssessment {
  const effectiveTempC = Math.max(tempC, apparentTempC ?? tempC);

  if (effectiveTempC >= 45) {
    return {
      level: "extreme",
      effectiveTempC,
      hydrationIntervalMin: 15,
      umbrellaRequired: true,
      restAdviceKey: "heat.advice.extreme",
    };
  }
  if (effectiveTempC >= 40) {
    return {
      level: "high",
      effectiveTempC,
      hydrationIntervalMin: 20,
      umbrellaRequired: true,
      restAdviceKey: "heat.advice.high",
    };
  }
  if (effectiveTempC >= 35 || uvIndex >= 8) {
    return {
      level: "caution",
      effectiveTempC,
      hydrationIntervalMin: 30,
      umbrellaRequired: true,
      restAdviceKey: "heat.advice.caution",
    };
  }
  return {
    level: "normal",
    effectiveTempC,
    hydrationIntervalMin: 45,
    umbrellaRequired: uvIndex >= 6,
    restAdviceKey: "heat.advice.normal",
  };
}

const COORDS: Record<"Makkah" | "Mina", { lat: number; lon: number }> = {
  Makkah: { lat: 21.4225, lon: 39.8262 },
  Mina: { lat: 21.4133, lon: 39.8933 },
};

export async function fetchMakkahHeatWeather(
  locationName: "Makkah" | "Mina" = "Makkah"
): Promise<MakkahWeatherSnapshot> {
  const { lat, lon } = COORDS[locationName];
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m&hourly=uv_index&forecast_days=1&timezone=Asia%2FRiyadh`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    const data = (await res.json()) as {
      current?: {
        temperature_2m?: number;
        apparent_temperature?: number;
        relative_humidity_2m?: number;
      };
      hourly?: { uv_index?: number[] };
    };
    const temp = data.current?.temperature_2m ?? 34;
    const apparent = data.current?.apparent_temperature ?? temp;
    const humidity = data.current?.relative_humidity_2m ?? 30;
    const currentHour = new Date().getHours();
    const uv = data.hourly?.uv_index?.[currentHour] ?? 5;
    const snapshot: MakkahWeatherSnapshot = {
      locationName,
      temperatureC: Number(temp.toFixed(1)),
      apparentTempC: Number(apparent.toFixed(1)),
      humidityPct: Math.round(humidity),
      uvIndex: Number(uv.toFixed(1)),
      fetchedAtIso: new Date().toISOString(),
      source: "open-meteo",
      risk: classifyHeatRisk(temp, apparent, uv),
    };
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(`${STORAGE_KEY}_${locationName}`, JSON.stringify(snapshot));
    }
    return snapshot;
  } catch {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(`${STORAGE_KEY}_${locationName}`);
      if (raw) {
        const cached = JSON.parse(raw) as MakkahWeatherSnapshot;
        return { ...cached, source: "cached" };
      }
    }
    const fallbackTemp = locationName === "Mina" ? 41.2 : 40.5;
    return {
      locationName,
      temperatureC: fallbackTemp,
      apparentTempC: fallbackTemp + 1.5,
      humidityPct: 24,
      uvIndex: 9,
      fetchedAtIso: new Date().toISOString(),
      source: "fallback",
      risk: classifyHeatRisk(fallbackTemp, fallbackTemp + 1.5, 9),
    };
  }
}
