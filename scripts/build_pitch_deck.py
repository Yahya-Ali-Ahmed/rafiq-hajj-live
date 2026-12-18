import json
import subprocess
from pathlib import Path
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.util import Inches, Pt

ROOT = Path(__file__).resolve().parent.parent
EVAL_JSON = ROOT / "eval" / "eval_results.json"
SCREENS_DIR = ROOT / "docs" / "screens"
OUT_PPTX = ROOT / "docs" / "Rafiq_Pitch.pptx"
OUT_PDF = ROOT / "docs" / "Rafiq_Pitch.pdf"

EMERALD = RGBColor(11, 59, 46)       # #0B3B2E
EMERALD_MID = RGBColor(19, 93, 71)   # #135D47
EMERALD_SOFT = RGBColor(230, 242, 237)
GOLD = RGBColor(201, 147, 46)        # #C9932E
GOLD_LIGHT = RGBColor(245, 211, 128) # #F5D380
PARCHMENT = RGBColor(250, 247, 240)  # #FAF7F0
WHITE = RGBColor(255, 255, 255)
INK = RGBColor(23, 33, 29)
MUTED = RGBColor(85, 99, 93)
DANGER = RGBColor(180, 35, 24)
BORDER = RGBColor(218, 208, 189)


def set_bg(slide, color):
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = color


def add_header(slide, eyebrow: str, title: str, page_num: int):
    bar = slide.shapes.add_shape(
        MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(13.333), Inches(1.15)
    )
    bar.fill.solid()
    bar.fill.fore_color.rgb = EMERALD
    bar.line.fill.background()

    tb = slide.shapes.add_textbox(Inches(0.6), Inches(0.14), Inches(10.8), Inches(0.9))
    tf = tb.text_frame
    tf.word_wrap = True
    p0 = tf.paragraphs[0]
    p0.text = eyebrow.upper()
    p0.font.size = Pt(11)
    p0.font.bold = True
    p0.font.color.rgb = GOLD_LIGHT

    p1 = tf.add_paragraph()
    p1.text = title
    p1.font.size = Pt(24)
    p1.font.bold = True
    p1.font.color.rgb = WHITE

    num_box = slide.shapes.add_textbox(Inches(12.0), Inches(0.32), Inches(0.8), Inches(0.45))
    np = num_box.text_frame.paragraphs[0]
    np.alignment = PP_ALIGN.RIGHT
    np.text = f"{page_num}/8"
    np.font.size = Pt(13)
    np.font.bold = True
    np.font.color.rgb = GOLD_LIGHT


def add_card(slide, left, top, width, height, title: str, bullets: list[str], accent=EMERALD, bg=WHITE):
    card = slide.shapes.add_shape(
        MSO_SHAPE.ROUNDED_RECTANGLE, Inches(left), Inches(top), Inches(width), Inches(height)
    )
    card.fill.solid()
    card.fill.fore_color.rgb = bg
    card.line.color.rgb = BORDER
    card.line.width = Pt(1)

    strip = slide.shapes.add_shape(
        MSO_SHAPE.RECTANGLE, Inches(left), Inches(top), Inches(width), Inches(0.08)
    )
    strip.fill.solid()
    strip.fill.fore_color.rgb = accent
    strip.line.fill.background()

    tb = slide.shapes.add_textbox(
        Inches(left + 0.2), Inches(top + 0.18), Inches(width - 0.4), Inches(height - 0.3)
    )
    tf = tb.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.text = title
    p.font.size = Pt(16)
    p.font.bold = True
    p.font.color.rgb = accent
    p.space_after = Pt(8)

    for b in bullets:
        pb = tf.add_paragraph()
        pb.text = f"• {b}"
        pb.font.size = Pt(13)
        pb.font.color.rgb = INK
        pb.space_after = Pt(5)


def add_table(slide, left, top, width, height, headers, rows):
    table_shape = slide.shapes.add_table(
        len(rows) + 1, len(headers), Inches(left), Inches(top), Inches(width), Inches(height)
    )
    table = table_shape.table
    for c_idx, h in enumerate(headers):
        cell = table.cell(0, c_idx)
        cell.fill.solid()
        cell.fill.fore_color.rgb = EMERALD
        cell.vertical_anchor = MSO_ANCHOR.MIDDLE
        p = cell.text_frame.paragraphs[0]
        p.text = h
        p.font.size = Pt(12)
        p.font.bold = True
        p.font.color.rgb = WHITE

    for r_idx, row in enumerate(rows):
        bg = WHITE if r_idx % 2 == 0 else PARCHMENT
        for c_idx, val in enumerate(row):
            cell = table.cell(r_idx + 1, c_idx)
            cell.fill.solid()
            cell.fill.fore_color.rgb = bg
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            p = cell.text_frame.paragraphs[0]
            p.text = str(val)
            p.font.size = Pt(11.5)
            p.font.color.rgb = INK


def build_deck(live_url: str = "https://yahya-ali-ahmed.github.io/rafiq-hajj-live/", repo_url: str = "https://github.com/Yahya-Ali-Ahmed/rafiq-hajj-live"):
    eval_data = json.loads(EVAL_JSON.read_text(encoding="utf-8")) if EVAL_JSON.exists() else {}
    summary = eval_data.get("summary", {})
    by_lang = eval_data.get("byLang", [])
    baseline_rows = eval_data.get("baselineRows", [])

    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank = prs.slide_layouts[6]

    # SLIDE 1: Cover
    s1 = prs.slides.add_slide(blank)
    set_bg(s1, EMERALD)
    deco = s1.shapes.add_shape(MSO_SHAPE.OVAL, Inches(9.5), Inches(-1.2), Inches(5.2), Inches(5.2))
    deco.fill.solid()
    deco.fill.fore_color.rgb = EMERALD_MID
    deco.line.color.rgb = GOLD
    deco.line.width = Pt(2)

    tb1 = s1.shapes.add_textbox(Inches(0.9), Inches(1.4), Inches(10.5), Inches(4.5))
    tf1 = tb1.text_frame
    tf1.word_wrap = True
    p = tf1.paragraphs[0]
    p.text = "YZM301 · ÖDEV 3 — YENİ DEPREM ÜRETMEK"
    p.font.size = Pt(14)
    p.font.bold = True
    p.font.color.rgb = GOLD_LIGHT
    p.space_after = Pt(14)

    p2 = tf1.add_paragraph()
    p2.text = "Rafiq (رفيق) — Hajj & Umrah Live Companion"
    p2.font.size = Pt(40)
    p2.font.bold = True
    p2.font.color.rgb = WHITE
    p2.space_after = Pt(14)

    p3 = tf1.add_paragraph()
    p3.text = (
        "Real-Time Speech-to-Speech Translation (Gemini Live API) · "
        "Manasik Glossary Guard · Guide Group Broadcast · Offline Lost Card · Makkah Heat Alert"
    )
    p3.font.size = Pt(19)
    p3.font.color.rgb = EMERALD_SOFT
    p3.space_after = Pt(28)

    p4 = tf1.add_paragraph()
    p4.text = f"Yahya Ali Ahmed (9241478005) · Repo: {repo_url}"
    p4.font.size = Pt(14)
    p4.font.color.rgb = GOLD_LIGHT

    # SLIDE 2: Problem
    s2 = prs.slides.add_slide(blank)
    set_bg(s2, PARCHMENT)
    add_header(s2, "01 · Problem & Regional Reality", "Why Generic Translators Fail 44M+ Annual Pilgrims", 2)

    add_card(
        s2, 0.6, 1.45, 3.85, 2.5,
        "1,707,301 Hajj Pilgrims (2026)",
        [
            "Saudi GASTAT 1447 AH: 1.54M international pilgrims (90.6%) across 165+ nationalities.",
            "43M+ annual Umrah registrations (2025, DataSaudi / Nusuk).",
            "Top languages: ID, UR, TR, BN, FA, HA vs. Saudi/Hijazi Arabic staff."
        ],
        accent=EMERALD,
    )
    add_card(
        s2, 4.75, 1.45, 3.85, 2.5,
        "Manasik Mistranslation Risk",
        [
            "Generic MT literalizes sacred terms: Ihram -> 'prohibition', Sa'y -> 'effort', Rawdah -> 'kindergarten'.",
            "Missing Miqat or ritual cues causes religious & crowd-flow confusion."
        ],
        accent=GOLD,
    )
    add_card(
        s2, 8.9, 1.45, 3.85, 2.5,
        "Heat & Crowd Dead Zones",
        [
            "2026 Hajj temperatures hit 40.5°C–42°C (2024 peaked >51°C in Makkah).",
            "Lost pilgrims in Mina/Haram dead zones cannot rely on online-only translators."
        ],
        accent=DANGER,
    )
    add_card(
        s2, 0.6, 4.25, 12.15, 2.6,
        "Core Bottleneck Identified on the Ground",
        [
            "1-on-1 headphone translation fails when 1 guide leads 40–100 pilgrims speaking multiple languages.",
            "Security officers & medical volunteers need instant bilingual Arabic+English identity + hotel + guide phone even with zero signal.",
            "Rafiq unifies 2026 native-audio live translation with deterministic ritual term verification and offline safety."
        ],
        accent=EMERALD_MID, bg=EMERALD_SOFT,
    )

    # SLIDE 3: 2026 Earthquake Sources
    s3 = prs.slides.add_slide(blank)
    set_bg(s3, PARCHMENT)
    add_header(s3, "02 · 2026+ Technological Earthquake", "End-to-End Native-Audio Streaming LLMs (HN · YC · RFS)", 3)

    add_table(
        s3, 0.6, 1.45, 12.15, 5.4,
        ["Date", "Source", "2026+ Evidence & Signal", "Relevance to Rafiq"],
        [
            ["2026-12-16", "HN #50925298 (360 pts)", "Gemini Live 1 & Gemini Live Duplex 1 (Google Blog)", "Full-duplex real-time audio & interruption handling"],
            ["2026-12-02", "HN #50732125 (134 pts)", "Gemini 4 Live & Gemini 4 Live Translate (70+ langs, <2s)", "Powers Rafiq WebSocket session via ephemeral token"],
            ["2026-08-17", "Launch HN #49332751 (YC S26)", "Speko (YC S26) — OpenRouter for Voice AI", "Validates voice routing + multi-stack fallback pattern"],
            ["2026-06 / 09", "Show HN #49649066 / #48353279", "Pinch (YC W25, pinch.now) & Interpreto (interpre.to)", "Cloned consumer UX baseline for browser live translation"],
            ["2026-04-26", "HN #47907188 / Google Research", "End-to-End Streaming S2ST (~2s latency, zero cascade)", "Replaces slow ASR -> MT -> TTS pipeline"],
            ["2026–2027", "YC RFS (HN #49048742)", "The $15-an-Hour Expert · Vertical Models · Air-Gapped AI", "Upgrades guides, enforces domain evals, works offline"],
        ],
    )

    # SLIDE 4: Clone vs Innovation
    s4 = prs.slides.add_slide(blank)
    set_bg(s4, PARCHMENT)
    add_header(s4, "03 · Clone vs. Regional Innovation", "Moving From an 85-Point Generic Clone to a 100+ Pilgrim System", 4)

    add_table(
        s4, 0.6, 1.45, 12.15, 5.4,
        ["Capability", "Generic Clone (≤85 pts: Interpreto / Pinch / Live Translate)", "Rafiq (رفيق) Localized Innovation (100+ pts)"],
        [
            ["Audio Pipeline", "Single generic live stream or client-side API key", "Ephemeral token (/api/token) -> gemini-4-live WS + PTT gemini-2.5-flash fallback"],
            ["Domain Terminology", "Unconstrained MT drops/literalizes Ihram, Sa'y, Muzdalifah", "24-term Manasik Glossary Guard + deterministic post-translation verifier"],
            ["Group Guidance", "1-to-1 only; guide repeats instructions per language", "Guide/Group Mode: 1 spoken/typed message -> live AR/TR/UR/ID/EN room subtitles"],
            ["Zero-Signal Safety", "Fails completely when cellular drops in Mina/Haram", "Offline PWA Lost Card: local QR + AR/EN hotel card + 1-tap Arabic SOS voice"],
            ["Climate Health", "None", "Live Open-Meteo Makkah & Mina heat monitor + hydration countdown timer"],
            ["UX & Accessibility", "English-first LTR layout", "5-locale RTL/LTR PWA (ar, tr, en, ur, id) + bn, fa, ha translation"],
        ],
    )

    # SLIDE 5: Architecture & Security
    s5 = prs.slides.add_slide(blank)
    set_bg(s5, PARCHMENT)
    add_header(s5, "04 · System Architecture & Security", "Zero Client Secret Exposure · Deterministic Verification · Offline PWA", 5)

    add_card(
        s5, 0.6, 1.45, 5.9, 2.5,
        "1. Live Ephemeral Token Flow (Vercel /api/token)",
        [
            "Master GEMINI_API_KEY lives strictly in server env (never in bundle).",
            "IP rate-limited POST /api/token calls ai.authTokens.create (v1alpha, uses: 1, 15m TTL).",
            "liveConnectConstraints pins model=gemini-4-live, temperature=0 & Manasik system prompt.",
            "Browser opens direct low-latency WebSocket via @google/genai."
        ],
        accent=EMERALD,
    )
    add_card(
        s5, 6.8, 1.45, 5.9, 2.5,
        "2. PTT Fallback & Deterministic Guard (/api/translate)",
        [
            "MediaRecorder / audio upload / text hits POST /api/translate.",
            "gemini-2.5-flash (temperature: 0, strict JSON schema) returns transcript + translation.",
            "verifyGlossaryPreservation() deterministically scores preserved vs missed Manasik terms.",
            "Simultaneous multi-language output feeds Group Mode (/api/room + BroadcastChannel)."
        ],
        accent=GOLD,
    )
    add_card(
        s5, 0.6, 4.2, 12.1, 2.65,
        "3. Offline Safety Layer (Workbox PWA + Local Device Storage)",
        [
            "vite-plugin-pwa precaches UI bundle, Manasik glossary JSON (24 terms), and emergency Lost Card views.",
            "QR Code generated purely client-side via qrcode library; Arabic emergency SOS audio uses Web Speech API.",
            "Open-Meteo weather cached via NetworkFirst Workbox rule with safe fallback snapshot for Makkah & Mina."
        ],
        accent=EMERALD_MID, bg=EMERALD_SOFT,
    )

    # SLIDE 6: Demo Screens
    s6 = prs.slides.add_slide(blank)
    set_bg(s6, PARCHMENT)
    add_header(s6, "05 · Product Walkthrough", "Verified End-to-End Screens (Captured via Playwright)", 6)

    screens = [
        ("Live Translator & Manasik Guard", SCREENS_DIR / "translator.png", 0.6, 1.4),
        ("Guide / Group Live Subtitles", SCREENS_DIR / "group.png", 6.8, 1.4),
        ("Offline 'I Am Lost' Card + QR", SCREENS_DIR / "lost_card.png", 0.6, 4.35),
        ("24-Term Protected Manasik Glossary", SCREENS_DIR / "glossary.png", 6.8, 4.35),
    ]
    for cap, path, x, y in screens:
        tb = s6.shapes.add_textbox(Inches(x), Inches(y), Inches(5.9), Inches(0.32))
        p = tb.text_frame.paragraphs[0]
        p.text = cap
        p.font.size = Pt(12)
        p.font.bold = True
        p.font.color.rgb = EMERALD
        if path.exists():
            s6.shapes.add_picture(str(path), Inches(x), Inches(y + 0.32), width=Inches(5.9), height=Inches(2.45))

    # SLIDE 7: Eval Results
    s7 = prs.slides.add_slide(blank)
    set_bg(s7, PARCHMENT)
    add_header(s7, "06 · Measured Evaluation (30-Sentence Manasik Corpus)", "Deterministic Glossary Accuracy, Latency & Token Cost", 7)

    tot_exp = summary.get("totalExpected", 0)
    tot_pres = summary.get("totalPreserved", 0)
    sent_pass = summary.get("sentencePass", 0)
    p50 = summary.get("p50", 0)
    p95 = summary.get("p95", 0)
    cost = summary.get("costPerQueryUsd", 0.0)
    acc_pct = f"{(tot_pres / tot_exp * 100):.1f}%" if tot_exp else "N/A"

    b_exp = sum(len(r.get("expectedTermIds", [])) for r in baseline_rows)
    b_pres = sum(len(r.get("verification", {}).get("preserved", [])) for r in baseline_rows)
    b_pct = f"{(b_pres / b_exp * 100):.1f}%" if b_exp else "N/A"

    add_card(
        s7, 0.6, 1.45, 3.85, 2.1,
        f"Term Preservation: {acc_pct}",
        [
            f"{tot_pres} / {tot_exp} Manasik terms preserved",
            f"Sentence exact pass: {sent_pass} / 30",
            f"Unconstrained baseline (12-sent): {b_pres}/{b_exp} ({b_pct})"
        ],
        accent=EMERALD,
    )
    add_card(
        s7, 4.75, 1.45, 3.85, 2.1,
        f"Latency: p50 {p50} ms",
        [
            f"p95 latency: {p95} ms (mean {summary.get('meanLatency', 0)} ms)",
            "Structured JSON + glossary guard on gemini-2.5-flash",
            "Live WS target (<2s) via gemini-4-live"
        ],
        accent=GOLD,
    )
    add_card(
        s7, 8.9, 1.45, 3.85, 2.1,
        f"Cost: ${cost:.5f} / query",
        [
            f"Avg tokens: {summary.get('avgInTok', 0)} in / {summary.get('avgOutTok', 0)} out",
            "Paid ref ($0.30/1M in, $2.50/1M out)",
            "$0.00 under Gemini API free tier"
        ],
        accent=EMERALD_MID,
    )

    lang_rows = [
        [b["lang"].upper(), b["count"], f"{b['termAccuracyPct']}%", f"{b['sentencePassPct']}%", f"{b['p50Ms']} ms", f"{b['p95Ms']} ms"]
        for b in by_lang
    ]
    if lang_rows:
        add_table(
            s7, 0.6, 3.85, 12.15, 3.0,
            ["Target Lang", "Sentences", "Term Preservation", "Sentence Exact Pass", "p50 Latency", "p95 Latency"],
            lang_rows,
        )

    # SLIDE 8: Business Model, Nusuk & Ethics
    s8 = prs.slides.add_slide(blank)
    set_bg(s8, PARCHMENT)
    add_header(s8, "07 · Business Model, Nusuk Vision & Ethics", "Sustainable B2B2C Distribution & Saudi PDPL / KVKK Compliance", 8)

    add_card(
        s8, 0.6, 1.45, 5.9, 3.2,
        "Go-To-Market & Nusuk Integration Vision",
        [
            "B2B Agency Licensing: Sell per-pilgrim season seats ($2–$5/pilgrim) to Hajj/Umrah travel operators & national missions (Diyanet, Kemenag, etc.).",
            "Guide Dashboard ROI: Eliminates multi-lingual interpreter staffing bottlenecks via 1-to-many room broadcasts.",
            "Nusuk Ecosystem Vision: Deep-link Rawdah/Umrah permit QR + gate crowd guidance directly inside Rafiq."
        ],
        accent=EMERALD,
    )
    add_card(
        s8, 6.8, 1.45, 5.9, 3.2,
        "Ethics, Safety & Data Protection (KVKK / Saudi PDPL)",
        [
            "Zero Audio Storage: Live audio streams directly to Gemini via short-lived ephemeral tokens; never logged to disk.",
            "Local-First PII: Pilgrim name, hotel, blood type, and guide phone remain exclusively in browser localStorage.",
            "Honest Guardrails: Glossary verifier flags missed ritual terms instead of silently showing distorted translations."
        ],
        accent=GOLD,
    )
    add_card(
        s8, 0.6, 4.95, 12.1, 1.9,
        "Live Product & Artifacts",
        [
            f"Live PWA: {live_url}",
            f"Public Repository: {repo_url} (Apache/MIT open codebase, 18/18 unit tests + Playwright audio E2E + 30-sentence eval)"
        ],
        accent=EMERALD_MID, bg=EMERALD_SOFT,
    )

    OUT_PPTX.parent.mkdir(parents=True, exist_ok=True)
    prs.save(str(OUT_PPTX))
    print("Saved PPTX:", OUT_PPTX)

    # Export PDF via installed Microsoft PowerPoint COM automation
    import win32com.client
    app = win32com.client.Dispatch("PowerPoint.Application")
    pres = app.Presentations.Open(str(OUT_PPTX), True, False, False)
    try:
        pres.SaveAs(str(OUT_PDF), 32)
    finally:
        pres.Close()
        app.Quit()
    print("Exported PDF:", OUT_PDF)


if __name__ == "__main__":
    build_deck()
