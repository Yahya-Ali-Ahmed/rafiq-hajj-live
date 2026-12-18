import { GoogleGenAI, Type } from "@google/genai";
import {
  buildGlossaryPromptInstruction,
  verifyGlossaryPreservation,
} from "../src/lib/glossaryGuard";
import {
  isSupportedLang,
  isSupportedTranslationPair,
  type LangCode,
} from "../src/lib/languages";
import { checkRateLimit, getClientIp } from "./_rateLimit";
import { parseJsonBody, type ApiRequest, type ApiResponse } from "./_types";

export const DEFAULT_TRANSLATE_MODEL = "gemini-2.5-flash";

export interface TranslateDeps {
  apiKey?: string;
  generateFn?: (params: {
    model: string;
    prompt: string;
    audioBase64?: string;
    audioMimeType?: string;
    text?: string;
  }) => Promise<{
    sourceTranscript: string;
    translatedText: string;
    groupTranslations?: Record<string, string>;
    inputTokens?: number;
    outputTokens?: number;
  }>;
}

interface TranslateRequestBody {
  sourceLang?: string;
  targetLang?: string;
  text?: string;
  audioBase64?: string;
  audioMimeType?: string;
  groupTargetLangs?: string[];
}

export async function handleTranslateRequest(
  req: ApiRequest,
  res: ApiResponse,
  deps: TranslateDeps = {}
): Promise<void> {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "METHOD_NOT_ALLOWED", message: "Use POST /api/translate" });
    return;
  }

  const ip = getClientIp(req);
  const rate = checkRateLimit(`tr:${ip}`, 40, 60_000);
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSec));
    res.status(429).json({
      error: "RATE_LIMITED",
      message: "Translation rate limit reached. Wait briefly.",
      retryAfterSec: rate.retryAfterSec,
    });
    return;
  }

  const body = parseJsonBody<TranslateRequestBody>(req.body);
  const sourceLang = body.sourceLang ?? "ar";
  const targetLang = body.targetLang ?? "tr";
  const rawText = typeof body.text === "string" ? body.text.trim() : "";
  const audioBase64 = typeof body.audioBase64 === "string" ? body.audioBase64.trim() : "";
  const audioMimeType = body.audioMimeType || "audio/webm";

  if (!isSupportedLang(sourceLang) || !isSupportedLang(targetLang) || !isSupportedTranslationPair(sourceLang, targetLang)) {
    res.status(400).json({
      error: "INVALID_LANGUAGE_PAIR",
      message: "Choose two different supported languages.",
    });
    return;
  }

  if (!rawText && !audioBase64) {
    res.status(400).json({
      error: "EMPTY_INPUT",
      message: "Provide either text or base64 audio to translate.",
    });
    return;
  }

  const apiKey = deps.apiKey ?? process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error: "SERVER_MISCONFIGURED",
      message: "GEMINI_API_KEY is not configured on the server.",
    });
    return;
  }

  const model = process.env.GEMINI_TRANSLATE_MODEL || DEFAULT_TRANSLATE_MODEL;
  const extraLangs = (body.groupTargetLangs ?? []).filter(
    (l): l is LangCode => isSupportedLang(l) && l !== sourceLang
  );
  const sysInstruction = buildGlossaryPromptInstruction(
    sourceLang as LangCode,
    targetLang as LangCode
  );
  const groupDirective = extraLangs.length
    ? `\nAlso provide translations for these group broadcast languages in groupTranslations: ${extraLangs.join(", ")}. Preserve all Manasik glossary terms in every language.`
    : "";

  const startMs = Date.now();
  try {
    let sourceTranscript = rawText;
    let translatedText = "";
    let groupTranslations: Record<string, string> = {};
    let inputTokens = 0;
    let outputTokens = 0;

    if (deps.generateFn) {
      const result = await deps.generateFn({
        model,
        prompt: sysInstruction + groupDirective,
        audioBase64: audioBase64 || undefined,
        audioMimeType,
        text: rawText || undefined,
      });
      sourceTranscript = result.sourceTranscript;
      translatedText = result.translatedText;
      groupTranslations = result.groupTranslations ?? {};
      inputTokens = result.inputTokens ?? 0;
      outputTokens = result.outputTokens ?? 0;
    } else {
      const ai = new GoogleGenAI({ apiKey });
      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (audioBase64) {
        parts.push({ inlineData: { mimeType: audioMimeType, data: audioBase64 } });
        parts.push({
          text: `Transcribe the spoken ${sourceLang} audio accurately in sourceTranscript, and translate it to ${targetLang} in translatedText.${groupDirective}`,
        });
      } else {
        parts.push({
          text: `Translate this ${sourceLang} utterance to ${targetLang}:\n"""${rawText}"""${groupDirective}`,
        });
      }

      const properties: Record<string, { type: Type; description?: string }> = {
        sourceTranscript: {
          type: Type.STRING,
          description: `Accurate transcript in ${sourceLang}`,
        },
        translatedText: {
          type: Type.STRING,
          description: `Faithful translation in ${targetLang} preserving Manasik terms`,
        },
      };

      if (extraLangs.length > 0) {
        properties.groupTranslationsJson = {
          type: Type.STRING,
          description: `JSON object string mapping language codes (${extraLangs.join(",")}) to translated strings`,
        };
      }

      let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
      let lastErr: unknown = null;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          response = await ai.models.generateContent({
            model: attempt === 3 ? "gemini-flash-latest" : model,
            contents: [{ role: "user", parts }],
            config: {
              systemInstruction: sysInstruction,
              temperature: 0,
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties,
                required: ["sourceTranscript", "translatedText"],
              },
            },
          });
          break;
        } catch (e) {
          lastErr = e;
          const m = e instanceof Error ? e.message : String(e);
          if (m.includes("503") || m.includes("429") || m.includes("UNAVAILABLE")) {
            await new Promise((r) => setTimeout(r, attempt * 1000));
            continue;
          }
          throw e;
        }
      }
      if (!response) throw lastErr ?? new Error("Upstream Gemini unavailable");

      const parsed = JSON.parse(response.text || "{}") as {
        sourceTranscript?: string;
        translatedText?: string;
        groupTranslationsJson?: string;
      };
      sourceTranscript = (parsed.sourceTranscript ?? rawText).trim();
      translatedText = (parsed.translatedText ?? "").trim();
      if (parsed.groupTranslationsJson) {
        try {
          groupTranslations = JSON.parse(parsed.groupTranslationsJson) as Record<string, string>;
        } catch {
          groupTranslations = {};
        }
      }
      inputTokens = response.usageMetadata?.promptTokenCount ?? 0;
      outputTokens = response.usageMetadata?.candidatesTokenCount ?? 0;
    }

    const latencyMs = Date.now() - startMs;
    const glossaryVerification = verifyGlossaryPreservation(
      sourceTranscript,
      translatedText,
      sourceLang as LangCode,
      targetLang as LangCode
    );

    res.status(200).json({
      sourceTranscript,
      translatedText,
      groupTranslations,
      glossaryVerification,
      model,
      latencyMs,
      usage: { inputTokens, outputTokens },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Translation failed";
    res.status(502).json({
      error: "TRANSLATION_FAILED",
      message: message.replace(/AIza[0-9A-Za-z_-]+/g, "[REDACTED]"),
    });
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleTranslateRequest(req, res);
}
