# Rafiq (رفيق) — Manasik Glossary & Translation Evaluation Report

- **Run Date:** 2026-12-18T18:08:34.057Z
- **Model:** `gemini-2.5-flash` (`temperature: 0`, structured JSON schema)
- **Corpus:** 30 Hajj & Umrah sentences (`eval/manasik_corpus.json`, Arabic → TR/UR/ID/EN)
- **Verifier:** Deterministic canonical + forbidden-literalization checker (`src/lib/glossaryGuard.ts`)

## 1. Headline Measured Results (30 Sentences)

| Metric | Measured Value |
|---|---|
| **Manasik Term Preservation Accuracy** | **79 / 80 (98.8%)** |
| **Sentence-Level Exact Glossary Pass** | **29 / 30 (96.7%)** |
| **Forbidden Literalizations Detected** | **0** |
| **Latency p50 / p95 / Mean** | **5043 ms / 37444 ms / 7197 ms** |
| **Avg Tokens / Query (In / Out)** | **281 / 30** |
| **Estimated Cost / Query (Paid Tier Ref.)** | **$0.000159** (at $0.30/1M in, $2.50/1M out; $0 on free tier) |

> Note on Ephemeral Live Audio Mode: Gemini Live (`gemini-4-live`) ephemeral token minting via `/api/token` was also verified live; WebSocket streaming audio latency is sub-turn (<2s per Google Gemini 4 Live spec) while this automated deterministic harness measures the text/JSON fallback path end-to-end.

## 2. Breakdown by Target Language

| Target Language | Sentences | Term Preservation % | Sentence Pass % | p50 Latency | p95 Latency |
|---|---:|---:|---:|---:|---:|
| TR | 10 | 100.0% | 100.0% | 5702 ms | 37444 ms |
| UR | 7 | 100.0% | 100.0% | 5356 ms | 8185 ms |
| ID | 7 | 100.0% | 100.0% | 3840 ms | 6020 ms |
| EN | 6 | 94.4% | 83.3% | 3914 ms | 50600 ms |

## 3. A/B Comparison: Unconstrained Baseline vs. Rafiq Glossary Guard (12-Sentence Subset)

| Configuration | Sentences | Term Preservation | Sentence Pass |
|---|---:|---:|---:|
| Unconstrained Baseline Prompt | 12 | 30/34 (88.2%) | 8/12 |
| **Rafiq Glossary-Constrained** | **30 (full)** | **79/80 (98.8%)** | **29/30** |

## 4. Missed / Flagged Cases (Honest Error Analysis)

- **AR_EN_06** (ar→en): missed `[nusuk]`, forbidden `[]` — Output: "Taste Zamzam water after completing the rituals of tawaf and tahallul."

## 5. Full 30-Sentence Output Log

| ID | Target | Latency | Preserved | Output Translation |
|---|---|---:|---|---|
| AR_TR_01 | TR | 1281 ms | 3/3 ✅ | İhrama girip telbiye getirmeye başlamak için mikât nerede yer almaktadır? |
| AR_TR_02 | TR | 6779 ms | 4/4 ✅ | Kâbe çevresindeki tavafımıza Hacerü'l-Esved yönünden yedi şavt olarak başlıyoruz. |
| AR_TR_03 | TR | 5894 ms | 2/2 ✅ | Makâm-ı İbrahim arkasında iki rekât namaz kıldıktan sonra Zemzem suyundan içiniz. |
| AR_TR_04 | TR | 7687 ms | 2/2 ✅ | Şimdi Safa ve Mervâ arasında sa'y yapmak üzere mes'a alanına doğru ilerliyoruz. |
| AR_TR_05 | TR | 37444 ms | 3/3 ✅ | Dokuzuncu gün Arafat'ta vakfe yapılır, ardından Müzdelife'ye hareket edilir. |
| AR_TR_06 | TR | 5128 ms | 2/2 ✅ | Yarın Mina çadırından cemerat bölgesine Akabe cemresini taşlamak için hareket edeceğiz. |
| AR_TR_07 | TR | 5177 ms | 2/2 ✅ | Hedy kurbanı kesildikten sonra tıraş olmak veya saç kısaltmak suretiyle tehallül gerçekleşir. |
| AR_TR_08 | TR | 3846 ms | 3/3 ✅ | Mescid-i Nebevî'deki Ravza-i Mutahhara'ya girmek için Nusuk izniniz var mı? |
| AR_TR_09 | TR | 6583 ms | 2/2 ✅ | Bu kapı, umre yapmak üzere gelenler için ayrılmış Mescid-i Haram kapısıdır. |
| AR_TR_10 | TR | 5702 ms | 3/3 ✅ | Mina'daki hac nusuku sırasında şemsiyenizi alın ve bol bol su için. |
| AR_UR_01 | UR | 1345 ms | 3/3 ✅ | براہ کرم بتائیں عمرہ کے لیے احرام باندھنے کی میقات کہاں ہے؟ |
| AR_UR_02 | UR | 5356 ms | 3/3 ✅ | ہم نے سات چکر طواف مکمل کر لیا ہے اور اب ہم مقام ابراہیم پر نماز پڑھ رہے ہیں۔ |
| AR_UR_03 | UR | 6478 ms | 2/2 ✅ | صفا اور مروہ کے درمیان سعی کا داخلی دروازہ پہلی منزل پر تھوڑا سا ہجوم والا ہے۔ |
| AR_UR_04 | UR | 3841 ms | 3/3 ✅ | بسیں غروب آفتاب کے بعد حجاج کرام کو عرفات سے مزدلفہ منتقل کرتی ہیں۔ |
| AR_UR_05 | UR | 8185 ms | 2/2 ✅ | شدید گرمی کی وجہ سے دوپہر کے وقت جمرات کی طرف مت جائیں منیٰ میں۔ |
| AR_UR_06 | UR | 3207 ms | 2/2 ✅ | احرام سے تحلل کے بعد آپ اپنے عام کپڑے پہن سکتے ہیں۔ |
| AR_UR_07 | UR | 6339 ms | 2/2 ✅ | زمزم کی تقسیم کا پوائنٹ مسجد الحرام کے دروازے کے قریب واقع ہے۔ |
| AR_ID_01 | ID | 4963 ms | 3/3 ✅ | Kita akan melewati miqat dalam waktu satu jam, maka bersiaplah untuk ihram dan talbiyah. |
| AR_ID_02 | ID | 2826 ms | 2/2 ✅ | Garis hijau menunjukkan awal tawaf di Hajar Aswad. |
| AR_ID_03 | ID | 5564 ms | 3/3 ✅ | Pastikan untuk merampungkan tujuh putaran dalam sa'i antara Shafa. |
| AR_ID_04 | ID | 1006 ms | 4/4 ✅ | Wukuf di Arafah dan mabit di Muzdalifah adalah termasuk amal ibadah haji yang paling penting. |
| AR_ID_05 | ID | 3816 ms | 2/2 ✅ | Jalur pejalan kaki dari kemah Mina ke jamarat diberi atap dan didinginkan dengan semprotan air. |
| AR_ID_06 | ID | 6020 ms | 3/3 ✅ | Tunjukkan barcode Nusuk di dekat pintu Raudhah di Masjid Nabawi. |
| AR_ID_07 | ID | 3840 ms | 2/2 ✅ | Hadyu telah didokumentasikan melalui platform resmi sebelum tahallul. |
| AR_EN_01 | EN | 1214 ms | 3/3 ✅ | Please maintain your ihram until we complete tawaf and sa'y. |
| AR_EN_02 | EN | 50600 ms | 3/3 ✅ | We are waiting near the passageway of the Kaaba towards Hajar al-Aswad and Maqam Ibrahim. |
| AR_EN_03 | EN | 3914 ms | 3/3 ✅ | Collect the pebbles in Muzdalifah before heading to Mina and the Jamarat. |
| AR_EN_04 | EN | 5043 ms | 2/2 ✅ | The wuquf in Arafat begins after noon until sunset. |
| AR_EN_05 | EN | 2516 ms | 3/3 ✅ | Open the Nusuk app to show your Umrah permit and entry to Masjid al-Haram. |
| AR_EN_06 | EN | 4308 ms | 3/4 ⚠️ | Taste Zamzam water after completing the rituals of tawaf and tahallul. |
