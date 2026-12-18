import { describe, expect, it } from "vitest";
import {
  buildGlossaryPromptInstruction,
  extractExpectedTerms,
  verifyGlossaryPreservation,
} from "../src/lib/glossaryGuard";

describe("Manasik Glossary Guard", () => {
  it("extracts Arabic Manasik terms regardless of diacritics or alif forms", () => {
    const terms = extractExpectedTerms(
      "بعد التلبية في الميقات نبدأ الطواف ثم السعي بين الصفا والمروة",
      "ar"
    );
    const ids = terms.map((t) => t.id);
    expect(ids).toContain("talbiyah");
    expect(ids).toContain("miqat");
    expect(ids).toContain("tawaf");
    expect(ids).toContain("say");
    expect(ids).toContain("safa_marwa");
  });

  it("passes when Turkish translation preserves Manasik terms canonically", () => {
    const result = verifyGlossaryPreservation(
      "تجمع الحجاج في عرفات ثم انتقلوا إلى مزدلفة ومنى لرمي الجمرات",
      "Hacılar Arafat'ta toplandı, ardından Müzdelife ve Mina'ya cemerat taşlaması için geçti.",
      "ar",
      "tr"
    );
    expect(result.passed).toBe(true);
    expect(result.preservationRate).toBe(1);
    expect(result.missedTerms).toEqual([]);
    expect(result.forbiddenHits).toEqual([]);
  });

  it("flags literalized mistranslations and dropped ritual terms", () => {
    const result = verifyGlossaryPreservation(
      "أين يقع الميقات لبدء الإحرام والسعي؟",
      "Where is the appointment schedule to start the prohibition and effort?",
      "ar",
      "en"
    );
    expect(result.passed).toBe(false);
    expect(result.missedTerms).toEqual(
      expect.arrayContaining(["miqat", "ihram", "say"])
    );
    expect(result.forbiddenHits.length).toBeGreaterThanOrEqual(2);
  });

  it("verifies Urdu and Indonesian to Arabic preservation", () => {
    const urToAr = verifyGlossaryPreservation(
      "میقات سے احرام باندھ کر عمرہ اور طواف کریں۔",
      "ادخلوا في الإحرام من الميقات وأدوا العمرة والطواف.",
      "ur",
      "ar"
    );
    expect(urToAr.passed).toBe(true);
    expect(urToAr.preservedTerms).toEqual(
      expect.arrayContaining(["miqat", "ihram", "umrah", "tawaf"])
    );

    const idToAr = verifyGlossaryPreservation(
      "Setelah wukuf di Arafah kita menuju Muzdalifah.",
      "بعد الوقوف في عرفات نتوجه إلى مزدلفة.",
      "id",
      "ar"
    );
    expect(idToAr.passed).toBe(true);
  });

  it("builds a deterministic glossary-constrained system prompt", () => {
    const prompt = buildGlossaryPromptInstruction("ar", "tr");
    expect(prompt).toContain("ihram");
    expect(prompt).toContain("Müzdelife");
    expect(prompt).toContain("cemerat");
    expect(prompt).toContain("NEVER literalize");
  });
});
