"""The knowledge graph map in a browser: a tap on a block opens its topic without a jump, the URL keeps
the history, the study trail computed by the script matches the build's, the trail filter, Esc, the
arrow keys, the search, zoom and rotation, the layout on desktop and phone, and nothing is written to
the browser storage. Without script the map is hidden, the list is the index and the fragment still
opens a topic.

The site is built in a temporary folder from tests/build/fixtures/graph/examples.json, so the
repository's dist/ is never touched. Screenshots of the highlighted states go to
tests/visual/out/graph-interaction/ (not versioned) for the visual approval.

Run from the repository root, after `npm run setup`:

    python3 scripts/project_python.py -m unittest discover -s tests/visual -t tests/visual -p "test_graph_interaction.py"
"""

import functools
import json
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
from src.build.graph import compute_trail, parse_graph  # noqa: E402
from src.build.site import build_site  # noqa: E402

FIXTURE = REPO / "tests" / "build" / "fixtures" / "graph" / "examples.json"
OUT = REPO / "tests" / "visual" / "out" / "graph-interaction"
PAGE = "/pt-br/grafo/"
DESKTOP = {"width": 1280, "height": 800}
MOBILE = {"width": 390, "height": 844}
VIEW = "document.querySelector('[data-canvas]').mapView"
STORAGE_COUNT = "[window.localStorage.length, window.sessionStorage.length]"


class _QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def build_graph_site(root: Path) -> None:
    """Builds the site with the fixture graph; the templates, i18n and src are linked from the repository."""
    for name in ("templates", "i18n", "src"):
        (root / name).symlink_to(REPO / name)
    (root / "content" / "graph").mkdir(parents=True)
    (root / "content" / "graph" / "grafo.json").write_text(FIXTURE.read_text(encoding="utf-8"), encoding="utf-8")
    (root / "content" / "articles" / "pt_BR").mkdir(parents=True)
    # The fixture's refs point to article 1.
    (root / "content" / "articles" / "pt_BR" / "1.md").write_text(
        "---\ntitle: Artigo de teste\ndate: 2026-01-01\nupdated: 2026-01-01\n"
        "summary: Resumo do artigo de teste.\nauthor: Autor de teste\n---\nTexto.\n",
        encoding="utf-8",
    )
    errors: list[str] = []
    locales = load_locales(root, errors)
    entries = load_entries(root, locales, errors)
    assert not errors, errors
    build_site(root, locales, entries, "http://localhost", [], None)


class GraphInteractionTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        build_graph_site(Path(cls.tmp.name))
        handler = functools.partial(_QuietHandler, directory=str(Path(cls.tmp.name) / "dist"))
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

    def open(self, path, viewport=DESKTOP, script=True, scheme="light", reduced="no-preference"):
        context = self.browser.new_context(
            viewport=viewport, java_script_enabled=script, color_scheme=scheme, reduced_motion=reduced,
        )
        self.addCleanup(context.close)
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        self.addCleanup(lambda: self.assertEqual(errors, []))
        page.goto(self.base + path)
        if script:
            page.wait_for_function("document.querySelector('[data-graph][data-js]')")
            page.wait_for_timeout(100)
        return page

    def visible_topics(self, page):
        return page.eval_on_selector_all(
            "article[data-node]", "els => els.filter(e => getComputedStyle(e).display !== 'none').map(e => e.id)",
        )

    def tap(self, page, node_id):
        """Clicks the block of a topic on the canvas, where the map says it is."""
        index = page.evaluate(f"{VIEW}.graph.indexOf.get('{node_id}')")
        point = page.evaluate(f"{VIEW}.screenOf({index})")
        box = page.locator("[data-canvas]").bounding_box()
        page.mouse.click(box["x"] + point["x"], box["y"] + point["y"] + 8)

    def focused_id(self, page):
        return page.evaluate(f"(() => {{ const v = {VIEW}; return v.focus < 0 ? null : String(v.graph.ids[v.focus]); }})()")

    def trail_marks(self, page):
        return page.evaluate(f"[...{VIEW}.trail].map(([i, n]) => [String({VIEW}.graph.ids[i]), n]).sort((a, b) => a[1] - b[1])")

    def test_script_trail_matches_the_build_trail(self):
        graph = parse_graph(json.loads(FIXTURE.read_text(encoding="utf-8")), {"1"}, {"manifesto"})
        for node_id in graph.nodes:
            with self.subTest(node=node_id):
                page = self.open(f"{PAGE}#{node_id}")
                trail = compute_trail(graph, node_id)
                steps = page.eval_on_selector_all(
                    f"article[id='{node_id}'] ol[data-trail] > li",
                    "els => els.map(e => [e.querySelector('a').getAttribute('href'), e.getAttribute('data-strength')])",
                )
                expected = [[f"#{step}", "strong" if step in trail.required else "weak"] for step in trail.order if step != node_id]
                self.assertEqual(steps, expected)
                self.assertEqual(self.trail_marks(page), [[href[1:], i + 1] for i, (href, _) in enumerate(expected)])

    def test_hash_opens_topic_and_focuses_it_on_the_map(self):
        page = self.open(PAGE + "#1")
        self.assertEqual(self.visible_topics(page), ["1"])
        self.assertEqual(self.focused_id(page), "1")
        page.screenshot(path=str(OUT / "desktop-light-topic-1.png"), full_page=True)

    def test_trail_filter_shows_only_required_steps_and_numbers_them(self):
        page = self.open(PAGE + "#1")
        self.assertTrue(page.locator("[data-trail-filter]").is_visible())
        page.locator("[data-trail-filter] input[value='strong']").check()
        shown = page.eval_on_selector_all(
            "article[id='1'] ol[data-trail] > li", "els => els.filter(e => !e.hidden).map(e => e.querySelector('a').getAttribute('href'))",
        )
        self.assertEqual(shown, ["#2", "#6"])
        self.assertEqual(self.trail_marks(page), [["2", 1], ["6", 2]])
        page.locator("[data-trail-filter] input[value='all']").check()
        self.assertEqual(len(self.trail_marks(page)), 4)
        self.assertEqual(page.evaluate(STORAGE_COUNT), [0, 0])

    def test_trail_filter_hides_the_trail_when_no_step_is_required(self):
        page = self.open(PAGE + "#2")
        page.locator("[data-trail-filter] input[value='strong']").check()
        self.assertTrue(page.eval_on_selector("article[id='2'] [data-trail-block]", "e => e.hidden"))
        self.assertEqual(self.trail_marks(page), [])
        self.open(PAGE + "#4").locator("[data-trail-filter]").wait_for(state="hidden")

    def test_tap_on_a_block_opens_without_jump_and_pushes_history(self):
        page = self.open(PAGE)
        page.locator("[data-canvas-wrap]").scroll_into_view_if_needed()
        scroll_before = page.evaluate("window.scrollY")
        history_before = page.evaluate("history.length")
        self.tap(page, 3)
        self.assertEqual(self.visible_topics(page), ["3"])
        self.assertTrue(page.url.endswith("#3"), page.url)
        self.assertEqual(page.evaluate("history.length"), history_before + 1)
        self.assertEqual(page.evaluate("window.scrollY"), scroll_before)
        self.assertEqual(page.evaluate(STORAGE_COUNT), [0, 0])

    def test_back_restores_the_previous_topic(self):
        page = self.open(PAGE)
        page.locator("[data-list] a[href='#3']").dispatch_event("click")
        page.locator("article[id='3'] a[href='#4']").first.click()
        self.assertEqual(self.visible_topics(page), ["4"])
        page.go_back()
        self.assertEqual(self.visible_topics(page), ["3"])
        page.go_back()
        self.assertNotIn("#", page.url)
        self.assertEqual(self.visible_topics(page), [])
        self.assertEqual(self.focused_id(page), "3")  # the map keeps the last topic in view
        page.go_forward()
        self.assertEqual(self.visible_topics(page), ["3"])

    def test_escape_closes_and_gives_the_focus_back_to_the_map(self):
        page = self.open(PAGE)
        page.locator("[data-canvas]").focus()
        page.keyboard.press("ArrowRight")
        self.assertIsNotNone(self.focused_id(page))
        page.keyboard.press("Enter")
        opened = self.focused_id(page)
        self.assertEqual(self.visible_topics(page), [opened])
        self.assertEqual(page.evaluate("document.activeElement.tagName.toLowerCase()"), "h2")
        page.keyboard.press("Escape")
        self.assertEqual(self.visible_topics(page), [])
        self.assertNotIn("#", page.url)
        self.assertEqual(page.evaluate("document.activeElement.hasAttribute('data-canvas')"), True)
        page.keyboard.press("Escape")
        self.assertIsNone(self.focused_id(page))

    def test_escape_does_not_reopen_a_topic_opened_by_the_hash(self):
        page = self.open(PAGE + "#3")
        page.keyboard.press("Escape")
        self.assertEqual(self.visible_topics(page), [])
        self.assertEqual(self.trail_marks(page), [])

    def test_arrow_keys_move_between_neighbours(self):
        page = self.open(PAGE + "#1")
        page.locator("[data-canvas]").focus()
        page.keyboard.press("Escape")  # closes the topic, the focus stays on the map
        for key in ("ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"):
            before = self.focused_id(page)
            page.keyboard.press(key)
            after = self.focused_id(page)
            if after != before:
                neighbours = page.evaluate(
                    f"(() => {{ const v = {VIEW}; const g = v.graph; const i = g.indexOf.get('{before}'); const out = [];"
                    " for (const side of [g.before, g.after]) for (let k = side.start[i]; k < side.start[i + 1]; k++) out.push(String(g.ids[side.list[k]]));"
                    " return out; })()"
                )
                if neighbours:
                    self.assertIn(after, neighbours)
        status = page.eval_on_selector("[data-graph-status]", "e => e.textContent")
        self.assertIn("pré-requisitos", status)

    def test_search_finds_by_title_without_accents_and_opens_the_topic(self):
        page = self.open(PAGE)
        page.fill("#graph-search", "algebra")
        self.assertEqual(page.eval_on_selector_all("[data-search-results] button", "els => els.map(e => e.textContent)"), ["Álgebra"])
        page.keyboard.press("Enter")
        self.assertEqual(self.visible_topics(page), ["4"])
        self.assertTrue(page.url.endswith("#4"))
        page.fill("#graph-search", "zzz")
        self.assertTrue(page.locator("[data-search-results]").is_hidden())
        self.assertEqual(page.eval_on_selector("#graph-search-status", "e => e.textContent"), "Nenhum assunto encontrado.")

    def test_zoom_rotate_and_fit(self):
        page = self.open(PAGE, reduced="reduce")
        scale = page.evaluate(f"{VIEW}.scale")
        page.click("[data-action='zoom-out']")
        self.assertLess(page.evaluate(f"{VIEW}.scale"), scale)
        page.click("[data-action='fit']")
        self.assertAlmostEqual(page.evaluate(f"{VIEW}.scale"), scale, places=3)
        box = page.locator("[data-canvas]").bounding_box()
        page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        page.mouse.wheel(0, 300)
        page.wait_for_timeout(50)
        self.assertLess(page.evaluate(f"{VIEW}.scale"), scale)
        page.click("[data-action='rotate']")
        self.assertEqual(page.evaluate(f"{VIEW}.rotation"), 1)
        page.locator("[data-canvas]").focus()
        page.keyboard.press("r")
        self.assertEqual(page.evaluate(f"{VIEW}.rotation"), 2)
        self.assertTrue(page.locator("[data-action='fit-focus']").is_disabled())
        self.assertEqual(page.evaluate(STORAGE_COUNT), [0, 0])

    def test_layout_puts_the_panel_beside_the_map_or_in_a_sheet(self):
        desktop = self.open(PAGE + "#3", viewport=DESKTOP)
        self.assertEqual(desktop.eval_on_selector("[data-panel]", "e => getComputedStyle(e).position"), "sticky")
        mobile = self.open(PAGE + "#3", viewport=MOBILE)
        self.assertEqual(mobile.eval_on_selector("[data-panel]", "e => getComputedStyle(e).position"), "fixed")
        self.assertLessEqual(mobile.evaluate("document.documentElement.scrollWidth"), MOBILE["width"])
        # The open topic's block stays above the sheet.
        point = mobile.evaluate(f"{VIEW}.screenOf({VIEW}.focus)")
        canvas_top = mobile.eval_on_selector("[data-canvas]", "e => e.getBoundingClientRect().top")
        sheet_top = mobile.eval_on_selector("[data-panel]", "e => e.getBoundingClientRect().top")
        self.assertLess(canvas_top + point["y"], sheet_top)
        self.assertGreater(canvas_top + point["y"], 0)
        self.assertEqual(mobile.eval_on_selector("[data-canvas]", "e => getComputedStyle(e).touchAction"), "none")
        # The list of topics is for screen readers only while the map runs.
        self.assertEqual(mobile.eval_on_selector("[data-list]", "e => e.getBoundingClientRect().width"), 1)
        for viewport, name in ((DESKTOP, "desktop"), (MOBILE, "mobile")):
            for scheme in ("light", "dark"):
                self.open(PAGE, viewport=viewport, scheme=scheme).screenshot(path=str(OUT / f"{name}-{scheme}-map.png"))
                self.open(PAGE + "#3", viewport=viewport, scheme=scheme).screenshot(path=str(OUT / f"{name}-{scheme}-topic-3.png"))

    def test_without_script_the_list_is_the_index_and_the_fragment_opens_a_topic(self):
        page = self.open(PAGE + "#3", script=False)
        self.assertEqual(self.visible_topics(page), ["3"])
        self.assertTrue(page.locator("[data-map]").is_hidden())
        self.assertTrue(page.locator("[data-list] a[href='#1']").is_visible())
        self.assertTrue(page.locator("[data-trail-filter]").is_hidden())
        self.assertTrue(page.locator("article[id='3'] ul[data-prerequisites] a[href='#4']").is_visible())


if __name__ == "__main__":
    unittest.main()
