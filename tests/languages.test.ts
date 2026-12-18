import { describe, expect, it } from "vitest";
import {
  getDirection,
  getLanguageMeta,
  isSupportedTranslationPair,
  SUPPORTED_LANGUAGES,
  UI_LOCALES,
} from "../src/lib/languages";

describe("Language & RTL/LTR Selection", () => {
  it("marks Arabic and Urdu as RTL and Turkish, Indonesian, English as LTR", () => {
    expect(getDirection("ar")).toBe("rtl");
    expect(getDirection("ur")).toBe("rtl");
    expect(getDirection("fa")).toBe("rtl");
    expect(getDirection("tr")).toBe("ltr");
    expect(getDirection("id")).toBe("ltr");
    expect(getDirection("en")).toBe("ltr");
  });

  it("includes required UI locales (ar, tr, en, ur, id) and extended speech languages", () => {
    expect(UI_LOCALES).toEqual(["ar", "tr", "en", "ur", "id"]);
    const codes = SUPPORTED_LANGUAGES.map((l) => l.code);
    expect(codes).toEqual(
      expect.arrayContaining(["ar", "tr", "ur", "id", "en", "bn", "fa", "ha"])
    );
  });

  it("rejects identical source and target or unknown codes", () => {
    expect(isSupportedTranslationPair("ar", "tr")).toBe(true);
    expect(isSupportedTranslationPair("ur", "ar")).toBe(true);
    expect(isSupportedTranslationPair("ar", "ar")).toBe(false);
    expect(getLanguageMeta("tr").bcp47).toBe("tr-TR");
  });
});
