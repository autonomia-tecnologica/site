"""Geometry of the knowledge graph map in space: the 3D multilevel force layout, the turn that shows a
component at its widest, and the passes that keep every topic apart, in space and on screen.

Pure Python and the standard library only. Every function is deterministic for the same input (the
random numbers come from a seeded generator the caller passes in). graph_layout.py drives them.

The screen is the isometric view of graph-projection.js, mirrored as Rafael asked (item 587): at the
first quarter view, world +x runs to the lower right, +y to the lower left and +z straight up. The
helpers here mirror that projection so the layout can measure distances on screen.
"""

import random
from math import cos, floor, hypot, pi, sin, sqrt

C30 = sqrt(3.0) / 2.0
QUARTER = pi / 2
# The 13 cells after a cell of a 3D grid (each pair of neighbouring cells is visited once).
NEXT_CELLS_3D = tuple(
    (dx, dy, dz) for dx in (-1, 0, 1) for dy in (-1, 0, 1) for dz in (-1, 0, 1) if (dx, dy, dz) > (0, 0, 0)
)
NEXT_CELLS_2D = ((1, 0), (-1, 1), (0, 1), (1, 1))
CUTOFF = 3.0  # repulsion cut-off, in units of the natural length times sqrt(mean mass)
COARSEST = 40  # groups left when coarsening stops

Point = tuple[float, float, float]


# --- projection (mirrors src/scripts/graph-projection.js) ----------------------------------------


def screen_axes(quarter: int) -> tuple[Point, Point]:
    """The rows (r, d) of the isometric projection at a quarter view: screen x = r . p, screen y = d . p
    (y grows downwards). Both rows have length sqrt(1.5) and are orthogonal, so the world move
    (dx * r + dy * d) / 1.5 moves a point by (dx, dy) on screen without changing its depth."""
    angle = -quarter * QUARTER  # the page turns the ground by -angle before projecting
    c, s = cos(angle), sin(angle)
    # u = x c - y s, v = x s + y c; screen x = (u - v) C30, screen y = (u + v) / 2 - z.
    r = ((c - s) * C30, (-s - c) * C30, 0.0)
    d = ((c + s) / 2, (c - s) / 2, -1.0)
    return r, d


def project(point: Point, quarter: int) -> tuple[float, float]:
    r, d = screen_axes(quarter)
    return (
        r[0] * point[0] + r[1] * point[1] + r[2] * point[2],
        d[0] * point[0] + d[1] * point[1] + d[2] * point[2],
    )


# The screen-aligned frame of the first quarter view: a runs to the right, b down the screen, c toward
# the camera. A point (a, b, c) of a component lies at a * ACROSS + b * DOWN + c * TOWARD in the world.
ACROSS = (1 / sqrt(2), -1 / sqrt(2), 0.0)
DOWN = (0.5 / sqrt(1.5), 0.5 / sqrt(1.5), -1 / sqrt(1.5))
TOWARD = (1 / sqrt(3), 1 / sqrt(3), 1 / sqrt(3))


def to_world(a: float, b: float, c: float) -> Point:
    return tuple(a * ACROSS[k] + b * DOWN[k] + c * TOWARD[k] for k in range(3))  # type: ignore[return-value]


# --- multilevel force layout in 3D ----------------------------------------------------------------


def force_layout(adjacency: list[list[int]], rng: random.Random) -> list[Point]:
    """Positions of one connected component in 3D, natural edge length about 1.

    Coarsen by matching neighbours until a few dozen groups are left, lay out the coarsest graph from a
    seeded random start, then step back level by level, each item starting near its group and refined
    by a few rounds of the same forces (Walshaw 2000; Hu 2005, without the octree).
    """
    mass = [1.0] * len(adjacency)
    levels = []  # (adjacency, mass, parent of each item in the next coarser level)
    while len(adjacency) > COARSEST:
        parent, coarse_adjacency, coarse_mass = coarsen(adjacency, mass)
        if len(coarse_adjacency) > 0.9 * len(adjacency):
            break
        levels.append((adjacency, mass, parent))
        adjacency, mass = coarse_adjacency, coarse_mass
    count = len(adjacency)
    side = sum(mass) ** (1 / 3)
    xs = [rng.uniform(-side, side) for _ in range(count)]
    ys = [rng.uniform(-side, side) for _ in range(count)]
    zs = [rng.uniform(-side, side) for _ in range(count)]
    relax(xs, ys, zs, adjacency, mass, iterations=150, temperature=side)
    for fine_adjacency, fine_mass, parent in reversed(levels):
        spread = [0.4 * mass[group] ** (1 / 3) for group in range(len(mass))]
        n = len(fine_adjacency)
        xs = [xs[parent[i]] + rng.uniform(-1, 1) * spread[parent[i]] for i in range(n)]
        ys = [ys[parent[i]] + rng.uniform(-1, 1) * spread[parent[i]] for i in range(n)]
        zs = [zs[parent[i]] + rng.uniform(-1, 1) * spread[parent[i]] for i in range(n)]
        adjacency, mass = fine_adjacency, fine_mass
        rounds = 40 if n < 500 else 12 if n < 2000 else 7
        relax(xs, ys, zs, adjacency, mass, iterations=rounds, temperature=1.5 * (sum(mass) / n) ** (1 / 3))
    return list(zip(xs, ys, zs))


def coarsen(adjacency: list[list[int]], mass: list[float]) -> tuple[list[int], list[list[int]], list[float]]:
    """One coarser level: (group of each item, adjacency of the groups, mass of the groups).

    Items are visited lightest first; each joins its lightest unmatched neighbour. An item left alone
    joins the lightest group among its neighbours, so a star collapses in one level.
    """
    count = len(adjacency)
    group = [-1] * count
    group_mass: list[float] = []
    for i in sorted(range(count), key=lambda i: (len(adjacency[i]), i)):
        if group[i] >= 0:
            continue
        free = [j for j in adjacency[i] if group[j] < 0]
        if free:
            j = min(free, key=lambda j: (mass[j], len(adjacency[j]), j))
            group[i] = group[j] = len(group_mass)
            group_mass.append(mass[i] + mass[j])
    for i in range(count):
        if group[i] >= 0:
            continue
        if adjacency[i]:
            target = min((group[j] for j in adjacency[i]), key=lambda g: (group_mass[g], g))
            group[i] = target
            group_mass[target] += mass[i]
        else:
            group[i] = len(group_mass)
            group_mass.append(mass[i])
    linked: list[set[int]] = [set() for _ in group_mass]
    for i in range(count):
        for j in adjacency[i]:
            if group[i] != group[j]:
                linked[group[i]].add(group[j])
    return group, [sorted(items) for items in linked], group_mass


def relax(xs, ys, zs, adjacency, mass, iterations: int, temperature: float) -> None:
    """Fruchterman-Reingold rounds in place, in 3D: mass-weighted repulsion within a cut-off, found
    through a uniform grid, and attraction along the edges. The step is capped by a cooling temperature."""
    count = len(xs)
    cut = CUTOFF * sqrt(sum(mass) / count)
    cut2 = cut * cut
    edges = [(i, j) for i in range(count) for j in adjacency[i] if i < j]
    cooling = 0.05 ** (1.0 / max(1, iterations))
    for _ in range(iterations):
        fx = [0.0] * count
        fy = [0.0] * count
        fz = [0.0] * count
        grid: dict[tuple[int, int, int], list[int]] = {}
        for i in range(count):
            grid.setdefault((floor(xs[i] / cut), floor(ys[i] / cut), floor(zs[i] / cut)), []).append(i)
        for (cx, cy, cz), cell in grid.items():
            pairs = [(cell, True)]
            for ox, oy, oz in NEXT_CELLS_3D:
                other = grid.get((cx + ox, cy + oy, cz + oz))
                if other:
                    pairs.append((other, False))
            for position, i in enumerate(cell):
                xi = xs[i]; yi = ys[i]; zi = zs[i]; mi = mass[i]
                gx = gy = gz = 0.0
                for others, same in pairs:
                    for j in (others[position + 1:] if same else others):
                        dx = xi - xs[j]; dy = yi - ys[j]; dz = zi - zs[j]
                        d2 = dx * dx + dy * dy + dz * dz
                        if d2 >= cut2:
                            continue
                        if d2 < 1e-9:
                            dx = 0.01 * ((i - j) % 7 - 3) or 0.01; dy = 0.01; dz = 0.005; d2 = dx * dx + dy * dy + dz * dz
                        force = mi * mass[j] / d2 * (1.0 - d2 / cut2)
                        gx += dx * force; gy += dy * force; gz += dz * force
                        fx[j] -= dx * force; fy[j] -= dy * force; fz[j] -= dz * force
                fx[i] += gx; fy[i] += gy; fz[i] += gz
        for i, j in edges:
            dx = xs[i] - xs[j]; dy = ys[i] - ys[j]; dz = zs[i] - zs[j]
            d = sqrt(dx * dx + dy * dy + dz * dz)
            fx[i] -= dx * d; fy[i] -= dy * d; fz[i] -= dz * d
            fx[j] += dx * d; fy[j] += dy * d; fz[j] += dz * d
        for i in range(count):
            length = sqrt(fx[i] * fx[i] + fy[i] * fy[i] + fz[i] * fz[i])
            if length > 0:
                step = min(length, temperature) / length
                xs[i] += fx[i] * step; ys[i] += fy[i] * step; zs[i] += fz[i] * step
        temperature *= cooling


# --- the turn that shows a component at its widest ---------------------------------------------------


def principal_frame(points: list[Point]) -> list[Point]:
    """The points centred and turned so their widest spread runs across the screen (a), the next one
    down it (b) and the thinnest toward the camera (c): the view then hides as little as it can."""
    count = len(points)
    mean = [sum(p[k] for p in points) / count for k in range(3)]
    centred = [tuple(p[k] - mean[k] for k in range(3)) for p in points]
    cov = [[sum(p[r] * p[c] for p in centred) / count for c in range(3)] for r in range(3)]
    values, vectors = jacobi(cov)
    order = sorted(range(3), key=lambda k: (-values[k], k))
    axes = []
    for k in order:
        axis = [vectors[r][k] for r in range(3)]
        # A fixed sign, so the same graph always faces the same way.
        big = max(range(3), key=lambda r: (abs(axis[r]), -r))
        if axis[big] < 0:
            axis = [-value for value in axis]
        axes.append(axis)
    return [tuple(sum(p[r] * axis[r] for r in range(3)) for axis in axes) for p in centred]  # type: ignore[misc]


def jacobi(m: list[list[float]]) -> tuple[list[float], list[list[float]]]:
    """Eigenvalues and eigenvectors (columns) of a symmetric 3x3 matrix, by Jacobi rotations."""
    a = [row[:] for row in m]
    v = [[1.0 if r == c else 0.0 for c in range(3)] for r in range(3)]
    for _ in range(50):
        p, q = max(((0, 1), (0, 2), (1, 2)), key=lambda pq: abs(a[pq[0]][pq[1]]))
        if abs(a[p][q]) < 1e-12:
            break
        theta = 0.5 * (a[q][q] - a[p][p]) / a[p][q]
        t = (1.0 if theta >= 0 else -1.0) / (abs(theta) + sqrt(theta * theta + 1))
        c = 1 / sqrt(t * t + 1); s = t * c
        for k in range(3):
            akp, akq = a[k][p], a[k][q]
            a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq
        for k in range(3):
            apk, aqk = a[p][k], a[q][k]
            a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk
        for k in range(3):
            vkp, vkq = v[k][p], v[k][q]
            v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq
    return [a[k][k] for k in range(3)], v


# --- keeping topics apart ------------------------------------------------------------------------------


def separate(points: list[list[float]], least: float, rounds: int = 80) -> bool:
    """Pushes apart, in place, every two points closer than `least` in space (a collision pass, as d3's
    forceCollide). Returns True when no pair is left too close."""
    count = len(points)
    least2 = least * least
    for _ in range(rounds):
        moved = False
        grid: dict[tuple[int, int, int], list[int]] = {}
        for i, p in enumerate(points):
            grid.setdefault((floor(p[0] / least), floor(p[1] / least), floor(p[2] / least)), []).append(i)
        for key in sorted(grid):
            cell = grid[key]
            neighbours = [cell] + [grid.get((key[0] + o[0], key[1] + o[1], key[2] + o[2])) or [] for o in NEXT_CELLS_3D]
            for position, i in enumerate(cell):
                for index, others in enumerate(neighbours):
                    for j in (others[position + 1:] if index == 0 else others):
                        p, q = points[i], points[j]
                        dx = q[0] - p[0]; dy = q[1] - p[1]; dz = q[2] - p[2]
                        d2 = dx * dx + dy * dy + dz * dz
                        if d2 >= least2:
                            continue
                        d = sqrt(d2)
                        if d < 1e-9:
                            dx, dy, dz, d = 1e-3 * (1 + (i + j) % 3), 1e-3 * (1 + i % 2), 1e-3, 1e-3 * 2.5
                        push = (least * 1.001 - d) / (2 * d)
                        p[0] -= dx * push; p[1] -= dy * push; p[2] -= dz * push
                        q[0] += dx * push; q[1] += dy * push; q[2] += dz * push
                        moved = True
        if not moved:
            return True
    return False


def spread_on_screen(points: list[list[float]], edges: list[tuple[int, int]], least: float, clearance: float, rounds: int) -> None:
    """Pushes apart, in place, the topics that come closer than `least` on screen in any of the four
    quarter views, moving them only across the screen of that view (their depth stays). When `edges`
    is given, a topic is also pushed off any edge that passes closer than `clearance` to its centre on
    screen, so a line never runs through a block it does not touch (a node-edge repulsion as in
    Bertault's PrEd)."""
    count = len(points)
    least2 = least * least
    views = [screen_axes(k) for k in range(4)]
    for _ in range(rounds):
        worst = 0.0
        for r, d in views:
            screen = [[r[0] * p[0] + r[1] * p[1] + r[2] * p[2], d[0] * p[0] + d[1] * p[1] + d[2] * p[2]] for p in points]
            moves = [[0.0, 0.0] for _ in range(count)]
            grid: dict[tuple[int, int], list[int]] = {}
            for i, (sx, sy) in enumerate(screen):
                grid.setdefault((floor(sx / least), floor(sy / least)), []).append(i)
            for key in sorted(grid):
                cell = grid[key]
                neighbours = [cell] + [grid.get((key[0] + o[0], key[1] + o[1])) or [] for o in NEXT_CELLS_2D]
                for position, i in enumerate(cell):
                    for index, others in enumerate(neighbours):
                        for j in (others[position + 1:] if index == 0 else others):
                            dx = screen[j][0] - screen[i][0]; dy = screen[j][1] - screen[i][1]
                            d2 = dx * dx + dy * dy
                            if d2 >= least2:
                                continue
                            dist = sqrt(d2)
                            if dist < 1e-9:
                                dx, dy, dist = (1.0, 0.3, hypot(1.0, 0.3)) if (i + j) % 2 else (-0.3, 1.0, hypot(0.3, 1.0))
                            push = (least * 1.01 - dist) / (2 * dist)
                            worst = max(worst, least - dist)
                            moves[i][0] -= dx * push; moves[i][1] -= dy * push
                            moves[j][0] += dx * push; moves[j][1] += dy * push
            for a, b in edges:
                ax, ay = screen[a]; bx, by = screen[b]
                ex = bx - ax; ey = by - ay
                length2 = ex * ex + ey * ey
                if length2 < 1e-9:
                    continue
                for c in range(count):
                    if c == a or c == b:
                        continue
                    cx, cy = screen[c]
                    t = ((cx - ax) * ex + (cy - ay) * ey) / length2
                    if t <= 0.0 or t >= 1.0:
                        continue
                    px = ax + ex * t; py = ay + ey * t
                    dx = cx - px; dy = cy - py
                    dist = sqrt(dx * dx + dy * dy)
                    if dist >= clearance:
                        continue
                    if dist < 1e-9:
                        dx, dy, dist = -ey, ex, sqrt(length2)
                    push = (clearance * 1.01 - dist) / dist
                    worst = max(worst, clearance - dist)
                    # The topic takes two thirds of the move, the edge's ends the rest.
                    moves[c][0] += dx * push * 2 / 3; moves[c][1] += dy * push * 2 / 3
                    for end, share in ((a, 1 - t), (b, t)):
                        moves[end][0] -= dx * push / 3 * share; moves[end][1] -= dy * push / 3 * share
            for i in range(count):
                mx, my = moves[i]
                if mx or my:
                    for k in range(3):
                        points[i][k] += (mx * r[k] + my * d[k]) / 1.5
        if worst < 1e-3:
            return


def clear_views(blocks: list[list[list[float]]], gap: float, step: float, limit: int = 50) -> bool:
    """Moves whole blocks (components) in place, so that in each of the four quarter views the screen
    box of a block keeps `gap` from the boxes of the blocks before it. The rows were packed for the
    first view only; another view may slide a component over another. Each block in turn moves away
    from the middle of the blocks before it, `step` at a time, across the ground (the vertical stays,
    so every view sees the move). Skipped past `limit` blocks, where the packing alone has to do.
    Returns True when a block moved."""
    if len(blocks) > limit:
        return False
    moved = False
    views = [screen_axes(k) for k in range(4)]

    def boxes(points):
        out = []
        for r, d in views:
            xs = [r[0] * p[0] + r[1] * p[1] + r[2] * p[2] for p in points]
            ys = [d[0] * p[0] + d[1] * p[1] + d[2] * p[2] for p in points]
            out.append((min(xs), min(ys), max(xs), max(ys)))
        return out

    def apart(first, second):
        return all(
            a[2] + gap <= b[0] or b[2] + gap <= a[0] or a[3] + gap <= b[1] or b[3] + gap <= a[1]
            for a, b in zip(first, second)
        )

    for index in range(1, len(blocks)):
        before = [p for block in blocks[:index] for p in block]
        cx = sum(p[0] for p in before) / len(before); cy = sum(p[1] for p in before) / len(before)
        mine = blocks[index]
        mx = sum(p[0] for p in mine) / len(mine); my = sum(p[1] for p in mine) / len(mine)
        dx, dy = mx - cx, my - cy
        length = hypot(dx, dy)
        dx, dy = (dx / length, dy / length) if length > 1e-9 else (1 / sqrt(2), -1 / sqrt(2))
        others = [boxes(block) for block in blocks[:index]]
        for _ in range(400):
            own = boxes(mine)
            if all(apart(own, other) for other in others):
                break
            for p in mine:
                p[0] += dx * step; p[1] += dy * step
            moved = True
    return moved
