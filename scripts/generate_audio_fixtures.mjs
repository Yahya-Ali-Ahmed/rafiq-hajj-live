import fs from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";

function loadApiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  const candidates = [
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "../_PM/.secrets/gemini.env"),
  ];
  for (const p of candidates) {
    if (!fs.existsSync(p)) continue;
    const raw = fs.readFileSync(p, "utf8");
    const m = raw.match(/GEMINI_API_KEY\s*=\s*["']?([^\r\n"']+)/);
    if (m?.[1]) return m[1].trim();
  }
  throw new Error("Missing GEMINI_API_KEY");
}

function pcmToWav(pcmBuffer, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

async function synth(ai, text, outPath) {
  const resp = await ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ role: "user", parts: [{ text }] }],
    config: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: "Aoede" } },
      },
    },
  });
  const part = resp.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!part?.inlineData?.data) throw new Error("No audio data returned");
  const raw = Buffer.from(part.inlineData.data, "base64");
  const wav = part.inlineData.mimeType?.includes("wav") ? raw : pcmToWav(raw, 24000);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, wav);
  console.log("Wrote audio fixture:", outPath, wav.length, "bytes");
}

async function main() {
  const ai = new GoogleGenAI({ apiKey: loadApiKey() });
  await synth(
    ai,
    "أين يقع الميقات لندخل في الإحرام ونبدأ الطواف حول الكعبة؟",
    path.resolve(process.cwd(), "tests/fixtures/ar_ihram.wav")
  );
  await synth(
    ai,
    "Tavaf sonrası Safa ile Merve arasında sa'y yapacağız.",
    path.resolve(process.cwd(), "tests/fixtures/tr_tawaf.wav")
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
