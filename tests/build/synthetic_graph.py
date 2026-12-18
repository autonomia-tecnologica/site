"""A synthetic knowledge graph for scale tests: a valid DAG (version 3 of grafo.json) with strong and
weak dependencies, never written into content/.

Topics are spread over domains and layers. Each topic past the first layer depends on one to three
topics of the two layers before it, mostly from its own domain, so the trails stay local as they do
in a real map. Ids grow with the layer, so every dependency points to a smaller id and no cycle can
appear. The same arguments always give the same graph.
"""

import random

SYLLABLES = ("ra", "to", "mi", "ne", "lu", "ca", "si", "po", "de", "fa", "gu", "be", "xo", "ti", "va")


def synthetic_graph(count: int = 5000, layers: int = 30, domain_size: int = 250, seed: int = 7) -> dict:
    rng = random.Random(seed)
    domains = max(1, count // domain_size)
    per_layer = count / layers
    by_place: dict[tuple[int, int], list[int]] = {}
    nodes = []
    for index in range(count):
        node_id = index + 1
        layer = min(layers - 1, int(index / per_layer))
        domain = rng.randrange(domains)
        strong: list[int] = []
        weak: list[int] = []
        if layer > 0:
            for _ in range(rng.choice((1, 1, 2, 2, 3))):
                source_layer = layer - rng.choice((1, 1, 1, 2))
                source_domain = domain if rng.random() < 0.9 else rng.randrange(domains)
                pool = by_place.get((max(0, source_layer), source_domain)) or by_place.get((layer - 1, domain))
                if not pool:
                    continue
                dependency = rng.choice(pool)
                if dependency in strong or dependency in weak:
                    continue
                (strong if rng.random() < 0.6 else weak).append(dependency)
        title = " ".join(
            "".join(rng.choice(SYLLABLES) for _ in range(rng.randint(2, 4))).capitalize()
            for _ in range(rng.randint(1, 3))
        )
        nodes.append({
            "id": node_id,
            "title": f"{title} {node_id}",
            "description": f"Descrição sintética do assunto {node_id}.",
            "status": "registered",
            "refs": [] if rng.random() < 0.3 else [{"title": "Ref", "link": f"https://example.org/{node_id}", "type": "vídeo"}],
            "strong_dependencies": sorted(strong),
            "weak_dependencies": sorted(weak),
        })
        by_place.setdefault((layer, domain), []).append(node_id)
    return {"version": 3, "nodes": nodes}
