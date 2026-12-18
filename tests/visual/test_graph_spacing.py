"""Spacing of the real knowledge graph on screen (item 587): on "Ver tudo", at 1280 x 800 and at
390 x 844, every topic has its label, and no two labels, no two cubes and no label and another
topic's cube overlap. The boxes come from the map itself (labelBoxes and nodeBoxes of graph-view.js),
measured in the page after drawing.

The site is built in a temporary folder from the repository's content/, so dist/ is never touched.
Screenshots go to tests/visual/out/graph-spacing/ (not versioned).

Run from the repository root, after `npm run setup`:

    python3 scripts/project_python.py -m unittest discover -s tests/visual -t tests/visual -p "test_graph_spacing.py"
"""

import functools
import os
import sys
import tempfile
import threading
import unittest
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "scripts"))
from project_python import relaunch_in_venv  # noqa: E402

relaunch_in_venv()

sys.path.insert(0, str(REPO))
from playwright.sync_api import sync_playwright  # noqa: E402

from src.build.content import load_entries, load_locales  # noqa: E402
from src.build.site import build_site  # noqa: E402

OUT = REPO / "tests" / "visual" / "out" / "graph-spacing"
PAGE = "/pt-br/grafo/"
VIEWPORTS = {"desktop": {"width": 1280, "height": 800}, "mobile": {"width": 390, "height": 844}}
MIN_CENTRE_PX = {"desktop": 80, "mobile": 40}  # least distance between two cube centres on screen
MEASURE = """() => {
  const v = document.querySelector('[data-canvas]').mapView;
  const labels = v.labelBoxes.map((b) => ({ ...b }));
  const cubes = v.nodeBoxes();
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const out = { count: v.graph.count, labelled: new Set(labels.map((b) => b.i)).size, labels: [], cubes: [], labelOnCube: [], minCentre: Infinity };
  for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) if (hit(labels[i], labels[j])) out.labels.push([labels[i].i, labels[j].i]);
  for (let i = 0; i < cubes.length; i++) for (let j = i + 1; j < cubes.length; j++) {
    if (hit(cubes[i], cubes[j])) out.cubes.push([cubes[i].i, cubes[j].i]);
    const a = cubes[i]; const b = cubes[j];
    out.minCentre = Math.min(out.minCentre, Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2));
  }
  for (const l of labels) for (const c of cubes) if (c.i !== l.i && hit(l, c)) out.labelOnCube.push([l.i, c.i]);
  const names = (pairs) => pairs.map(([a, b]) => v.graph.titles[a] + ' / ' + v.graph.titles[b]);
  out.labels = names(out.labels); out.cubes = names(out.cubes); out.labelOnCube = names(out.labelOnCube);
  return out;
}"""


class _QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


class GraphSpacingTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        root = Path(cls.tmp.name)
        for name in ("templates", "i18n", "src", "content"):
            (root / name).symlink_to(REPO / name)
        errors: list[str] = []
        locales = load_locales(root, errors)
        entries = load_entries(root, locales, errors)
        build_site(root, locales, entries, "http://localhost", [], None)
        handler = functools.partial(_QuietHandler, directory=str(root / "dist"))
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.base = f"http://127.0.0.1:{cls.server.server_address[1]}"
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM") or None)
        OUT.mkdir(parents=True, exist_ok=True)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()
        cls.server.shutdown()
        cls.server.server_close()
        cls.tmp.cleanup()

    def measure(self, name, scheme):
        context = self.browser.new_context(viewport=VIEWPORTS[name], color_scheme=scheme, reduced_motion="reduce")
        self.addCleanup(context.close)
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(self.base + PAGE)
        page.wait_for_function("document.querySelector('[data-graph][data-js]')")
        page.click("[data-action='fit']")
        page.wait_for_timeout(150)
        page.locator("[data-map]").screenshot(path=str(OUT / f"{name}-{scheme}-all.png"))
        self.assertEqual(errors, [])
        return page.evaluate(MEASURE)

    def test_see_all_is_spacious_and_every_label_is_clear(self):
        for name in VIEWPORTS:
            for scheme in ("light", "dark"):
                with self.subTest(viewport=name, scheme=scheme):
                    result = self.measure(name, scheme)
                    self.assertEqual(result["labelled"], result["count"])
                    self.assertEqual(result["labels"], [])
                    self.assertEqual(result["cubes"], [])
                    self.assertEqual(result["labelOnCube"], [])
                    self.assertGreaterEqual(result["minCentre"], MIN_CENTRE_PX[name])


if __name__ == "__main__":
    unittest.main()
