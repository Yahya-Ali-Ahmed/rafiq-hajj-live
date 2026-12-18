import manasikData from "../glossary/manasik.json";
import { getLanguageMeta, type LangCode } from "./languages";

export interface ManasikTerm {
  id: string;
  category: "pillar" | "site" | "ritual" | "state" | "supplication";
  arabic: string;
  arabicAliases: string[];
  canonical: Record<LangCode, string[]>;
  forbiddenLiteralizations: string[];
  brief: Record<"en" | "tr" | "ar" | "ur" | "id", string>;
}

export interface GlossaryVerificationResult {
  expectedTerms: ManasikTerm[];
  preservedTerms: string[];
  missedTerms: string[];
  forbiddenHits: Array<{ termId: string; phrase: string }>;
  preservationRate: number;
  passed: boolean;
}

export const MANASIK_TERMS: ManasikTerm[] =
  manasikData.terms as ManasikTerm[];

/**
 * Normalize text for deterministic glossary matching across Arabic, Turkish,
 * Urdu, Indonesian, English, Bengali, Persian, and Hausa.
 */
export function normalizeForGlossary(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "") // Arabic diacritics
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[\u0300-\u036f]/g, "") // Latin combining accents (â, î, ü -> a, i, u)
    .replace(/['’`ʻ]/g, "'")
    .replace(/İ/g, "i")
    .replace(/I/g, "i")
    .toLowerCase();
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsSurfaceForm(normalizedText: string, rawCandidate: string): boolean {
  const normCandidate = normalizeForGlossary(rawCandidate).trim();
  if (!normCandidate) return false;
  if (normalizedText.includes(normCandidate)) {
    return true;
  }
  // Also match without apostrophes (e.g., "sa'y" vs "say", "Ka'bah" vs "Kabah")
  const noQuoteText = normalizedText.replace(/'/g, "");
  const noQuoteCand = normCandidate.replace(/'/g, "");
  return noQuoteCand.length >= 3 && noQuoteText.includes(noQuoteCand);
}

export function extractExpectedTerms(
  sourceText: string,
  sourceLang: LangCode
): ManasikTerm[] {
  const normSource = normalizeForGlossary(sourceText);
  const matched: ManasikTerm[] = [];

  for (const term of MANASIK_TERMS) {
    const candidates =
      sourceLang === "ar"
        ? [...term.arabicAliases, ...(term.canonical.ar ?? [])]
        : [...(term.canonical[sourceLang] ?? []), ...(term.canonical.en ?? [])];

    if (candidates.some((cand) => containsSurfaceForm(normSource, cand))) {
      matched.push(term);
    }
  }

  return matched;
}

export function verifyGlossaryPreservation(
  sourceText: string,
  translatedText: string,
  sourceLang: LangCode,
  targetLang: LangCode,
  explicitExpectedIds?: string[]
): GlossaryVerificationResult {
  const expectedTerms = explicitExpectedIds?.length
    ? MANASIK_TERMS.filter((t) => explicitExpectedIds.includes(t.id))
    : extractExpectedTerms(sourceText, sourceLang);

  const normTranslated = normalizeForGlossary(translatedText);
  const preservedTerms: string[] = [];
  const missedTerms: string[] = [];
  const forbiddenHits: Array<{ termId: string; phrase: string }> = [];

  for (const term of expectedTerms) {
    const targetForms =
      targetLang === "ar"
        ? [...term.arabicAliases, ...(term.canonical.ar ?? [])]
        : term.canonical[targetLang] ?? term.canonical.en;

    const isPreserved = targetForms.some((form) =>
      containsSurfaceForm(normTranslated, form)
    );

    if (isPreserved) {
      preservedTerms.push(term.id);
    } else {
      missedTerms.push(term.id);
    }

    for (const forbidden of term.forbiddenLiteralizations) {
      const normForb = normalizeForGlossary(forbidden);
      const regex = new RegExp(`(^|[^\\p{L}])${escapeRegExp(normForb)}([^\\p{L}]|$)`, "u");
      if (regex.test(normTranslated)) {
        forbiddenHits.push({ termId: term.id, phrase: forbidden });
      }
    }
  }

  const total = expectedTerms.length;
  const preservationRate = total === 0 ? 1 : preservedTerms.length / total;
  const passed = missedTerms.length === 0 && forbiddenHits.length === 0;

  return {
    expectedTerms,
    preservedTerms,
    missedTerms,
    forbiddenHits,
    preservationRate,
    passed,
  };
}

export function buildGlossaryPromptInstruction(
  sourceLang: LangCode,
  targetLang: LangCode
): string {
  const srcMeta = getLanguageMeta(sourceLang);
  const dstMeta = getLanguageMeta(targetLang);

  const glossaryRows = MANASIK_TERMS.map((t) => {
    const srcTerm =
      sourceLang === "ar" ? t.arabic : t.canonical[sourceLang]?.[0] ?? t.arabic;
    const dstTerm =
      targetLang === "ar" ? t.arabic : t.canonical[targetLang]?.[0] ?? t.canonical.en[0];
    return `- ${srcTerm} -> ${dstTerm}`;
  }).join("\n");

  return [
    `You are Rafiq (رفيق), a real-time Hajj & Umrah pilgrim interpreter translating from ${srcMeta.englishName} (${srcMeta.code}) to ${dstMeta.englishName} (${dstMeta.code}).`,
    `Output natural, respectful, concise speech/text in ${dstMeta.englishName} ONLY.`,
    `MANASIK GLOSSARY PROTECTION RULES:`,
    `1. Preserve Islamic pilgrimage terms accurately using these canonical forms—NEVER literalize them (e.g., never translate ihram as "prohibition", sa'y as "effort", jamarat as "hot embers", wuquf as "parking", rawdah as "kindergarten"):`,
    glossaryRows,
    `2. Do not add commentary or explanations unless asked; translate meaning directly and clearly for pilgrims and Haramain staff.`,
  ].join("\n");
}
