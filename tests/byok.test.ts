import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearByokGeminiKey,
  getByokGeminiKey,
  RAFIQ_GEMINI_KEY_STORAGE,
  setByokGeminiKey,
  translateViaFallbackApi,
} from "../src/lib/liveClient";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe("GitHub Pages BYOK key storage & fallback routing", () => {
  let memoryStorage: Storage;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    vi.stubGlobal("localStorage", memoryStorage);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("stores, trims, reads, and clears the key solely under rafiq_gemini_api_key", () => {
    expect(RAFIQ_GEMINI_KEY_STORAGE).toBe("rafiq_gemini_api_key");
    expect(getByokGeminiKey()).toBe("");

    setByokGeminiKey("  test-byok-key-123  ");
    expect(memoryStorage.getItem("rafiq_gemini_api_key")).toBe("test-byok-key-123");
    expect(getByokGeminiKey()).toBe("test-byok-key-123");

    clearByokGeminiKey();
    expect(memoryStorage.getItem("rafiq_gemini_api_key")).toBeNull();
    expect(getByokGeminiKey()).toBe("");
  });

  it("throws SERVERLESS_API_UNAVAILABLE when /api/translate returns 404 and no BYOK key is set", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response("<html>404 Not Found</html>", {
        status: 404,
        headers: { "content-type": "text/html" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      translateViaFallbackApi({
        sourceLang: "ar",
        targetLang: "tr",
        text: "أين الميقات؟",
      })
    ).rejects.toThrow("SERVERLESS_API_UNAVAILABLE");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/translate");
  });

  it("routes directly to Gemini REST when /api/translate returns 404 and a BYOK key exists", async () => {
    setByokGeminiKey("byok-client-key-abc");

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response("<html>404 Not Found</html>", {
          status: 404,
          headers: { "content-type": "text/html" },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        sourceTranscript: "أين يقع الميقات لندخل في الإحرام؟",
                        translatedText: "İhrama girmek için mikât nerede bulunuyor?",
                      }),
                    },
                  ],
                },
              },
            ],
            usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 24 },
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          }
        )
      );

    vi.stubGlobal("fetch", fetchMock);

    const result = await translateViaFallbackApi({
      sourceLang: "ar",
      targetLang: "tr",
      text: "أين يقع الميقات لندخل في الإحرام؟",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/translate");

    const [geminiUrl, geminiInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(geminiUrl).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"
    );
    expect((geminiInit.headers as Record<string, string>)["x-goog-api-key"]).toBe(
      "byok-client-key-abc"
    );

    const body = JSON.parse(String(geminiInit.body)) as {
      generationConfig: { temperature: number; responseMimeType: string };
      systemInstruction: { parts: Array<{ text: string }> };
    };
    expect(body.generationConfig.temperature).toBe(0);
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(body.systemInstruction.parts[0]?.text).toContain("MANASIK GLOSSARY PROTECTION RULES");

    expect(result.translatedText).toContain("mikât");
    expect(result.glossaryVerification.passed).toBe(true);
    expect(result.glossaryVerification.preservedTerms).toContain("miqat");
    expect(result.glossaryVerification.preservedTerms).toContain("ihram");
    expect(result.usage).toEqual({ inputTokens: 120, outputTokens: 24 });
  });

  it("uses /api/translate directly when serverless endpoint returns 200 JSON", async () => {
    setByokGeminiKey("byok-client-key-abc");

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          sourceTranscript: "طواف",
          translatedText: "tavaf",
          glossaryVerification: {
            expectedTerms: [],
            preservedTerms: ["tawaf"],
            missedTerms: [],
            forbiddenHits: [],
            preservationRate: 1,
            passed: true,
          },
          model: "gemini-2.5-flash",
          latencyMs: 310,
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await translateViaFallbackApi({
      sourceLang: "ar",
      targetLang: "tr",
      text: "طواف",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/translate");
    expect(result.translatedText).toBe("tavaf");
  });
});
