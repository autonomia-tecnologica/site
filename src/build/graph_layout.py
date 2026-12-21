"""Layout of the knowledge graph in space, computed at build time for the isometric map (graph-view.js).

The input is a Graph already validated by graph.py. This module computes positions, in world units,
and the size of each topic's cube; the page projects them with a fixed isometric camera
(graph-projection.js). There is no floor: the graph floats in space.

All three coordinates come from connectivity (graph_space.py does the geometry):
- each weakly connected component gets a 3D multilevel force layout (coarsen by matching
  neighbours, lay out the coarsest graph, refine level by level with grid-limited repulsion);
- it is turned so its widest spread runs across the screen and its thinnest toward the camera, so
  the default view hides as little as it can, and scaled so a typical edge is EDGE_TARGET long;
- a collision pass keeps every two topics at least MIN_SEPARATION apart in space;
- the components are packed in rows across the screen (largest first; the topics with no edge at
  all share one last block), MIN_SEPARATION * 2 apart, then moved further apart across the ground
  until no component overlaps another on screen in any of the four quarter views;
- for graphs up to SCREEN_PASS_LIMIT topics, a last pass works on screen: in each of the four
  quarter views, two topics closer than SCREEN_SEPARATION are pushed apart across that view, and a
  topic that an edge passes over is pushed off it. The 3D collision pass runs again after, exact.

Size is relevance, on a gentle scale with a floor: how many topics depend on a topic (directly or
not), how many it depends on directly, and how many references it has. A topic with few links is
not a lesser topic, so the smallest cube keeps SIZE_FLOOR of the edge of the largest.

Everything is deterministic: a fixed seed and sorted inputs, so the same graph always gives the same
Layout. 5,000 topics lay out in a few seconds of pure Python.
"""

import random
from dataclasses import dataclass
from math import log2, pi, sqrt

from .graph import Graph, dependencies, study_order
from .graph_space import clear_views, force_layout, principal_frame, separate, spread_on_screen, to_world

STRONG = "strong"
WEAK = "weak"
SEED = 1
SIDE = 0.8  # edge of the largest cube, in world units (graph-draw.js has the same constant)
MIN_SEPARATION = 3.5 * SIDE  # least distance in space between two topics' centres
SCREEN_SEPARATION = 6 * SIDE  # least distance on screen between two centres, in each quarter view
EDGE_CLEARANCE = 1.2 * SIDE  # least distance on screen between a centre and an edge it is not part of
SCREEN_PASS_LIMIT = 400  # topics up to which the screen pass runs (it costs topics x edges); a large
# graph is read by zooming in, and 4 views x thousands of topics at that spacing would blow it up
EDGE_TARGET = 5 * SIDE  # typical edge length after scaling
COMPONENT_GAP = 2 * MIN_SEPARATION  # room between two packed components
ROOM = 1.3  # room per topic inside a component, in MIN_SEPARATION (see fit_component)
ASPECT = 2.0  # width / height of the packed rows on screen (the map box is wide)
SIZE_FLOOR = 0.68  # least cube edge, as a share of the largest; the page shrinks far cubes by 10% at
# most (graph-draw.js), so on screen the smallest cube keeps at least 60% of the largest
DECIMALS = 3


@dataclass(frozen=True)
class PlacedNode:
    id: int
    title: str
    x: float
    y: float
    z: float
    size: float  # edge of the cube as a share of the largest, SIZE_FLOOR to 1
    relevance: int  # topics that depend on it + topics it depends on + references
    reach: int  # topics that depend on this one, directly or not
    component: int  # index of the component, largest first


@dataclass(frozen=True)
class PlacedEdge:
    source: int  # the dependency, the topic studied first
    target: int  # the topic that depends on it
    strength: str  # STRONG or WEAK


@dataclass(frozen=True)
class Layout:
    nodes: tuple[PlacedNode, ...]  # by id
    edges: tuple[PlacedEdge, ...]  # by (source, target)
    bounds: tuple[float, float, float, float, float, float]  # min x, y, z, max x, y, z


def layout_graph(graph: Graph, seed: int = SEED) -> Layout:
    """The layout of `graph`: (x, y, z) by connectivity, cube size by relevance."""
    edges = dependency_edges(graph)
    if not graph.nodes:
        return Layout((), (), (0.0,) * 6)
    neighbours: dict[int, set[int]] = {node_id: set() for node_id in graph.nodes}
    children: dict[int, list[int]] = {node_id: [] for node_id in graph.nodes}
    for source, target, _ in edges:
        neighbours[source].add(target)
        neighbours[target].add(source)
        children[source].append(target)
    reach = reach_counts(graph, children)
    relevance = {
        node_id: reach[node_id] + len(set(dependencies(node))) + len(node.refs) for node_id, node in graph.nodes.items()
    }
    top = max(relevance.values())

    blocks = []  # (members, points in the screen frame (a across, b down, c toward the camera))
    for members in components(graph, neighbours):
        if neighbours[members[0]]:  # a connected component; the last group may be the loose topics
            index = {node_id: i for i, node_id in enumerate(members)}
            adjacency = [sorted(index[other] for other in neighbours[node_id]) for node_id in members]
            local = force_layout(adjacency, random.Random(seed + members[0]))
            blocks.append((members, fit_component(principal_frame(local), adjacency)))
        else:
            blocks.append((members, square_block(members)))
    order = [node_id for members, _ in blocks for node_id in members]
    points = [list(to_world(*point)) for point in pack(blocks)]
    start = 0
    grouped = []
    for members, _ in blocks:
        grouped.append(points[start:start + len(members)])
        start += len(members)
    clear_views(grouped, COMPONENT_GAP / 2, SIDE)
    position = {node_id: i for i, node_id in enumerate(order)}
    pairs = [(position[source], position[target]) for source, target, _ in edges]
    if len(order) <= SCREEN_PASS_LIMIT:
        for _ in range(6):  # the screen pass may slide a group over another; moving it apart may crowd a view
            spread_on_screen(points, pairs, SCREEN_SEPARATION, EDGE_CLEARANCE, rounds=60)
            if not clear_views(grouped, COMPONENT_GAP / 2, SIDE):
                break
    if not separate(points, MIN_SEPARATION * 1.01, rounds=200):
        raise ValueError("the layout could not keep every topic MIN_SEPARATION apart")

    component_of = {node_id: index for index, (members, _) in enumerate(blocks) for node_id in members}
    nodes = tuple(
        PlacedNode(
            id=node_id,
            title=graph.nodes[node_id].title,
            x=round(points[position[node_id]][0], DECIMALS),
            y=round(points[position[node_id]][1], DECIMALS),
            z=round(points[position[node_id]][2], DECIMALS),
            size=size_of(relevance[node_id], top),
            relevance=relevance[node_id],
            reach=reach[node_id],
            component=component_of[node_id],
        )
        for node_id in sorted(graph.nodes)
    )
    placed_edges = tuple(PlacedEdge(source, target, strength) for source, target, strength in edges)
    bounds = tuple(min(getattr(node, k) for node in nodes) for k in "xyz") + tuple(
        max(getattr(node, k) for node in nodes) for k in "xyz"
    )
    return Layout(nodes, placed_edges, bounds)  # type: ignore[arg-type]


def size_of(relevance: int, top: int) -> float:
    """Cube edge as a share of the largest: a log scale from SIZE_FLOOR (no link, no ref) to 1."""
    if top <= 0:
        return 1.0
    return round(SIZE_FLOOR + (1 - SIZE_FLOOR) * log2(1 + relevance) / log2(1 + top), 2)


def dependency_edges(graph: Graph) -> list[tuple[int, int, str]]:
    """(source, target, strength) for every dependency, sorted by source and target."""
    edges = []
    for node in graph.nodes.values():
        for dependency in set(dependencies(node)):
            strength = STRONG if dependency in node.strong_dependencies else WEAK
            edges.append((dependency, node.id, strength))
    return sorted(edges)


def reach_counts(graph: Graph, children: dict[int, list[int]]) -> dict[int, int]:
    """For each topic, how many topics depend on it, directly or through others.

    The dependents of a topic are kept as an integer bit set (bit i is the i-th topic by id), filled
    from the last topics of the study order back to the first, so each edge is read once.
    """
    order = study_order(graph, set(graph.nodes))
    if len(order) != len(graph.nodes):
        raise ValueError("the graph has a cycle")
    bit = {node_id: 1 << index for index, node_id in enumerate(sorted(graph.nodes))}
    below: dict[int, int] = {}
    for node_id in reversed(order):
        mask = 0
        for child in children[node_id]:
            mask |= below[child] | bit[child]
        below[node_id] = mask
    return {node_id: mask.bit_count() for node_id, mask in below.items()}


def components(graph: Graph, neighbours: dict[int, set[int]]) -> list[list[int]]:
    """The weakly connected components, largest first, ties by the smallest id; each sorted by id.

    The topics with no edge at all are gathered into one last group, laid out as a square block.
    """
    seen: set[int] = set()
    found: list[list[int]] = []
    loose: list[int] = []
    for start in sorted(graph.nodes):
        if start in seen:
            continue
        seen.add(start)
        if not neighbours[start]:
            loose.append(start)
            continue
        members = []
        stack = [start]
        while stack:
            node_id = stack.pop()
            members.append(node_id)
            for other in neighbours[node_id]:
                if other not in seen:
                    seen.add(other)
                    stack.append(other)
        found.append(sorted(members))
    found.sort(key=lambda members: (-len(members), members[0]))
    if loose:
        found.append(loose)
    return found


def fit_component(points: list[tuple[float, float, float]], adjacency: list[list[int]]) -> list[tuple[float, float, float]]:
    """The component scaled so its median edge is EDGE_TARGET long, then no two topics closer than
    MIN_SEPARATION in space (roughly: a dense core is only loosened here)."""
    lengths = sorted(
        sqrt(sum((points[i][k] - points[j][k]) ** 2 for k in range(3)))
        for i in range(len(points)) for j in adjacency[i] if i < j
    )
    median = lengths[len(lengths) // 2] if lengths else 1.0
    factor = EDGE_TARGET / median if median > 1e-9 else 1.0
    # A dense core would leave the collision pass too much to do: the component also gets the volume
    # of ROOM * MIN_SEPARATION cubed per topic, inside the ellipsoid of its spread (a uniform
    # ellipsoid of semi-axis A has a variance of A^2 / 5).
    count = len(points)
    spread = 1.0
    for k in range(3):
        spread *= sqrt(5 * sum(p[k] * p[k] for p in points) / count)
    volume = 4 / 3 * pi * spread
    if volume > 1e-9:
        factor = max(factor, (count * (ROOM * MIN_SEPARATION) ** 3 / volume) ** (1 / 3))
    scaled = [[value * factor for value in point] for point in points]
    separate(scaled, MIN_SEPARATION * 1.01, rounds=8)  # a first pass; the last one, after packing, is exact
    return [tuple(point) for point in scaled]  # type: ignore[misc]


def square_block(members: list[int]) -> list[tuple[float, float, float]]:
    """Topics with no edge, or a lone topic: a square block across the screen, in id order."""
    side = max(1, int(sqrt(len(members)) + 0.999))
    step = MIN_SEPARATION * 1.2
    return [(step * (i % side), step * (i // side), 0.0) for i in range(len(members))]


def pack(blocks: list[tuple[list[int], list[tuple[float, float, float]]]]) -> list[tuple[float, float, float]]:
    """The points of every block in the screen frame, the blocks in rows (largest first), each centred
    in its row's height; in the order of the blocks and their members."""
    boxes = []
    for _, points in blocks:
        min_a = min(p[0] for p in points); max_a = max(p[0] for p in points)
        min_b = min(p[1] for p in points); max_b = max(p[1] for p in points)
        boxes.append((min_a, min_b, max_a - min_a, max_b - min_b))
    area = sum((w + COMPONENT_GAP) * (h + COMPONENT_GAP) for _, _, w, h in boxes)
    width = max(max(w for _, _, w, _ in boxes), sqrt(area * ASPECT))
    rows: list[list[int]] = [[]]
    cursor = 0.0
    for index, (_, _, w, _) in enumerate(boxes):
        if rows[-1] and cursor + w > width:
            rows.append([])
            cursor = 0.0
        rows[-1].append(index)
        cursor += w + COMPONENT_GAP
    placed: list[tuple[float, float, float]] = []
    offsets: dict[int, tuple[float, float]] = {}
    top = 0.0
    for row in rows:
        height = max(boxes[index][3] for index in row)
        cursor = 0.0
        for index in row:
            min_a, min_b, w, h = boxes[index]
            offsets[index] = (cursor - min_a, top + (height - h) / 2 - min_b)
            cursor += w + COMPONENT_GAP
        top += height + COMPONENT_GAP
    for index, (_, points) in enumerate(blocks):
        da, db = offsets[index]
        placed += [(a + da, b + db, c) for a, b, c in points]
    return placed


def map_payload(layout: Layout, graph: Graph) -> dict:
    """The data of the map, as the page reads it: parallel lists by topic and a flat list of edges.

    Topics are in id order; `s` is the cube edge as a share of the largest; an edge is three numbers
    (source index, target index, 1 when strong and 0 when weak). The page parses it once into typed
    arrays.
    """
    index_of = {node.id: index for index, node in enumerate(layout.nodes)}
    edges: list[int] = []
    for edge in layout.edges:
        edges += [index_of[edge.source], index_of[edge.target], 1 if edge.strength == STRONG else 0]
    return {
        "id": [node.id for node in layout.nodes],
        "title": [node.title for node in layout.nodes],
        "x": [round(node.x, 2) for node in layout.nodes],
        "y": [round(node.y, 2) for node in layout.nodes],
        "z": [round(node.z, 2) for node in layout.nodes],
        "s": [node.size for node in layout.nodes],
        "refs": [1 if graph.nodes[node.id].refs else 0 for node in layout.nodes],
        "edges": edges,
    }
