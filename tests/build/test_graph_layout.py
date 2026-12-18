"""The layout of the knowledge graph in space (x, y and z by connectivity, cube size by relevance),
the map payload the page reads, and the scale: a synthetic graph of 5,000 topics.

Spacing is the point of item 587: no two topics closer than MIN_SEPARATION in space, and, on the
real graph, none closer than SCREEN_SEPARATION on screen in any quarter view, nor an edge passing
over a topic it does not touch.

Run from the repository root, with the interpreter of `.venv/`:

    .venv/bin/python -m unittest discover -s tests/build -t tests/build -p "test_graph_layout.py"
"""

import itertools
import json
import math
import sys
import time
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from src.build.graph import parse_graph  # noqa: E402
from src.build.graph_layout import (  # noqa: E402
    EDGE_CLEARANCE,
    MIN_SEPARATION,
    SCREEN_SEPARATION,
    SIDE,
    SIZE_FLOOR,
    STRONG,
    WEAK,
    layout_graph,
    map_payload,
)
from src.build.graph_space import project  # noqa: E402
from synthetic_graph import synthetic_graph  # noqa: E402

REAL_GRAPH = REPO / "content" / "graph" / "grafo.json"
ARTICLE_IDS = set()
PAGE_KEYS = set()


def node(node_id, title=None, strong=(), weak=(), refs=()):
    """A valid graph node with the given dependencies."""
    return {
        "id": node_id,
        "title": title or f"Topic {node_id}",
        "description": "Description.",
        "status": "registrado",
        "refs": [{"title": "Ref", "link": link, "type": "vídeo"} for link in refs],
        "strong_dependencies": list(strong),
        "weak_dependencies": list(weak),
    }


def graph_of(*nodes):
    return parse_graph({"version": 3, "nodes": list(nodes)}, ARTICLE_IDS, PAGE_KEYS)


def by_id(layout):
    return {placed.id: placed for placed in layout.nodes}


def chain_graph():
    """1 -> 2 -> 3 strong, and 1 -> 3 weak."""
    return graph_of(node(1), node(2, strong=[1]), node(3, strong=[2], weak=[1]))


def mixed_graph():
    """Twelve topics: chains, a long edge, shared fundamentals, a second component and an independent topic."""
    return graph_of(
        node(1, "Fundamentos da computação"),
        node(2, "Lógica", strong=[1]),
        node(3, "Álgebra linear", weak=[1]),
        node(4, "Cálculo", strong=[2]),
        node(5, "Probabilidade", strong=[2, 3]),
        node(6, "Estatística", strong=[5], weak=[1]),
        node(7, "Otimização", strong=[3, 4]),
        node(8, "Aprendizado de máquina", strong=[6, 7]),
        node(9, "Redes neurais", weak=[8]),
        node(10, "Geometria"),
        node(11, "Teoria dos grafos"),
        node(12, "Teoria dos grafos aplicada", weak=[11]),
    )


def distance(first, second):
    return math.dist((first.x, first.y, first.z), (second.x, second.y, second.z))


def assert_min_separation(test, layout):
    """No two topics closer than MIN_SEPARATION in space (a cell grid, so it also runs on 5,000)."""
    grid = {}
    for placed in layout.nodes:
        grid.setdefault(tuple(math.floor(v / MIN_SEPARATION) for v in (placed.x, placed.y, placed.z)), []).append(placed)
    worst = math.inf
    for (cx, cy, cz), cell in grid.items():
        for other_key in itertools.product((cx - 1, cx, cx + 1), (cy - 1, cy, cy + 1), (cz - 1, cz, cz + 1)):
            for a in cell:
                for b in grid.get(other_key, []):
                    if a.id < b.id:
                        worst = min(worst, distance(a, b))
    test.assertGreaterEqual(worst, MIN_SEPARATION)


def real_graph():
    return parse_graph(json.loads(REAL_GRAPH.read_text(encoding="utf-8")), {"x"}, {"manifesto"})


class SpaceTest(unittest.TestCase):
    def test_edges_keep_their_strength(self):
        edges = {(edge.source, edge.target): edge.strength for edge in layout_graph(chain_graph()).edges}
        self.assertEqual(edges, {(1, 2): STRONG, (2, 3): STRONG, (1, 3): WEAK})

    def test_minimum_separation_is_relative_to_the_largest_cube(self):
        self.assertGreaterEqual(MIN_SEPARATION, 3 * SIDE)
        self.assertGreaterEqual(SCREEN_SEPARATION, 4 * SIDE)

    def test_topics_keep_the_minimum_separation(self):
        for graph in (mixed_graph(), chain_graph(), real_graph()):
            assert_min_separation(self, layout_graph(graph))

    def test_the_graph_floats_in_space(self):
        # Height comes from the links too: the topics do not share one floor.
        layout = layout_graph(mixed_graph())
        self.assertGreater(len({placed.z for placed in layout.nodes}), len(layout.nodes) // 2)
        self.assertGreater(layout.bounds[5] - layout.bounds[2], MIN_SEPARATION)

    def test_linked_topics_sit_closer_than_unlinked_ones(self):
        layout = layout_graph(mixed_graph())
        placed = by_id(layout)
        linked = {(edge.source, edge.target) for edge in layout.edges}
        near = [distance(placed[a], placed[b]) for a, b in linked]
        far = [distance(placed[a], placed[b]) for a in range(1, 10) for b in range(a + 1, 10) if (a, b) not in linked]
        self.assertLess(sum(near) / len(near), sum(far) / len(far))

    def test_components_do_not_mix(self):
        placed = by_id(layout_graph(mixed_graph()))
        self.assertEqual({placed[i].component for i in range(1, 10)}, {0})
        self.assertEqual({placed[i].component for i in (11, 12)}, {1})
        self.assertEqual(placed[10].component, 2)  # the topics with no edge come last
        nearest = min(distance(placed[a], placed[b]) for a in range(1, 10) for b in (11, 12))
        self.assertGreaterEqual(nearest, MIN_SEPARATION)

    def test_depth_does_not_drive_the_layout(self):
        placed = layout_graph(chain_graph()).nodes[0]
        self.assertFalse(hasattr(placed, "layer"))

    def test_two_runs_give_the_same_layout(self):
        self.assertEqual(layout_graph(mixed_graph()), layout_graph(mixed_graph()))

    def test_a_cycle_is_refused(self):
        with self.assertRaises(Exception):
            layout_graph(graph_of(node(1, strong=[2]), node(2, strong=[1])))


class RealGraphScreenTest(unittest.TestCase):
    """The published graph, seen from each of the four quarter views of the page."""

    @classmethod
    def setUpClass(cls):
        cls.layout = layout_graph(real_graph())
        cls.points = {placed.id: (placed.x, placed.y, placed.z) for placed in cls.layout.nodes}

    def test_no_two_topics_close_on_screen_in_any_quarter_view(self):
        for quarter in range(4):
            screen = {i: project(p, quarter) for i, p in self.points.items()}
            nearest = min(math.dist(screen[a], screen[b]) for a, b in itertools.combinations(screen, 2))
            with self.subTest(quarter=quarter):
                self.assertGreaterEqual(nearest, SCREEN_SEPARATION * 0.99)

    def test_no_edge_passes_over_a_topic_it_does_not_touch(self):
        for quarter in range(4):
            screen = {i: project(p, quarter) for i, p in self.points.items()}
            for edge in self.layout.edges:
                (ax, ay), (bx, by) = screen[edge.source], screen[edge.target]
                for other, (cx, cy) in screen.items():
                    if other in (edge.source, edge.target):
                        continue
                    ex, ey = bx - ax, by - ay
                    t = max(0.0, min(1.0, ((cx - ax) * ex + (cy - ay) * ey) / (ex * ex + ey * ey)))
                    gap = math.dist((cx, cy), (ax + ex * t, ay + ey * t))
                    with self.subTest(quarter=quarter, edge=(edge.source, edge.target), topic=other):
                        self.assertGreaterEqual(gap, EDGE_CLEARANCE * 0.95)

    def test_disconnected_groups_stay_apart_in_every_view(self):
        groups = {}
        for placed in self.layout.nodes:
            groups.setdefault(placed.component, []).append(placed.id)
        self.assertGreater(len(groups), 1)
        for quarter in range(4):
            boxes = []
            for members in groups.values():
                xs, ys = zip(*(project(self.points[i], quarter) for i in members))
                boxes.append((min(xs), min(ys), max(xs), max(ys)))
            for a, b in itertools.combinations(boxes, 2):
                with self.subTest(quarter=quarter):
                    self.assertTrue(a[2] <= b[0] or b[2] <= a[0] or a[3] <= b[1] or b[3] <= a[1])


class SizeTest(unittest.TestCase):
    def test_relevance_counts_dependents_dependencies_and_refs(self):
        placed = by_id(layout_graph(graph_of(
            node(1, refs=["https://example.org/a", "https://example.org/b"]), node(2, strong=[1]), node(3, weak=[2]),
        )))
        self.assertEqual(placed[1].relevance, 2 + 0 + 2)  # 2 and 3 depend on it; 2 refs
        self.assertEqual(placed[2].relevance, 1 + 1 + 0)
        self.assertEqual(placed[3].relevance, 0 + 1 + 0)
        self.assertEqual(placed[1].reach, 2)

    def test_the_smallest_cube_keeps_the_floor(self):
        graphs = [mixed_graph(), real_graph(), graph_of(node(1), *[node(i, strong=[1]) for i in range(2, 200)], node(500))]
        for graph in graphs:
            sizes = [placed.size for placed in layout_graph(graph).nodes]
            with self.subTest(count=len(sizes)):
                self.assertEqual(max(sizes), 1.0)
                self.assertGreaterEqual(min(sizes) / max(sizes), SIZE_FLOOR)
        # The page draws far cubes at most 10% smaller (graph-view.js SHRINK): 60% still holds on screen.
        self.assertGreaterEqual(SIZE_FLOOR * 0.9, 0.6)

    def test_size_grows_with_relevance_on_a_gentle_scale(self):
        placed = by_id(layout_graph(mixed_graph()))
        self.assertGreater(placed[1].size, placed[9].size)
        self.assertEqual(placed[10].size, SIZE_FLOOR)  # no link, no ref

    def test_reach_counts_a_topic_once_through_several_paths(self):
        placed = by_id(layout_graph(graph_of(node(1), node(2, strong=[1]), node(3, weak=[1]), node(4, strong=[2, 3]))))
        self.assertEqual(placed[1].reach, 3)


class PayloadTest(unittest.TestCase):
    def test_payload_has_one_entry_per_topic_and_three_numbers_per_edge(self):
        graph = graph_of(node(1, refs=["https://example.org"]), node(2, strong=[1]), node(3, weak=[1]))
        payload = map_payload(layout_graph(graph), graph)
        for key in ("id", "title", "x", "y", "z", "s", "refs"):
            self.assertEqual(len(payload[key]), 3, key)
        self.assertEqual(payload["id"], [1, 2, 3])
        self.assertEqual(payload["refs"], [1, 0, 0])
        self.assertEqual(payload["edges"], [0, 1, 1, 0, 2, 0])
        self.assertNotIn("layer", payload)
        self.assertTrue(all(SIZE_FLOOR <= size <= 1 for size in payload["s"]))

    def test_empty_graph_gives_an_empty_payload(self):
        payload = map_payload(layout_graph(graph_of()), graph_of())
        self.assertEqual(payload["id"], [])
        self.assertEqual(payload["edges"], [])


class ScaleTest(unittest.TestCase):
    """5,000 topics: a valid DAG, laid out at build time in well under the time of a build."""

    @classmethod
    def setUpClass(cls):
        cls.data = synthetic_graph(5000)
        cls.graph = parse_graph(cls.data, ARTICLE_IDS, PAGE_KEYS)
        started = time.perf_counter()
        cls.layout = layout_graph(cls.graph)
        cls.seconds = time.perf_counter() - started

    def test_synthetic_graph_is_valid_and_has_both_kinds_of_edge(self):
        self.assertEqual(len(self.graph.nodes), 5000)
        strengths = {edge.strength for edge in self.layout.edges}
        self.assertEqual(strengths, {STRONG, WEAK})
        self.assertGreater(len(self.layout.edges), 5000)

    def test_layout_is_fast(self):
        self.assertLess(self.seconds, 10)

    def test_layout_is_sound(self):
        for item in self.layout.nodes:
            self.assertTrue(all(math.isfinite(value) for value in (item.x, item.y, item.z)))
        assert_min_separation(self, self.layout)

    def test_layout_keeps_linked_topics_near(self):
        # Edges are short compared with the size of the map: clusters, not a random scatter.
        placed = by_id(self.layout)
        lengths = sorted(distance(placed[edge.source], placed[edge.target]) for edge in self.layout.edges)
        min_x, min_y, min_z, max_x, max_y, max_z = self.layout.bounds
        self.assertLess(lengths[len(lengths) // 2], 0.1 * math.dist((min_x, min_y, min_z), (max_x, max_y, max_z)))

    def test_payload_stays_small(self):
        payload = json.dumps(map_payload(self.layout, self.graph), ensure_ascii=False, separators=(",", ":"))
        self.assertLess(len(payload.encode("utf-8")), 600_000)


if __name__ == "__main__":
    unittest.main()
