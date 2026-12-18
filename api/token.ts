import { GoogleGenAI, Modality } from "@google/genai";
import { buildGlossaryPromptInstruction } from "../src/lib/glossaryGuard";
import { isSupportedLang, isSupportedTranslationPair, type LangCode } from "../src/lib/languages";
import { checkRateLimit, getClientIp } from "./_rateLimit";
import { parseJsonBody, type ApiRequest, type ApiResponse } from "./_types";

export const DEFAULT_LIVE_MODEL = "gemini-4-live";

export interface TokenDeps {
  apiKey?: string;
  createTokenFn?: (params: {
    model: string;
    systemInstruction: string;
    expireTime: string;
    newSessionExpireTime: string;
  }) => Promise<{ name?: string; expireTime?: string }>;
}

export async function handleTokenRequest(
  req: ApiRequest,
  res: ApiResponse,
  deps: TokenDeps = {}
): Promise<void> {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "METHOD_NOT_ALLOWED", message: "Use POST /api/token" });
    return;
  }

  const ip = getClientIp(req);
  const rate = checkRateLimit(ip, 20, 60_000);
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSec));
    res.status(429).json({
      error: "RATE_LIMITED",
      message: "Too many live session requests. Please wait a moment.",
      retryAfterSec: rate.retryAfterSec,
    });
    return;
  }

  const body = parseJsonBody<{ sourceLang?: string; targetLang?: string }>(req.body);
  const sourceLang = body.sourceLang ?? "ar";
  const targetLang = body.targetLang ?? "tr";

  if (!isSupportedLang(sourceLang) || !isSupportedLang(targetLang) || !isSupportedTranslationPair(sourceLang, targetLang)) {
    res.status(400).json({
      error: "INVALID_LANGUAGE_PAIR",
      message: "Choose two different supported languages.",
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

  const model = process.env.GEMINI_LIVE_MODEL || DEFAULT_LIVE_MODEL;
  const now = Date.now();
  const newSessionExpireTime = new Date(now + 60_000).toISOString();
  const expireTime = new Date(now + 15 * 60_000).toISOString();
  const systemInstruction = buildGlossaryPromptInstruction(
    sourceLang as LangCode,
    targetLang as LangCode
  );

  try {
    let tokenResult: { name?: string; expireTime?: string };

    if (deps.createTokenFn) {
      tokenResult = await deps.createTokenFn({
        model,
        systemInstruction,
        expireTime,
        newSessionExpireTime,
      });
    } else {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { apiVersion: "v1alpha" },
      });
      tokenResult = await ai.authTokens.create({
        config: {
          uses: 1,
          newSessionExpireTime,
          expireTime,
          liveConnectConstraints: {
            model,
            config: {
              responseModalities: [Modality.AUDIO],
              temperature: 0,
              systemInstruction,
              inputAudioTranscription: {},
              outputAudioTranscription: {},
            },
          },
        },
      });
    }

    if (!tokenResult.name) {
      res.status(502).json({
        error: "TOKEN_MINT_FAILED",
        message: "Gemini authTokens.create did not return an ephemeral token.",
      });
      return;
    }

    res.status(200).json({
      token: tokenResult.name,
      expireTime: tokenResult.expireTime ?? expireTime,
      model,
      sourceLang,
      targetLang,
      rateLimitRemaining: rate.remaining,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create ephemeral token";
    res.status(502).json({
      error: "UPSTREAM_GEMINI_ERROR",
      message: message.replace(/AIza[0-9A-Za-z_-]+/g, "[REDACTED]"),
    });
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  await handleTokenRequest(req, res);
}
