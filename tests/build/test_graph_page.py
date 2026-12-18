"""The knowledge graph page: one entry per topic, the direct prerequisites, the topics it supports,
the refs grouped by type, the map data, the list of topics for screen readers, and the grafo: links of the text.

Each test builds a small site in a temporary folder (the templates, the i18n files and the styles
are linked from the repository), so the repository's dist/ is never touched. A broken internal
link stops build_site, so a build that finishes also means that find_broken_links found nothing.

Run from the repository root, with the interpreter of `.venv/`:

    .venv/bin/python -m unittest discover -s tests/build -t tests/build -p "test_graph_page.py"
"""

import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))

from src.build.content import BuildError, load_entries, load_locales  # noqa: E402
from src.build.graph import parse_graph  # noqa: E402
from src.build.site import build_site, dependents_of  # noqa: E402

FIXTURE = Path(__file__).resolve().parent / "fixtures" / "graph" / "examples.json"
SITE = "http://localhost"
EMPTY_GRAPH = json.dumps({"version": 3, "nodes": []})
ARTICLE = """---
title: Artigo de teste
date: 2026-01-01
updated: 2026-01-01
summary: Resumo do artigo de teste.
author: Autor de teste
---
{body}
"""


def build_dist(graph_text: str, article_body: str = "Texto.") -> dict[str, str]:
    """Builds the site with the graph file and one article; returns the HTML and XML files of dist/.

    Raises BuildError when the build stops.
    """
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        for name in ("templates", "i18n", "src"):
            (root / name).symlink_to(REPO / name)
        (root / "content" / "graph").mkdir(parents=True)
        (root / "content" / "graph" / "grafo.json").write_text(graph_text, encoding="utf-8")
        (root / "content" / "articles" / "pt_BR").mkdir(parents=True)
        (root / "content" / "articles" / "pt_BR" / "1.md").write_text(
            ARTICLE.format(body=article_body), encoding="utf-8",
        )
        errors: list[str] = []
        locales = load_locales(root, errors)
        entries = load_entries(root, locales, errors)
        assert not errors, errors
        build_site(root, locales, entries, SITE, [], None)
        out = root / "dist"
        return {
            path.relative_to(out).as_posix(): path.read_text(encoding="utf-8")
            for path in out.rglob("*") if path.is_file() and path.suffix in (".html", ".xml")
        }


def article_of(html: str, node_id: int) -> str:
    """The HTML of the entry of one topic on the graph page."""
    match = re.search(rf'<article id="{node_id}" data-node>(.*?)</article>', html, re.S)
    if match is None:
        raise AssertionError(f"no entry for topic {node_id}")
    return match.group(1)


class GraphPageTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dist = build_dist(FIXTURE.read_text(encoding="utf-8"))
        cls.page = cls.dist["pt-br/grafo/index.html"]
        cls.strings = json.loads((REPO / "i18n" / "pt_BR.json").read_text(encoding="utf-8"))

    def test_one_entry_per_topic(self):
        ids = re.findall(r'<article id="(\d+)" data-node>', self.page)
        self.assertEqual(ids, ["1", "2", "3", "4", "5", "6"])

    def test_page_is_in_the_sitemap(self):
        self.assertIn("<loc>http://localhost/pt-br/grafo/</loc>", self.dist["sitemap.xml"])

    def test_entry_lists_the_direct_prerequisites_with_their_strength(self):
        # Topic 1 depends strongly on 2 and 6; 2 depends weakly on 3, and 3 strongly on 4.
        # The page lists only the direct ones: the full trail is computed by the script.
        strings = self.strings["graph"]
        entry = article_of(self.page, 1)
        self.assertIn(f'<li data-strength="strong"><a href="#2">Matriz (matemática)</a>, {strings["trail_required"]}</li>', entry)
        self.assertIn('<a href="#6">Linux</a>', entry)
        self.assertNotIn('href="#3"', entry)
        weak = article_of(self.page, 2)
        self.assertIn(f'<li data-strength="weak"><a href="#3">Cálculo</a>, {strings["trail_recommended"]}</li>', weak)
        self.assertNotIn('href="#4"', weak)
        self.assertNotIn("data-prerequisites", article_of(self.page, 4))

    def test_map_data_is_embedded_once_with_every_topic(self):
        blocks = re.findall(r'<script type="application/json" data-graph-map>(.*?)</script>', self.page, re.S)
        self.assertEqual(len(blocks), 1)
        data = json.loads(blocks[0])
        self.assertEqual(data["id"], [1, 2, 3, 4, 5, 6])
        self.assertEqual(len(data["edges"]) % 3, 0)
        count = len(data["id"])
        for position in range(0, len(data["edges"]), 3):
            source, target, strong = data["edges"][position:position + 3]
            self.assertTrue(0 <= source < count and 0 <= target < count)
            self.assertIn(strong, (0, 1))
        # The map has no levels: the ground is laid out by the links, not by depth.
        self.assertNotIn("layer", data)
        self.assertNotIn("layers", data)
        places = set(zip(data["x"], data["y"]))
        self.assertEqual(len(places), count)

    def test_intro_is_above_the_map(self):
        intro = f'<p data-graph-intro>{self.strings["graph"]["intro"]}</p>'
        self.assertIn(intro, self.page)
        self.assertLess(self.page.index(intro), self.page.index("<canvas"))
        self.assertNotIn("nível", self.strings["graph"]["intro"])

    def test_topics_it_supports_have_their_heading(self):
        heading = self.strings["graph"]["leads_to"]
        self.assertEqual(heading, "Apoia o estudo de")
        self.assertIn(f"<h3 data-leads-to>{heading}</h3>", article_of(self.page, 6))
        self.assertNotIn("Leva a", self.page)

    def test_refs_are_grouped_under_a_heading_per_type(self):
        entry = article_of(self.page, 1)
        types = self.strings["graph"]["ref_types"]
        self.assertIn(f'<h4>{types["video"]}</h4>\n<ul data-ref-type="video">', entry)
        self.assertIn(f'<h4>{types["artigo"]}</h4>\n<ul data-ref-type="artigo">', entry)
        self.assertEqual(types["video"], "Vídeos próprios")
        # Never the bare type word as a heading.
        self.assertNotIn("<h4>vídeo</h4>", self.page)
        self.assertNotIn("<h4>artigo</h4>", self.page)

    def test_ref_type_without_heading_stops_the_build(self):
        data = json.loads(FIXTURE.read_text(encoding="utf-8"))
        data["nodes"][0]["refs"].append({"title": "x", "link": "https://example.org/x", "type": "tipo novo"})
        with self.assertRaisesRegex(BuildError, "graph.ref_types"):
            build_dist(json.dumps(data))

    def test_topics_that_lead_to_a_topic_are_listed(self):
        self.assertIn('<a href="#1">LLM</a>', article_of(self.page, 6))
        self.assertIn('<a href="#5">Sandbox de LLM</a>', article_of(self.page, 6))

    def test_refs_link_to_articles_and_to_outside_addresses(self):
        entry = article_of(self.page, 1)
        self.assertIn('<a href="/pt-br/artigos/1/">Verbete de LLM</a>', entry)
        self.assertIn('<a href="https://example.org/llm" target="_blank" rel="noopener">Vídeo sobre LLM', entry)

    def test_topic_without_refs_says_so(self):
        # The text is in a paragraph of its own; the same text may be a heading elsewhere.
        no_content = f"<p>{self.strings['graph']['no_content']}</p>"
        self.assertIn(no_content, article_of(self.page, 2))
        self.assertNotIn(no_content, article_of(self.page, 1))

    def test_every_description_is_labelled_as_ai_and_not_reviewed_by_default(self):
        pending = self.strings["graph"]["ai_pending"]
        for node_id in range(1, 7):
            with self.subTest(node=node_id):
                self.assertIn(f'<p data-ai-label="pending">{pending}</p>', article_of(self.page, node_id))
        self.assertNotIn(self.strings["graph"]["ai_reviewed"], self.page)

    def test_reviewed_topic_says_who_reviewed_it(self):
        data = json.loads(FIXTURE.read_text(encoding="utf-8"))
        data["nodes"][0]["reviewed"] = True
        page = build_dist(json.dumps(data))["pt-br/grafo/index.html"]
        entry = article_of(page, data["nodes"][0]["id"])
        self.assertIn(self.strings["graph"]["ai_reviewed"], entry)
        self.assertNotIn(self.strings["graph"]["ai_pending"], entry)

    def test_page_links_the_data_and_its_license(self):
        self.assertIn('<a href="/pt-br/grafo/grafo.json">', self.page)
        self.assertIn('href="https://creativecommons.org/licenses/by/4.0/" rel="license"', self.page)

    def test_list_has_every_topic_once_without_levels(self):
        # The list is for screen readers: one flat list of links, the independent topics included.
        list_html = self.page.split('<div data-list>')[1].split('</div>')[0]
        self.assertEqual(re.findall(r'<a href="#(\d+)">', list_html), ["1", "2", "3", "4", "5", "6"])
        self.assertEqual(list_html.count("<ul>"), 1)
        self.assertNotIn("<ol", list_html)
        self.assertNotIn("<h2", list_html)
        self.assertNotIn("data-independent", self.page)

    def test_dependents_are_the_inverse_of_the_dependencies(self):
        graph = parse_graph(json.loads(FIXTURE.read_text(encoding="utf-8")), {"1"}, {"manifesto"})
        dependents = dependents_of(graph)
        self.assertEqual(dependents[6], [1, 5])
        self.assertEqual(dependents[2], [1])
        self.assertEqual(dependents[4], [3])
        self.assertEqual(dependents[1], [5])

    def test_text_link_to_a_topic_points_to_its_entry(self):
        dist = build_dist(FIXTURE.read_text(encoding="utf-8"), "Veja [o cálculo](grafo:3).")
        self.assertIn('href="/pt-br/grafo/#3"', dist["pt-br/artigos/1/index.html"])

    def test_text_link_to_a_missing_topic_stops_the_build(self):
        with self.assertRaisesRegex(BuildError, "grafo:9"):
            build_dist(FIXTURE.read_text(encoding="utf-8"), "[x](grafo:9)")

    def test_article_lists_the_topics_that_link_to_it(self):
        article = self.dist["pt-br/artigos/1/index.html"]
        block = article.split('<section data-kind="graph-nodes">')[1].split("</section>")[0]
        self.assertIn(f"<h2>{self.strings['ui']['graph_nodes']}</h2>", block)
        self.assertEqual(re.findall(r'<a href="([^"]*)">([^<]*)</a>', block), [("/pt-br/grafo/#1", "LLM")])
        self.assertLess(article.index("Texto."), article.index('<section data-kind="graph-nodes">'))

    def test_article_without_topics_has_no_block(self):
        graph = json.loads(FIXTURE.read_text(encoding="utf-8"))
        graph["nodes"][0]["refs"] = [ref for ref in graph["nodes"][0]["refs"] if not ref["link"].startswith("artigo:")]
        dist = build_dist(json.dumps(graph))
        self.assertNotIn('data-kind="graph-nodes"', dist["pt-br/artigos/1/index.html"])

    def test_empty_graph_still_makes_the_page(self):
        dist = build_dist(EMPTY_GRAPH)
        self.assertIn("pt-br/grafo/index.html", dist)
        self.assertIn("/pt-br/grafo/", dist["sitemap.xml"])
        self.assertNotIn("data-graph-map", dist["pt-br/grafo/index.html"])
        self.assertNotIn("<canvas", dist["pt-br/grafo/index.html"])

    def test_text_link_to_a_topic_of_an_empty_graph_stops_the_build(self):
        with self.assertRaisesRegex(BuildError, "grafo:1"):
            build_dist(EMPTY_GRAPH, "[x](grafo:1)")


if __name__ == "__main__":
    unittest.main()
