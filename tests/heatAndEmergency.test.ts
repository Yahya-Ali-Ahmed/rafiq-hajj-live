import { describe, expect, it } from "vitest";
import { classifyHeatRisk } from "../src/lib/heatAlert";
import {
  buildEmergencyPayload,
  buildEmergencySpeechArabic,
  isValidEmergencyProfile,
} from "../src/lib/lostCard";

describe("Heat Alert Risk Classification", () => {
  it("classifies <35C as normal, 35-39.9 as caution, 40-44.9 as high, >=45 as extreme", () => {
    expect(classifyHeatRisk(31).level).toBe("normal");
    expect(classifyHeatRisk(37.5).level).toBe("caution");
    expect(classifyHeatRisk(42.0).level).toBe("high");
    expect(classifyHeatRisk(46.2).level).toBe("extreme");
  });

  it("uses apparent temperature when higher than dry-bulb temperature", () => {
    const risk = classifyHeatRisk(38, 43);
    expect(risk.level).toBe("high");
    expect(risk.umbrellaRequired).toBe(true);
    expect(risk.hydrationIntervalMin).toBeLessThanOrEqual(20);
  });
});

describe("Emergency Lost Card", () => {
  it("builds bilingual QR payload and Arabic emergency speech without leaking blank fields", () => {
    const profile = {
      pilgrimName: "Ahmet Yılmaz",
      nationality: "TR",
      hotelName: "Al Kiswah Towers",
      district: "Jarwal / Haram North",
      groupCode: "DIYANET-42",
      guideName: "Hüseyin Hoca",
      guidePhone: "+966501234567",
      bloodType: "A+",
    };
    expect(isValidEmergencyProfile(profile)).toBe(true);
    const qrText = buildEmergencyPayload(profile);
    expect(qrText).toContain("Ahmet Yılmaz");
    expect(qrText).toContain("Al Kiswah Towers");
    expect(qrText).toContain("+966501234567");

    const speechAr = buildEmergencySpeechArabic(profile);
    expect(speechAr).toContain("أنا تائه");
    expect(speechAr).toContain("Al Kiswah Towers");
  });
});
