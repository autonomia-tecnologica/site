"""Frame times of the knowledge graph map with a large synthetic graph, in headless Chromium.

The site is built in a temporary folder with tests/build/synthetic_graph.py (5,000 topics by
default), so content/ and dist/ are never touched. The page is driven like a reader would: drag to
pan at three zoom levels (far: dots, middle: tiles, near: blocks with labels), wheel zoom, a rotation
and a focused topic. Each requestAnimationFrame callback is timed in the page; the report gives the
median, the 95th percentile and the worst frame per phase, in milliseconds.

Headless Chromium draws the canvas in software, so a real laptop with a GPU is usually faster.

Usage, from the repository root:

    python3 scripts/project_python.py scripts/graph_perf.py [--count 5000] [--shots DIR] [--browser PATH]
"""

import argparse
import functools
import json
import statistics
import sys
import tempfile
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "scripts"))
from project_python import relaunch_in_venv  # noqa: E402

relaunch_in_venv()

sys.path.insert(0, str(REPO))
sys.path.insert(0, str(REPO / "tests" / "build"))
from playwright.sync_api import sync_playwright  # noqa: E402

from src.build.content import load_entries, load_locales  # noqa: E402
from src.build.site import build_site  # noqa: E402
from synthetic_graph import synthetic_graph  # noqa: E402

PAGE = "/pt-br/grafo/"
TIMER = """
(() => {
  const raf = window.requestAnimationFrame.bind(window);
  window.__frames = [];
  window.requestAnimationFrame = (callback) => raf((time) => {
    const start = performance.now();
    callback(time);
    window.__frames.push(performance.now() - start);
  });
})();
"""


class _Quiet(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def build(root: Path, graph: dict) -> float:
    for name in ("templates", "i18n", "src"):
        (root / name).symlink_to(REPO / name)
    (root / "content" / "graph").mkdir(parents=True)
    (root / "content" / "graph" / "grafo.json").write_text(json.dumps(graph, ensure_ascii=False), encoding="utf-8")
    (root / "content" / "articles" / "pt_BR").mkdir(parents=True)
    errors: list[str] = []
    locales = load_locales(root, errors)
    entries = load_entries(root, locales, errors)
    started = time.perf_counter()
    build_site(root, locales, entries, "http://localhost", [], None)
    return time.perf_counter() - started


def summary(frames: list[float]) -> str:
    if not frames:
        return "no frame"
    ordered = sorted(frames)
    p95 = ordered[min(len(ordered) - 1, int(len(ordered) * 0.95))]
    return f"{len(frames)} frames, median {statistics.median(frames):.1f} ms, p95 {p95:.1f} ms, worst {ordered[-1]:.1f} ms"


def drag(page, box, steps=60):
    x0 = box["x"] + box["width"] * 0.3
    y0 = box["y"] + box["height"] * 0.5
    page.mouse.move(x0, y0)
    page.mouse.down()
    for k in range(steps):
        swing = k / steps * 2 if k < steps / 2 else 2 - k / steps * 2  # out and back, so the view ends where it began
        page.mouse.move(x0 + 300 * swing, y0 + 60 * swing)
    page.mouse.up()


# Pans the view by a few pixels on every frame for two seconds, from inside the page, and returns
# the intervals between frames: they include the raster work that the callback times leave out.
STRESS = """
() => new Promise((resolve) => {
  const view = document.querySelector("[data-canvas]").mapView;
  const stamps = [];
  let k = 0;
  function tick(time) {
    stamps.push(time);
    view.panBy(k < 60 ? 4 : -4, k < 60 ? 2 : -2);
    k++;
    if (k < 120) { requestAnimationFrame(tick); } else { resolve(stamps.slice(1).map((t, i) => t - stamps[i])); }
  }
  requestAnimationFrame(tick);
})
"""


def phase(page, name, action, results):
    page.evaluate("window.__frames = []")
    action()
    page.wait_for_timeout(700)
    frames = page.evaluate("window.__frames")
    results[name] = summary(frames)


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--count", type=int, default=5000)
    parser.add_argument("--shots", type=Path, help="folder for screenshots (keep it outside the repository)")
    parser.add_argument("--browser", help="path of a Chromium to use instead of the one Playwright installs")
    args = parser.parse_args(argv)
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        build_seconds = build(root, synthetic_graph(args.count))
        html = (root / "dist" / "pt-br" / "grafo" / "index.html").stat().st_size
        handler = functools.partial(_Quiet, directory=str(root / "dist"))
        server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{server.server_address[1]}"
        results: dict[str, str] = {"build": f"{build_seconds:.1f} s, page {html / 1e6:.2f} MB"}
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=args.browser)
            context = browser.new_context(viewport={"width": 1280, "height": 800})
            context.add_init_script(TIMER)
            page = context.new_page()
            started = time.perf_counter()
            page.goto(base + PAGE)
            page.wait_for_function("document.querySelector('[data-graph][data-js]')")
            page.wait_for_timeout(300)
            results["load to first frame"] = f"{(time.perf_counter() - started) * 1000:.0f} ms"
            page.locator("[data-canvas-wrap]").scroll_into_view_if_needed()
            page.wait_for_timeout(100)
            box = page.locator("[data-canvas]").bounding_box()
            centre = (box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            phase(page, "pan, far (dots)", lambda: drag(page, box), results)
            results["frame interval, far"] = summary(page.evaluate(STRESS))
            if args.shots:
                page.screenshot(path=str(args.shots / "synthetic-far.png"))

            def zoom(times, delta):
                page.mouse.move(*centre)
                for _ in range(times):
                    page.mouse.wheel(0, delta)
                    page.wait_for_timeout(16)

            phase(page, "wheel zoom in", lambda: zoom(12, -100), results)
            phase(page, "pan, middle (tiles)", lambda: drag(page, box), results)
            results["frame interval, middle"] = summary(page.evaluate(STRESS))
            phase(page, "wheel zoom in, near", lambda: zoom(10, -100), results)
            phase(page, "pan, near (blocks and labels)", lambda: drag(page, box), results)
            results["frame interval, near"] = summary(page.evaluate(STRESS))
            if args.shots:
                page.screenshot(path=str(args.shots / "synthetic-near.png"))
            page.locator("[data-canvas]").focus()
            phase(page, "rotate 90 degrees", lambda: page.keyboard.press("r"), results)
            page.evaluate("window.__frames = []")
            page.fill("#graph-search", "2500")
            page.keyboard.press("Enter")
            page.wait_for_timeout(900)
            results["search and fly to a topic"] = summary(page.evaluate("window.__frames"))
            phase(page, "pan with a focused topic", lambda: drag(page, box), results)
            results["frame interval, focused"] = summary(page.evaluate(STRESS))
            if args.shots:
                page.screenshot(path=str(args.shots / "synthetic-focus.png"))
            results["last draw"] = f"{page.evaluate('document.querySelector(\"[data-canvas]\").mapView.lastDrawMs'):.1f} ms"
            browser.close()
        server.shutdown()
    for name, value in results.items():
        print(f"{name}: {value}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
