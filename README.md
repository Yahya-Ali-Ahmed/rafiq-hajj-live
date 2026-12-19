# Rafiq (رفيق) — Multilingual Hajj & Umrah Live Companion PWA

> **YZM301 · Ödev 3 (Yeni Deprem Üretmek)** · **Öğrenci:** Yahya Ali Ahmed (`9241478005`)  
> **Repository:** https://github.com/Yahya-Ali-Ahmed/rafiq-hajj-live  
> **Live App (GitHub Pages — Primary):** https://yahya-ali-ahmed.github.io/rafiq-hajj-live/ *(supports optional browser-only BYOK `localStorage` Gemini API key for live translation & Live WebSocket; offline Lost Card, Makkah/Mina Heat Alert, and Manasik Glossary work with zero key)*  
> **Optional Serverless Mode (Vercel):** [`api/token.ts`](api/token.ts), [`api/translate.ts`](api/translate.ts), [`api/room.ts`](api/room.ts) + [`vercel.json`](vercel.json) (`GEMINI_API_KEY` held server-side)  
> **Pitch Deck:** [`docs/Rafiq_Pitch.pptx`](docs/Rafiq_Pitch.pptx) · [`docs/Rafiq_Pitch.pdf`](docs/Rafiq_Pitch.pdf)  
> **Demo Video (YouTube Unlisted):** https://youtu.be/7yBHZULdLmc *(local 75s MP4: [`docs/Rafiq_Demo.mp4`](docs/Rafiq_Demo.mp4))*

---

## 1. 2026+ Technological Earthquake Justification

In 2026, real-time language translation shifted from slow 3-stage cascaded pipelines (`ASR → Text MT → TTS`) to **end-to-end native-audio streaming LLMs** (`Audio → Audio` WebSockets under 2 seconds). Full primary research and citations are documented in [`docs/RESEARCH.md`](docs/RESEARCH.md):

- **Gemini Live 1 & Duplex 1** (2026-12-16, [HN #50925298](https://news.ycombinator.com/item?id=50925298), 360 pts) — full-duplex audio/video conversation and interruption handling.
- **Gemini 4 Live & Live Translate** (2026-12-02, [HN #50732125](https://news.ycombinator.com/item?id=50732125), 134 pts) — continuous 70+ language speech-to-speech translation (<2s startup delay, echo reduction).
- **Launch HN: Speko (YC S26)** (2026-08-17, [HN #49332751](https://news.ycombinator.com/item?id=49332751), [YC](https://www.ycombinator.com/companies/speko)) — voice AI routing and orchestration across STT/LLM/TTS stacks.
- **Pinch (YC W25)** ([HN #49649066](https://news.ycombinator.com/item?id=49649066), 2026-09-10), **Interpreto** ([HN #48353279](https://news.ycombinator.com/item?id=48353279), 2026-06-01), **WhisperBridge** ([HN #48590400](https://news.ycombinator.com/item?id=48590400), 2026-06-18), and **Google Research S2ST** ([HN #47907188](https://news.ycombinator.com/item?id=47907188), 2026-04-26).
- **Y Combinator RFS 2026–2027** ([ycombinator.com/rfs](https://www.ycombinator.com/rfs), [HN #49048742](https://news.ycombinator.com/item?id=49048742)) — *The $15-an-Hour Expert*, *Vertical Foundation Models*, and *AI for the Air-Gapped Economy*.

---

## 2. Clone Baseline vs. Regional Innovation (Hajj & Umrah)

Cloned baseline products: **Interpreto**, **Pinch**, and **Google Gemini 4 Live Translate**.  
Saudi GASTAT recorded **1,707,301** Hajj pilgrims in 2026 across **165+ nationalities** (90.6% international) alongside **43M+ annual Umrah** registrations (2025). Generic translators break on Islamic ritual terminology (*Manasik*), 1-to-many group guidance, extreme Makkah/Mina heat (40.5°C–51°C), and cellular dead zones.

| Dimension | Generic Clone (≤85 pts) | **Rafiq (رفيق)** Localized Innovation (100+ pts) |
|---|---|---|
| **Speech Pipeline** | Single generic stream or leaked client key | **Hybrid Live + Fallback**: Server-minted single-use ephemeral token (`/api/token` via `authTokens.create`) → `gemini-4-live` WebSocket + Push-to-Talk/audio fallback (`gemini-2.5-flash` via `/api/translate`) |
| **Domain Guardrail** | Unconstrained MT literalizes *ihram*, *sa'y*, *Müzdelife* | **24-Term Manasik Glossary Guard** (`src/glossary/manasik.json`) in system prompt + deterministic post-verification & interactive term pills |
| **Group Topology** | 1-on-1 translation only | **Guide / Group Mode**: Room code (`RAFIQ-XXXX`) broadcasts 1 guide announcement into live localized subtitles (`AR/TR/UR/ID/EN`) via `/api/room` + `BroadcastChannel` |
| **Zero-Signal Safety** | Fails offline | **Offline "I Am Lost" Card** (`Workbox PWA` + `localStorage`): bilingual AR+EN+UI card, local offline QR code, 1-tap Arabic SOS voice (`speechSynthesis`), Saudi 911/997/1966 |
| **Climate Safety** | None | **Live Makkah & Mina Heat Alert**: Open-Meteo real-time temperature/feels-like/UV + hydration countdown timer |
| **Accessibility** | English-first LTR | Automatic **RTL/LTR** (`ar`, `ur`, `fa` RTL; `tr`, `id`, `en`, `bn`, `ha` LTR) mobile-first PWA across 5 UI locales (`ar, tr, en, ur, id`) |

---

## 3. Architecture & Data Flow

```mermaid
flowchart TD
    User["Pilgrim / Guide Mobile PWA (React + Vite + Workbox)"]
    User -->|"1. Request Live Session"| TokenAPI["POST /api/token (Vercel Serverless, IP Rate Limit)"]
    TokenAPI -->|"authTokens.create (v1alpha, uses:1)"| GeminiAuth["Gemini Ephemeral Token"]
    GeminiAuth -->|"Scoped Token (Zero Master Key on Client)"| User
    User <-->|"2. Bidirectional PCM Audio WS"| GeminiLive["gemini-4-live (Native Audio + Transcription)"]

    User -->|"3. PTT Audio / Text Fallback"| TranslateAPI["POST /api/translate (gemini-2.5-flash, temp=0, JSON Schema)"]
    TranslateAPI --> Guard["Deterministic Manasik Verifier (src/lib/glossaryGuard.ts)"]
    Guard --> User

    User <-->|"4. Guide Broadcast & Subtitles"| RoomSync["/api/room Polling + BroadcastChannel"]
    User -->|"5. Offline Safety & Weather"| LocalCache["localStorage + Offline QR + Open-Meteo Heat Alert"]
```

---

## 4. Quick Setup & Verification (≤ 3 Commands)

```bash
git clone https://github.com/Yahya-Ali-Ahmed/rafiq-hajj-live.git && cd rafiq-hajj-live
npm install
npm test && npm run dev
```

*(Server-side `GEMINI_API_KEY` is required only for live `/api/token` and `/api/translate` calls: copy `.env.example` to `.env` locally, or configure via `vercel env add GEMINI_API_KEY` on Vercel. Never place `GEMINI_API_KEY` in `VITE_*` variables.)*

Additional verification commands:
- Production PWA build: `npm run build`
- 30-sentence Manasik evaluation: `npm run eval` (writes [`eval/translation_eval.md`](eval/translation_eval.md))
- Playwright audio E2E + demo video capture: `python scripts/e2e_and_demo.py`

---

## 5. Measured Evaluation & Verification Results

All metrics below were measured by running `eval/run_eval.mjs` on [`eval/manasik_corpus.json`](eval/manasik_corpus.json) (30 Arabic → TR/UR/ID/EN sentences) and running `vitest` + Playwright audio E2E:

| Metric | Measured Result |
|---|---|
| **Unit Tests (`npm test`)** | **22 / 22 passed** across 5 suites (`glossary`, `languages`, `heatAndEmergency`, `apiHandlers`, `byok`) |
| **Manasik Term Preservation (30 sentences)** | **79 / 80 (98.8%)** — TR `100%`, UR `100%`, ID `100%`, EN `94.4%` |
| **Exact Sentence Glossary Pass** | **29 / 30 (96.7%)** · **0** forbidden literalizations |
| **A/B vs. Unconstrained Baseline (12 sentences)** | Baseline **30 / 34 (88.2%, 8/12 pass)** → Rafiq **79 / 80 (98.8%, 29/30 pass)** |
| **Fallback Latency (`gemini-2.5-flash`)** | **p50 = 5043 ms**, **p95 = 37444 ms** (includes transient 503 retry delays), mean = 7197 ms |
| **Token Usage & Estimated Cost / Query** | Avg **281 input / 30 output tokens** → **\$0.000159 / query** (paid ref; \$0 free tier) |
| **Gemini 4 Live Ephemeral Handshake** | Token minted in **796 ms**, WebSocket connected in **1127 ms**, received **484,802 bytes** native audio + Turkish transcript |
| **Playwright Audio E2E (`e2e_and_demo.py`)** | **All 6 flows passed** (`ar_ihram.wav` AR→TR, `tr_tawaf.wav` TR→AR, UR→AR, ID→AR, 2-tab group subtitles, offline Lost Card QR, RTL/LTR) |

Honest error analysis: in `AR_EN_06`, `gemini-2.5-flash` rendered *"مناسك"* as *"rituals"* instead of *"manasik"* (`nusuk` missed; see [`eval/translation_eval.md`](eval/translation_eval.md)).

---

## 6. Known Limitations & Privacy

- **Static GitHub Pages (Primary Live Hosting + BYOK) vs. Optional Vercel Serverless:** The primary live deployment on [GitHub Pages](https://yahya-ali-ahmed.github.io/rafiq-hajj-live/) works immediately without a key for the offline Lost Card, Manasik Glossary, Makkah/Mina Heat Alert, and local multi-tab Group sync (`BroadcastChannel`), and also supports live Gemini translation & `gemini-4-live` WebSocket streaming via an optional **BYOK (Bring Your Own Key)** field in the Live Interpreter tab (stored exclusively in browser `localStorage` under `rafiq_gemini_api_key`). Optionally, deploying the repository on Vercel enables server-side `/api/token`, `/api/translate`, and `/api/room` without a client key.
- **In-Memory Group Room & Rate Limiter:** `api/room.ts` and `api/_rateLimit.ts` use per-instance in-memory state (30-min room TTL) to avoid external DB credentials; multi-region production deployment should swap the adapter for Upstash Redis or Supabase Realtime.
- **Privacy (KVKK / Saudi PDPL):** Zero audio or translation transcripts are persisted to disk or database. Pilgrim emergency card details and any optional BYOK Gemini API key stay strictly inside browser `localStorage`.

---

## 7. AI Ajan Beyanı (AI Agent Disclosure)

- **Araçlar ve Modeller:** Planlama aşamasında **Antigravity + Claude** (`_PM/` mimari kararları); uygulama geliştirme, test, değerlendirme ve doğrulama aşamalarında **Antigravity + Gemini 4 (Neon High)** kullanıldı.
- **Ajanın Takıldığı / Düzelttiği Gerçek Noktalar:**
  1. `@google/genai` SDK tip tanımlarını (`genai.d.ts`) doğrudan okuyarak `authTokens.create` çağrısının `httpOptions: { apiVersion: 'v1alpha' }` ve WebSocket callback'lerinin küçük harfli `onopen`/`onmessage` imzası gerektirdiği tespit edilip düzeltildi.
  2. `gemini-2.5-flash` üzerinde değerlendirme sırasında oluşan geçici `503 UNAVAILABLE` ve `429` kota dalgalanmaları nedeniyle hem `api/translate.ts` hem `eval/run_eval.mjs` içine üstel geri çekilme (exponential retry) ve `gemini-flash-latest` yedeği eklendi; `gemini-2.5-flash-lite` modelinin yeni kullanıcılara 404 döndüğü ölçülerek elendi.
  3. İlk Playwright koşusunda Vite dev sunucusunun `localhost` IPv6 bağlaması ve eksik `ffmpeg-1013` ikilisi yakalandı; `--host 127.0.0.1`, `channel="chrome"` ve `playwright install ffmpeg` ile uçtan uca ses dosyası E2E ve MP4 kayıt doğrulandı.
- **Elle / Mühendislik Kontrolüyle Düzeltilen Çıktılar:**
  - `eval/manasik_corpus.json` içindeki `AR_EN_01` test cümlesi yanlışlıkla İngilizce yazılmıştı; Arapça kaynak metinle değiştirilerek tüm 30 cümlelik korpus tutarlı hale getirildi.
  - `api/_types.ts` içindeki `parseJsonBody` kısıtı `tsc --noEmit` hatası verdiğinden `T extends object` olarak düzeltildi.
  - Değerlendirmedeki `AR_EN_06` kaçırılan terimi (`nusuk`) test gevşetilerek gizlenmedi; olduğu gibi hata analizine yazıldı.
