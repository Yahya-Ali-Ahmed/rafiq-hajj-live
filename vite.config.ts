import fs from "node:fs";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { handleTokenRequest } from "./api/token";
import { handleTranslateRequest } from "./api/translate";
import { handleRoomRequest } from "./api/room";
import type { ApiRequest, ApiResponse } from "./api/_types";

function loadLocalGeminiKey(): void {
  if (process.env.GEMINI_API_KEY) return;
  const candidates = [
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "../_PM/.secrets/gemini.env"),
  ];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    const raw = fs.readFileSync(file, "utf8");
    const match = raw.match(/GEMINI_API_KEY\s*=\s*["']?([^\r\n"']+)/);
    if (match?.[1]) {
      process.env.GEMINI_API_KEY = match[1].trim();
      return;
    }
  }
}

function attachDevApiMiddleware(
  middlewares: {
    use: (
      path: string,
      fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void
    ) => void;
  }
): void {
  loadLocalGeminiKey();

  const adapt = async (
    req: IncomingMessage,
    res: ServerResponse,
    handler: (a: ApiRequest, b: ApiResponse) => Promise<void>
  ) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const rawBody = Buffer.concat(chunks).toString("utf8");
    const urlObj = new URL(req.url || "/", "http://localhost");
    const query: Record<string, string> = {};
    urlObj.searchParams.forEach((v, k) => {
      query[k] = v;
    });

    const apiReq: ApiRequest = {
      method: req.method,
      headers: req.headers as Record<string, string | string[] | undefined>,
      query,
      body: rawBody,
    };
    const apiRes: ApiResponse = {
      setHeader(name, value) {
        res.setHeader(name, value);
        return apiRes;
      },
      status(code) {
        res.statusCode = code;
        return apiRes;
      },
      json(payload) {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.end(JSON.stringify(payload));
        return apiRes;
      },
      end() {
        res.end();
        return apiRes;
      },
    };
    await handler(apiReq, apiRes);
  };

  middlewares.use("/api/token", (req, res) => {
    void adapt(req, res, (a, b) => handleTokenRequest(a, b));
  });
  middlewares.use("/api/translate", (req, res) => {
    void adapt(req, res, (a, b) => handleTranslateRequest(a, b));
  });
  middlewares.use("/api/room", (req, res) => {
    void adapt(req, res, (a, b) => handleRoomRequest(a, b));
  });
}

function rafiqLocalApiPlugin(): Plugin {
  return {
    name: "rafiq-local-api",
    configureServer(server) {
      attachDevApiMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachDevApiMiddleware(server.middlewares);
    },
  };
}

export default defineConfig(({ mode }) => {
  const base = mode === "gh-pages" ? "/rafiq-hajj-live/" : "/";
  return {
    base,
    plugins: [
      react(),
      rafiqLocalApiPlugin(),
      VitePWA({
        registerType: "autoUpdate",
        includeAssets: ["icons/rafiq-icon.svg", "icons/rafiq-maskable.svg"],
        manifest: {
          name: "Rafiq (رفيق) — Hajj & Umrah Live Companion",
          short_name: "Rafiq رفيق",
          description:
            "Real-time speech-to-speech Hajj & Umrah interpreter with Manasik glossary guard, group broadcast, offline lost card, and Makkah heat alerts.",
          theme_color: "#0f4c3a",
          background_color: "#faf8f3",
          display: "standalone",
          orientation: "portrait",
          start_url: base,
          scope: base,
          icons: [
            {
              src: "icons/rafiq-icon.svg",
              sizes: "any",
              type: "image/svg+xml",
              purpose: "any",
            },
            {
              src: "icons/rafiq-maskable.svg",
              sizes: "any",
              type: "image/svg+xml",
              purpose: "maskable",
            },
          ],
        },
        workbox: {
          globPatterns: ["**/*.{js,css,html,svg,json,woff2}"],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/api\.open-meteo\.com\/.*/i,
              handler: "NetworkFirst",
              options: {
                cacheName: "rafiq-weather-cache",
                expiration: { maxEntries: 5, maxAgeSeconds: 1800 },
              },
            },
          ],
        },
      }),
    ],
  };
});
