import { GoogleGenAI, Modality, Type, type LiveServerMessage, type Session } from "@google/genai";
import {
  buildGlossaryPromptInstruction,
  verifyGlossaryPreservation,
  type GlossaryVerificationResult,
} from "./glossaryGuard";
import { getLanguageMeta, isSupportedLang, type LangCode } from "./languages";

export const RAFIQ_GEMINI_KEY_STORAGE = "rafiq_gemini_api_key";
export const DEFAULT_BYOK_TRANSLATE_MODEL = "gemini-2.5-flash";
export const DEFAULT_BYOK_LIVE_MODEL = "gemini-4-live";

export function getByokGeminiKey(): string {
  try {
    if (typeof localStorage === "undefined") return "";
    return (localStorage.getItem(RAFIQ_GEMINI_KEY_STORAGE) ?? "").trim();
  } catch {
    return "";
  }
}

export function setByokGeminiKey(key: string): void {
  try {
    if (typeof localStorage === "undefined") return;
    const clean = key.trim();
    if (!clean) {
      localStorage.removeItem(RAFIQ_GEMINI_KEY_STORAGE);
    } else {
      localStorage.setItem(RAFIQ_GEMINI_KEY_STORAGE, clean);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function clearByokGeminiKey(): void {
  setByokGeminiKey("");
}

export interface TranslationTurn {
  id: string;
  mode: "live-audio" | "ptt-flash" | "text-flash";
  sourceLang: LangCode;
  targetLang: LangCode;
  sourceText: string;
  translatedText: string;
  groupTranslations?: Record<string, string>;
  glossaryVerification: GlossaryVerificationResult;
  latencyMs: number;
  createdAtIso: string;
}

export interface TokenResponse {
  token: string;
  expireTime: string;
  model: string;
  sourceLang: LangCode;
  targetLang: LangCode;
}

export interface TranslateApiResponse {
  sourceTranscript: string;
  translatedText: string;
  groupTranslations?: Record<string, string>;
  glossaryVerification: GlossaryVerificationResult;
  model: string;
  latencyMs: number;
  usage?: { inputTokens: number; outputTokens: number };
}

export type LiveConnectionState =
  | "idle"
  | "connecting"
  | "connected"
  | "fallback"
  | "error";

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function float32ToPcm16Base64(float32: Float32Array): string {
  const pcm16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    pcm16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return arrayBufferToBase64(pcm16.buffer);
}

export function speakWithBrowserTts(text: string, lang: LangCode): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  if (!text.trim()) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = getLanguageMeta(lang).bcp47;
    utterance.rate = 0.96;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Browser speech synthesis may be blocked in headless environments
  }
}

export async function requestEphemeralToken(
  sourceLang: LangCode,
  targetLang: LangCode
): Promise<TokenResponse> {
  const res = await fetch("/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sourceLang, targetLang }),
  });

  const contentType = res.headers.get("content-type") || "";
  if (res.status === 404 || !contentType.includes("application/json")) {
    throw new Error("SERVERLESS_API_UNAVAILABLE");
  }
  const data = (await res.json()) as TokenResponse & { error?: string; message?: string };
  if (!res.ok) {
    throw new Error(data.message || data.error || `HTTP_${res.status}`);
  }
  return data;
}

export interface FallbackTranslateParams {
  sourceLang: LangCode;
  targetLang: LangCode;
  text?: string;
  audioBase64?: string;
  audioMimeType?: string;
  groupTargetLangs?: LangCode[];
}

export async function translateDirectlyWithGeminiRest(
  params: FallbackTranslateParams,
  apiKey: string
): Promise<TranslateApiResponse> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error("SERVERLESS_API_UNAVAILABLE");
  }

  const rawText = typeof params.text === "string" ? params.text.trim() : "";
  const audioBase64 = typeof params.audioBase64 === "string" ? params.audioBase64.trim() : "";
  const audioMimeType = params.audioMimeType || "audio/webm";
  const extraLangs = (params.groupTargetLangs ?? []).filter(
    (l): l is LangCode => isSupportedLang(l) && l !== params.sourceLang
  );

  const sysInstruction = buildGlossaryPromptInstruction(
    params.sourceLang,
    params.targetLang
  );
  const groupDirective = extraLangs.length
    ? `\nAlso provide translations for these group broadcast languages in groupTranslations: ${extraLangs.join(", ")}. Preserve all Manasik glossary terms in every language.`
    : "";

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (audioBase64) {
    parts.push({ inlineData: { mimeType: audioMimeType, data: audioBase64 } });
    parts.push({
      text: `Transcribe the spoken ${params.sourceLang} audio accurately in sourceTranscript, and translate it to ${params.targetLang} in translatedText.${groupDirective}`,
    });
  } else {
    parts.push({
      text: `Translate this ${params.sourceLang} utterance to ${params.targetLang}:\n"""${rawText}"""${groupDirective}`,
    });
  }

  const properties: Record<string, { type: Type; description?: string }> = {
    sourceTranscript: {
      type: Type.STRING,
      description: `Accurate transcript in ${params.sourceLang}`,
    },
    translatedText: {
      type: Type.STRING,
      description: `Faithful translation in ${params.targetLang} preserving Manasik terms`,
    },
  };
  if (extraLangs.length > 0) {
    properties.groupTranslationsJson = {
      type: Type.STRING,
      description: `JSON object string mapping language codes (${extraLangs.join(",")}) to translated strings`,
    };
  }

  const startMs = Date.now();
  const model = DEFAULT_BYOK_TRANSLATE_MODEL;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": cleanKey,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: sysInstruction }],
      },
      contents: [{ role: "user", parts }],
      generationConfig: {
        temperature: 0,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties,
          required: ["sourceTranscript", "translatedText"],
        },
      },
    }),
  });

  const payload = (await res.json().catch(() => null)) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    error?: { message?: string };
  } | null;

  if (!res.ok) {
    const errMsg = payload?.error?.message || `HTTP_${res.status}`;
    throw new Error(errMsg.replace(/AIza[0-9A-Za-z_-]+/g, "[REDACTED]"));
  }

  const rawModelText =
    payload?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? "")
      .join("") || "{}";

  const parsed = JSON.parse(rawModelText) as {
    sourceTranscript?: string;
    translatedText?: string;
    groupTranslationsJson?: string;
  };

  const sourceTranscript = (parsed.sourceTranscript ?? rawText).trim();
  const translatedText = (parsed.translatedText ?? "").trim();
  let groupTranslations: Record<string, string> = {};
  if (parsed.groupTranslationsJson) {
    try {
      groupTranslations = JSON.parse(parsed.groupTranslationsJson) as Record<string, string>;
    } catch {
      groupTranslations = {};
    }
  }

  const latencyMs = Math.max(1, Date.now() - startMs);
  const glossaryVerification = verifyGlossaryPreservation(
    sourceTranscript,
    translatedText,
    params.sourceLang,
    params.targetLang
  );

  return {
    sourceTranscript,
    translatedText,
    groupTranslations,
    glossaryVerification,
    model,
    latencyMs,
    usage: {
      inputTokens: payload?.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: payload?.usageMetadata?.candidatesTokenCount ?? 0,
    },
  };
}

export async function translateViaFallbackApi(
  params: FallbackTranslateParams
): Promise<TranslateApiResponse> {
  const res = await fetch("/api/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const contentType = res.headers.get("content-type") || "";
  if (res.status === 404 || !contentType.includes("application/json")) {
    const byokKey = getByokGeminiKey();
    if (byokKey) {
      return translateDirectlyWithGeminiRest(params, byokKey);
    }
    throw new Error("SERVERLESS_API_UNAVAILABLE");
  }
  const data = (await res.json()) as TranslateApiResponse & {
    error?: string;
    message?: string;
  };
  if (!res.ok) {
    throw new Error(data.message || data.error || `HTTP_${res.status}`);
  }
  return data;
}

export class RafiqLiveSessionManager {
  private session: Session | null = null;
  private audioCtx: AudioContext | null = null;
  private micStream: MediaStream | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private playbackCtx: AudioContext | null = null;
  private nextPlayTime = 0;

  private currentInputBuffer = "";
  private currentOutputBuffer = "";
  private turnStartMs = 0;

  async start(params: {
    sourceLang: LangCode;
    targetLang: LangCode;
    onState: (state: LiveConnectionState, detail?: string) => void;
    onTurnComplete: (turn: TranslationTurn) => void;
    onInterim?: (inputText: string, outputText: string) => void;
  }): Promise<void> {
    params.onState("connecting");
    try {
      let apiKeyOrToken: string;
      let model = DEFAULT_BYOK_LIVE_MODEL;

      try {
        const tokenInfo = await requestEphemeralToken(
          params.sourceLang,
          params.targetLang
        );
        apiKeyOrToken = tokenInfo.token;
        model = tokenInfo.model || DEFAULT_BYOK_LIVE_MODEL;
      } catch (tokenErr) {
        const errMsg = tokenErr instanceof Error ? tokenErr.message : "";
        const byokKey = getByokGeminiKey();
        if (errMsg === "SERVERLESS_API_UNAVAILABLE" && byokKey) {
          apiKeyOrToken = byokKey;
        } else {
          throw tokenErr;
        }
      }

      const ai = new GoogleGenAI({
        apiKey: apiKeyOrToken,
        httpOptions: { apiVersion: "v1alpha" },
      });

      this.currentInputBuffer = "";
      this.currentOutputBuffer = "";
      this.turnStartMs = Date.now();

      this.session = await ai.live.connect({
        model,
        config: {
          responseModalities: [Modality.AUDIO],
          temperature: 0,
          systemInstruction: buildGlossaryPromptInstruction(
            params.sourceLang,
            params.targetLang
          ),
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
        callbacks: {
          onopen: () => {
            params.onState("connected", model);
          },
          onmessage: (msg: LiveServerMessage) => {
            const sc = msg.serverContent;
            if (!sc) return;
            if (sc.inputTranscription?.text) {
              this.currentInputBuffer += sc.inputTranscription.text;
            }
            if (sc.outputTranscription?.text) {
              this.currentOutputBuffer += sc.outputTranscription.text;
            }
            if (sc.modelTurn?.parts) {
              for (const part of sc.modelTurn.parts) {
                if (part.text) {
                  this.currentOutputBuffer += part.text;
                }
                if (part.inlineData?.data) {
                  this.playPcmChunk(part.inlineData.data);
                }
              }
            }
            params.onInterim?.(
              this.currentInputBuffer.trim(),
              this.currentOutputBuffer.trim()
            );

            if (sc.turnComplete && (this.currentInputBuffer || this.currentOutputBuffer)) {
              const sourceText = this.currentInputBuffer.trim() || "[Live audio]";
              const translatedText = this.currentOutputBuffer.trim();
              const latencyMs = Math.max(120, Date.now() - this.turnStartMs);
              const verification = verifyGlossaryPreservation(
                sourceText,
                translatedText,
                params.sourceLang,
                params.targetLang
              );
              params.onTurnComplete({
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                mode: "live-audio",
                sourceLang: params.sourceLang,
                targetLang: params.targetLang,
                sourceText,
                translatedText,
                glossaryVerification: verification,
                latencyMs,
                createdAtIso: new Date().toISOString(),
              });
              this.currentInputBuffer = "";
              this.currentOutputBuffer = "";
              this.turnStartMs = Date.now();
            }
          },
          onerror: (err: ErrorEvent) => {
            params.onState("error", err.message || "WebSocket error");
          },
          onclose: () => {
            params.onState("idle");
          },
        },
      });

      await this.startMicCapture();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Live API unavailable";
      params.onState("fallback", msg);
      await this.stop();
      throw err;
    }
  }

  private async startMicCapture(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) return;
    this.micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        sampleRate: 16000,
        echoCancellation: true,
        noiseSuppression: true,
      },
    });
    this.audioCtx = new AudioContext({ sampleRate: 16000 });
    const source = this.audioCtx.createMediaStreamSource(this.micStream);
    this.processorNode = this.audioCtx.createScriptProcessor(4096, 1, 1);
    this.processorNode.onaudioprocess = (event) => {
      if (!this.session) return;
      const samples = event.inputBuffer.getChannelData(0);
      const b64 = float32ToPcm16Base64(samples);
      this.turnStartMs = this.turnStartMs || Date.now();
      this.session.sendRealtimeInput({
        audio: { data: b64, mimeType: "audio/pcm;rate=16000" },
      });
    };
    source.connect(this.processorNode);
    this.processorNode.connect(this.audioCtx.destination);
  }

  private playPcmChunk(base64Pcm: string): void {
    try {
      if (!this.playbackCtx) {
        this.playbackCtx = new AudioContext({ sampleRate: 24000 });
        this.nextPlayTime = this.playbackCtx.currentTime;
      }
      const bytes = base64ToUint8Array(base64Pcm);
      const samples = new Int16Array(bytes.buffer);
      const float32 = new Float32Array(samples.length);
      for (let i = 0; i < samples.length; i++) {
        float32[i] = samples[i] / 32768;
      }
      const buf = this.playbackCtx.createBuffer(1, float32.length, 24000);
      buf.copyToChannel(float32, 0);
      const src = this.playbackCtx.createBufferSource();
      src.buffer = buf;
      src.connect(this.playbackCtx.destination);
      const startAt = Math.max(this.playbackCtx.currentTime, this.nextPlayTime);
      src.start(startAt);
      this.nextPlayTime = startAt + buf.duration;
    } catch {
      // Ignore audio playback errors if autoplay policy blocks context
    }
  }

  async stop(): Promise<void> {
    this.processorNode?.disconnect();
    this.processorNode = null;
    this.micStream?.getTracks().forEach((t) => t.stop());
    this.micStream = null;
    if (this.audioCtx) {
      await this.audioCtx.close().catch(() => undefined);
      this.audioCtx = null;
    }
    if (this.playbackCtx) {
      await this.playbackCtx.close().catch(() => undefined);
      this.playbackCtx = null;
    }
    try {
      this.session?.close();
    } catch {
      // Ignore close error
    }
    this.session = null;
  }
}
