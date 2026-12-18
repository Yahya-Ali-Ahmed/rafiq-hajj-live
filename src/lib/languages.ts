export type LangCode = "ar" | "tr" | "ur" | "id" | "en" | "bn" | "fa" | "ha";
export type UiLocale = "ar" | "tr" | "en" | "ur" | "id";
export type TextDirection = "rtl" | "ltr";

export interface LanguageMeta {
  code: LangCode;
  nativeName: string;
  englishName: string;
  bcp47: string;
  dir: TextDirection;
  isUiLocale: boolean;
}

export const UI_LOCALES: readonly UiLocale[] = ["ar", "tr", "en", "ur", "id"];

export const SUPPORTED_LANGUAGES: readonly LanguageMeta[] = [
  {
    code: "ar",
    nativeName: "العربية (السعودية / الحجاز)",
    englishName: "Arabic (Saudi/Hijazi)",
    bcp47: "ar-SA",
    dir: "rtl",
    isUiLocale: true,
  },
  {
    code: "tr",
    nativeName: "Türkçe",
    englishName: "Turkish",
    bcp47: "tr-TR",
    dir: "ltr",
    isUiLocale: true,
  },
  {
    code: "ur",
    nativeName: "اردو",
    englishName: "Urdu",
    bcp47: "ur-PK",
    dir: "rtl",
    isUiLocale: true,
  },
  {
    code: "id",
    nativeName: "Bahasa Indonesia",
    englishName: "Indonesian",
    bcp47: "id-ID",
    dir: "ltr",
    isUiLocale: true,
  },
  {
    code: "en",
    nativeName: "English",
    englishName: "English",
    bcp47: "en-US",
    dir: "ltr",
    isUiLocale: true,
  },
  {
    code: "bn",
    nativeName: "বাংলা",
    englishName: "Bengali",
    bcp47: "bn-BD",
    dir: "ltr",
    isUiLocale: false,
  },
  {
    code: "fa",
    nativeName: "فارسی",
    englishName: "Persian",
    bcp47: "fa-IR",
    dir: "rtl",
    isUiLocale: false,
  },
  {
    code: "ha",
    nativeName: "Hausa",
    englishName: "Hausa",
    bcp47: "ha-NG",
    dir: "ltr",
    isUiLocale: false,
  },
];

const LANG_MAP = new Map<string, LanguageMeta>(
  SUPPORTED_LANGUAGES.map((lang) => [lang.code, lang])
);

export function isSupportedLang(code: string): code is LangCode {
  return LANG_MAP.has(code);
}

export function getLanguageMeta(code: LangCode): LanguageMeta {
  const found = LANG_MAP.get(code);
  if (!found) {
    throw new Error(`Unsupported language code: ${code}`);
  }
  return found;
}

export function getDirection(code: LangCode): TextDirection {
  return getLanguageMeta(code).dir;
}

export function isSupportedTranslationPair(
  sourceLang: string,
  targetLang: string
): boolean {
  return (
    isSupportedLang(sourceLang) &&
    isSupportedLang(targetLang) &&
    sourceLang !== targetLang
  );
}
