import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
import imageio_ffmpeg

ROOT = Path(__file__).resolve().parent.parent
FIXTURE_AR = ROOT / "tests" / "fixtures" / "ar_ihram.wav"
FIXTURE_TR = ROOT / "tests" / "fixtures" / "tr_tawaf.wav"
SCREENS_DIR = ROOT / "docs" / "screens"
DEMO_MP4 = ROOT / "docs" / "Rafiq_Demo.mp4"
RAW_VIDEO_DIR = ROOT / "test-results" / "demo-raw"


def wait_for_server(url: str, timeout_s: float = 30.0) -> None:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2) as r:
                if r.status == 200:
                    return
        except Exception:
            time.sleep(0.5)
    raise RuntimeError(f"Dev server did not start at {url}")


def start_dev_server(port: int = 4173):
    env = os.environ.copy()
    secret_env = ROOT.parent / "_PM" / ".secrets" / "gemini.env"
    if secret_env.exists() and not env.get("GEMINI_API_KEY"):
        for line in secret_env.read_text(encoding="utf-8").splitlines():
            if line.strip().startswith("GEMINI_API_KEY="):
                env["GEMINI_API_KEY"] = line.split("=", 1)[1].strip().strip('"').strip("'")

    vite_bin = str(ROOT / "node_modules" / "vite" / "bin" / "vite.js")
    proc = subprocess.Popen(
        ["node", vite_bin, "--host", "127.0.0.1", "--port", str(port), "--strictPort"],
        cwd=str(ROOT),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
    )
    try:
        wait_for_server(f"http://127.0.0.1:{port}/", timeout_s=30.0)
    except Exception:
        proc.terminate()
        out = proc.communicate(timeout=5)[0].decode("utf-8", errors="ignore")
        print("Vite startup output:\n", out)
        raise
    return proc


def run_e2e_and_demo(base_url: str, record_demo: bool = True) -> None:
    SCREENS_DIR.mkdir(parents=True, exist_ok=True)
    RAW_VIDEO_DIR.mkdir(parents=True, exist_ok=True)
    for f in RAW_VIDEO_DIR.glob("*.webm"):
        f.unlink()

    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(channel="chrome", headless=True)
        except Exception:
            try:
                browser = p.chromium.launch(channel="msedge", headless=True)
            except Exception:
                browser = p.chromium.launch(headless=True)
        context_kwargs = {
            "viewport": {"width": 1280, "height": 720},
            "locale": "tr-TR",
        }
        if record_demo:
            context_kwargs["record_video_dir"] = str(RAW_VIDEO_DIR)
            context_kwargs["record_video_size"] = {"width": 1280, "height": 720}

        context = browser.new_context(**context_kwargs)
        page = context.new_page()
        page.set_default_timeout(45_000)

        # 1. Load Rafiq PWA & verify Heat Alert
        print("[E2E 1/6] Loading app & Makkah/Mina Heat Banner...")
        page.goto(base_url, wait_until="networkidle")
        page.wait_for_selector('[data-testid="heat-banner"]')
        time.sleep(2.5)
        page.click('[data-testid="heat-city-toggle"]')
        time.sleep(2.0)

        # 2. Verify RTL/LTR locale switching (TR -> AR -> UR -> TR)
        print("[E2E 2/6] Verifying RTL/LTR UI switching...")
        page.click('[data-testid="locale-ar"]')
        assert page.get_attribute("html", "dir") == "rtl", "Arabic UI must set dir=rtl"
        time.sleep(1.8)
        page.click('[data-testid="locale-ur"]')
        assert page.get_attribute("html", "dir") == "rtl", "Urdu UI must set dir=rtl"
        time.sleep(1.5)
        page.click('[data-testid="locale-tr"]')
        assert page.get_attribute("html", "dir") == "ltr", "Turkish UI must set dir=ltr"
        time.sleep(1.5)

        # 3. Audio-file E2E: AR -> TR using recorded WAV audio fixture
        print("[E2E 3/6] Uploading AR audio fixture for real Gemini translation (AR -> TR)...")
        assert FIXTURE_AR.exists(), f"Missing fixture: {FIXTURE_AR}"
        page.select_option('[data-testid="select-source-lang"]', "ar")
        page.select_option('[data-testid="select-target-lang"]', "tr")
        page.set_input_files('[data-testid="audio-upload-input"]', str(FIXTURE_AR))
        page.wait_for_selector('[data-testid="translation-card"]')
        out_ar_tr = page.locator('[data-testid="translated-output"]').first.inner_text()
        print("  AR->TR audio output:", out_ar_tr)
        assert any(k in out_ar_tr.lower() for k in ["ihram", "tavaf", "mikat", "mikât", "kabe", "kâbe"]), (
            f"Expected Manasik terms in AR->TR output, got: {out_ar_tr}"
        )
        time.sleep(3.0)

        # Click a glossary pill to show interactive explanation
        term_pills = page.locator(".badge-term")
        if term_pills.count() > 0:
            term_pills.first.click()
            time.sleep(2.5)

        # Also test TR -> AR audio fixture
        print("[E2E 3b/6] Uploading TR audio fixture (TR -> AR)...")
        assert FIXTURE_TR.exists(), f"Missing fixture: {FIXTURE_TR}"
        page.select_option('[data-testid="select-source-lang"]', "tr")
        page.select_option('[data-testid="select-target-lang"]', "ar")
        page.set_input_files('[data-testid="audio-upload-input"]', str(FIXTURE_TR))
        page.wait_for_function(
            "() => document.querySelectorAll('[data-testid=\"translation-card\"]').length >= 2"
        )
        out_tr_ar = page.locator('[data-testid="translated-output"]').first.inner_text()
        print("  TR->AR audio output:", out_tr_ar)
        assert any(w in out_tr_ar for w in ["طواف", "الطواف", "سعي", "السعي", "الصفا"]), (
            f"Expected Arabic Manasik terms in TR->AR output, got: {out_tr_ar}"
        )
        time.sleep(2.5)

        # Test UR -> AR & ID -> AR text flow
        print("[E2E 3c/6] Testing UR->AR and ID->AR end-to-end...")
        page.select_option('[data-testid="select-source-lang"]', "ur")
        page.select_option('[data-testid="select-target-lang"]', "ar")
        page.fill(
            '[data-testid="translator-text-input"]',
            "عرفات میں وقوف کے بعد ہم مزدلفہ جائیں گے۔",
        )
        page.click('[data-testid="translate-submit-btn"]')
        page.wait_for_function(
            "() => document.querySelectorAll('[data-testid=\"translation-card\"]').length >= 3"
        )
        out_ur_ar = page.locator('[data-testid="translated-output"]').first.inner_text()
        print("  UR->AR output:", out_ur_ar)
        assert "عرفات" in out_ur_ar and "مزدلفة" in out_ur_ar
        time.sleep(2.0)

        page.select_option('[data-testid="select-source-lang"]', "id")
        page.select_option('[data-testid="select-target-lang"]', "ar")
        page.fill(
            '[data-testid="translator-text-input"]',
            "Kami menuju Mina dan Jamarat setelah Mabit di Muzdalifah.",
        )
        page.click('[data-testid="translate-submit-btn"]')
        page.wait_for_function(
            "() => document.querySelectorAll('[data-testid=\"translation-card\"]').length >= 4"
        )
        out_id_ar = page.locator('[data-testid="translated-output"]').first.inner_text()
        print("  ID->AR output:", out_id_ar)
        assert "منى" in out_id_ar and "جمرات" in out_id_ar.replace("الجمرات", "جمرات")
        time.sleep(2.5)

        page.screenshot(path=str(SCREENS_DIR / "translator.png"))

        # 4. Guide / Group Mode (2-tab verification!)
        print("[E2E 4/6] Testing Guide/Group Mode across two tabs...")
        pilgrim_page = context.new_page()
        pilgrim_page.goto(base_url, wait_until="networkidle")
        pilgrim_page.click('[data-testid="tab-group"]')
        pilgrim_page.click('[data-testid="role-pilgrim-btn"]')
        pilgrim_page.select_option('[data-testid="group-lang-select"]', "tr")

        page.click('[data-testid="tab-group"]')
        page.click('[data-testid="role-guide-btn"]')
        page.select_option('[data-testid="group-lang-select"]', "ar")
        page.fill(
            '[data-testid="guide-broadcast-input"]',
            "نتجمع بعد الطواف والسعي عند باب الملك فهد للتوجه إلى الحافلات.",
        )
        page.click('[data-testid="guide-broadcast-btn"]')
        page.wait_for_selector('[data-testid="group-subtitle-item"]')
        pilgrim_page.wait_for_selector('[data-testid="group-subtitle-item"]')
        pilgrim_sub = pilgrim_page.locator('[data-testid="group-subtitle-item"]').first.inner_text()
        print("  Pilgrim live TR subtitle:", pilgrim_sub)
        assert "tavaf" in pilgrim_sub.lower() or "kral" in pilgrim_sub.lower() or "toplan" in pilgrim_sub.lower()
        time.sleep(3.5)
        page.screenshot(path=str(SCREENS_DIR / "group.png"))
        pilgrim_page.close()

        # 5. Offline Lost Card verification
        print("[E2E 5/6] Testing Offline Lost Card & QR...")
        page.click('[data-testid="tab-lost"]')
        page.wait_for_selector('[data-testid="lost-qr-img"]')
        time.sleep(2.5)
        page.click('[data-testid="lost-edit-toggle"]')
        page.fill('[data-testid="lost-input-name"]', "Yahya Ali (Hacı)")
        page.fill('[data-testid="lost-input-hotel"]', "Makkah Clock Royal Tower")
        page.click('[data-testid="lost-save-btn"]')
        time.sleep(2.0)

        # Toggle offline mode to verify Lost Card works cleanly offline
        context.set_offline(True)
        assert page.locator('[data-testid="lost-display-hotel"]').inner_text() == "Makkah Clock Royal Tower"
        assert page.locator('[data-testid="lost-qr-img"]').get_attribute("src", timeout=5000).startswith("data:image/png")
        time.sleep(3.0)
        page.screenshot(path=str(SCREENS_DIR / "lost_card.png"))
        context.set_offline(False)

        # 6. Manasik Glossary Explorer
        print("[E2E 6/6] Testing Manasik Glossary Explorer...")
        page.click('[data-testid="tab-glossary"]')
        page.wait_for_selector('[data-testid="glossary-pane"]')
        time.sleep(2.5)
        page.fill('[data-testid="glossary-search"]', "Müzdelife")
        time.sleep(3.0)
        page.screenshot(path=str(SCREENS_DIR / "glossary.png"))
        page.fill('[data-testid="glossary-search"]', "")
        time.sleep(2.5)

        # Capture video path before closing context
        video_path = page.video.path() if (record_demo and page.video) else None
        context.close()
        browser.close()

    if record_demo and video_path and Path(video_path).exists():
        ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
        print("Converting demo video to MP4:", video_path, "->", DEMO_MP4)
        # Check duration; if < 62s, gently slow down (setpts) slightly to ensure 65-95s clear pacing;
        # if > 115s, gently speed up to fit 60-120s spec.
        probe = subprocess.run(
            [ffmpeg_exe, "-i", str(video_path)],
            capture_output=True,
            text=True,
        )
        dur_s = 60.0
        for line in probe.stderr.splitlines():
            if "Duration:" in line:
                parts = line.split("Duration:")[1].split(",")[0].strip().split(":")
                dur_s = int(parts[0]) * 3600 + int(parts[1]) * 60 + float(parts[2])
                break
        print(f"Raw video duration: {dur_s:.1f}s")
        vf_args = []
        if dur_s < 62.0:
            factor = 70.0 / max(dur_s, 1.0)
            vf_args = ["-vf", f"setpts={factor:.3f}*PTS"]
        elif dur_s > 115.0:
            factor = 100.0 / dur_s
            vf_args = ["-vf", f"setpts={factor:.3f}*PTS"]

        subprocess.run(
            [
                ffmpeg_exe,
                "-y",
                "-i",
                str(video_path),
                *vf_args,
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                "-r",
                "24",
                str(DEMO_MP4),
            ],
            check=True,
        )
        print("Saved MP4 demo:", DEMO_MP4, DEMO_MP4.stat().st_size, "bytes")


if __name__ == "__main__":
    mode_demo = "--no-demo" not in sys.argv
    port = 4173
    srv = start_dev_server(port)
    try:
        run_e2e_and_demo(f"http://127.0.0.1:{port}/", record_demo=mode_demo)
        print("\nALL E2E ASSERTIONS PASSED!")
    finally:
        srv.terminate()
        srv.wait(timeout=5)
