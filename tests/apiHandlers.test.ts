import { describe, expect, it, vi } from "vitest";
import { checkRateLimit, resetRateLimitStore } from "../api/_rateLimit";
import { handleTokenRequest } from "../api/token";
import { handleTranslateRequest } from "../api/translate";
import { handleRoomRequest, resetRoomStore } from "../api/room";

function createMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: unknown = null;
  const res = {
    setHeader(k: string, v: string) {
      headers[k] = v;
      return res;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return res;
    },
    end() {
      return res;
    },
  };
  return { res, getStatus: () => statusCode, getBody: () => body as Record<string, unknown>, headers };
}

describe("Token API Error Paths & Rate Limiting", () => {
  it("rejects non-POST methods with 405", async () => {
    const mock = createMockRes();
    await handleTokenRequest({ method: "GET", headers: {}, body: {} } as never, mock.res as never);
    expect(mock.getStatus()).toBe(405);
    expect(mock.getBody().error).toBe("METHOD_NOT_ALLOWED");
  });

  it("returns 503 when GEMINI_API_KEY is missing without leaking env", async () => {
    const prev = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    resetRateLimitStore();
    const mock = createMockRes();
    await handleTokenRequest(
      { method: "POST", headers: { "x-forwarded-for": "1.2.3.4" }, body: { sourceLang: "ar", targetLang: "tr" } } as never,
      mock.res as never
    );
    expect(mock.getStatus()).toBe(503);
    expect(mock.getBody().error).toBe("SERVER_MISCONFIGURED");
    if (prev) process.env.GEMINI_API_KEY = prev;
  });

  it("returns 400 on invalid language pair", async () => {
    resetRateLimitStore();
    const mock = createMockRes();
    await handleTokenRequest(
      { method: "POST", headers: { "x-forwarded-for": "1.2.3.5" }, body: { sourceLang: "ar", targetLang: "ar" } } as never,
      mock.res as never,
      { apiKey: "dummy-test-key" }
    );
    expect(mock.getStatus()).toBe(400);
    expect(mock.getBody().error).toBe("INVALID_LANGUAGE_PAIR");
  });

  it("enforces per-IP rate limit and returns 429 when exceeded", () => {
    resetRateLimitStore();
    for (let i = 0; i < 5; i++) {
      expect(checkRateLimit("10.0.0.9", 5, 60_000).allowed).toBe(true);
    }
    const blocked = checkRateLimit("10.0.0.9", 5, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
  });

  it("mints ephemeral token using injected GenAI client and never exposes apiKey", async () => {
    resetRateLimitStore();
    const createMock = vi.fn().mockResolvedValue({
      name: "auth_tokens/ephemeral_12345",
      expireTime: "2026-12-18T21:00:00Z",
    });
    const mock = createMockRes();
    await handleTokenRequest(
      { method: "POST", headers: { "x-forwarded-for": "10.0.0.2" }, body: { sourceLang: "ar", targetLang: "tr" } } as never,
      mock.res as never,
      {
        apiKey: "SECRET_SHOULD_NOT_LEAK",
        createTokenFn: createMock,
      }
    );
    expect(mock.getStatus()).toBe(200);
    expect(mock.getBody().token).toBe("auth_tokens/ephemeral_12345");
    expect(JSON.stringify(mock.getBody())).not.toContain("SECRET_SHOULD_NOT_LEAK");
    expect(createMock).toHaveBeenCalledOnce();
  });
});

describe("Translate Fallback API Validation", () => {
  it("rejects empty text and audio payloads with 400", async () => {
    resetRateLimitStore();
    const mock = createMockRes();
    await handleTranslateRequest(
      { method: "POST", headers: { "x-forwarded-for": "10.0.0.3" }, body: { sourceLang: "ar", targetLang: "tr" } } as never,
      mock.res as never,
      { apiKey: "dummy" }
    );
    expect(mock.getStatus()).toBe(400);
    expect(mock.getBody().error).toBe("EMPTY_INPUT");
  });
});

describe("Group Room Relay API", () => {
  it("publishes guide message and polls messages since cursor", async () => {
    resetRoomStore();
    const postMock = createMockRes();
    await handleRoomRequest(
      {
        method: "POST",
        headers: {},
        query: {},
        body: {
          roomCode: "RAFIQ-7712",
          speakerLang: "ar",
          sourceText: "نبدأ الطواف من الحجر الأسود",
          translations: { tr: "Hacerü'l-Esved'den tavafa başlıyoruz" },
        },
      } as never,
      postMock.res as never
    );
    expect(postMock.getStatus()).toBe(200);

    const getMock = createMockRes();
    await handleRoomRequest(
      { method: "GET", headers: {}, query: { room: "RAFIQ-7712", since: "0" } } as never,
      getMock.res as never
    );
    expect(getMock.getStatus()).toBe(200);
    const msgs = getMock.getBody().messages as Array<{ sourceText: string }>;
    expect(msgs).toHaveLength(1);
    expect(msgs[0].sourceText).toContain("الطواف");
  });
});
