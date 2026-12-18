/*
 * The isometric projection of the knowledge graph map, as pure functions (tested from
 * tests/build/test_graph_projection.py with Node; src/build/graph_space.py mirrors it).
 *
 * World axes: x and y across, z up. The picture is the horizontal mirror of a right-handed
 * isometric view, as Rafael asked (item 587), so on screen (y grows downwards), at the first view:
 *   world +x runs to the lower right, world +y to the lower left, world +z straight up.
 * Depth grows toward the camera, which sits above the (+x, +y) side: u + v + z.
 * Text is drawn upright by the canvas, so labels are never mirrored.
 *
 * `angle` is how far the picture is turned on screen, counter-clockwise seen from above. Because the
 * picture is mirrored, that is a clockwise turn of the world: the ground is turned by -angle before
 * projecting. One "Girar" step is +90 degrees; four steps come back to the start.
 */

export const C30 = Math.cos(Math.PI / 6);
export const S30 = 0.5;
export const QUARTER = Math.PI / 2;

// Ground point (x, y) turned counter-clockwise (in world terms) by `angle`: [u, v].
export function turn(x, y, angle) {
  const c = Math.cos(angle); const s = Math.sin(angle);
  return [x * c - y * s, x * s + y * c];
}

// Screen offset (projected units, y down) of the world point (x, y, z) at `angle`, and its depth
// toward the camera (larger is nearer, drawn later): [sx, sy, depth].
export function project(x, y, z, angle) {
  const [u, v] = turn(x, y, -angle);
  return [(u - v) * C30, (u + v) * S30 - z, u + v + z];
}

// The world point at height z under a projected point: inverse of project for a known z.
export function unproject(sx, sy, angle, z = 0) {
  const a = sx / C30; // u - v
  const b = (sy + z) / S30; // u + v
  return turn((a + b) / 2, (b - a) / 2, angle);
}
