import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ mode }) => {
  const base = mode === "gh-pages" ? "/rafiq-hajj-live/" : "/";
  return {
    base,
    plugins: [
      react(),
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
