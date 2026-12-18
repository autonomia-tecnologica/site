/*
 * Isometric map of the knowledge graph in space, drawn on a 2D canvas with the projection written by
 * hand. World units come from the build (graph_layout.py): x, y and z place a topic by its links (there
 * is no floor), and `size` sets the edge of its cube (relevance, with a floor). The camera is a fixed
 * isometric one (graph-projection.js); the picture turns about the vertical axis, in 90 degree steps
 * ("Girar", R) or freely (Shift and drag), and cubes are drawn as upright glyphs, so they never need a
 * perspective.
 *
 * Cost per frame is linear in the topics and edges on screen, with no allocation in the hot loops:
 * - projection, depth order and depth bands only when the angle changes;
 * - level of detail by zoom: dots, then flat glyphs in one path, then cubes and edges in depth order;
 * - labels placed around their cube with a collision grid (graph-labels.js);
 * - a uniform grid over the projected points for hit tests;
 * - a frame is drawn only when something changed (requestAnimationFrame on demand).
 * Colors are read from the tokens (tokens.css) on load and whenever the scheme changes.
 */

import { STRONG } from "./graph-data.js";
import {
  BANDS, DOT_SIDE, BLOCK_SIDE, LABEL_SCALE, MAX_SIDE_PX, ROLE_AFTER, ROLE_FOCUS, ROLE_STRONG, ROLE_WEAK, SIDE,
  drawBadges, drawScene,
} from "./graph-draw.js";
import { drawLabels, labelAt } from "./graph-labels.js";
import { QUARTER, project, unproject } from "./graph-projection.js";

const DIM = 0.3; // weight of a faded colour against the background
const FAR = 0.7; // weight of the farthest depth band against the background (atmospheric fade)
const SHRINK = 0.1; // the farthest cubes are drawn this much smaller
const MAX_SCALE = 120; // px per world unit
const BLOCK_LIMIT = 2500;
const CELL = 3; // hit grid cell, in projected units
const FEW = 120; // topics on screen up to which cubes keep FEW_SIDE_PX
const FEW_SIDE_PX = 10;
const ORBIT_SPEED = 0.008; // radians per px of a Shift drag
const TOKENS = ["bg", "surface", "surface-elevated", "surface-brand", "border", "border-strong", "text",
  "text-muted", "accent", "accent-text", "on-accent", "link", "focus", "dep-strong", "dep-weak"];

function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

export class MapView {
  constructor(canvas, graph, options) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.graph = graph;
    this.reduced = options.reduced;
    this.onFrame = options.onFrame || null;
    const n = graph.count;
    this.px = new Float32Array(n); // projected centre of the cube
    this.py = new Float32Array(n);
    this.sx = new Float32Array(n); // on screen, for the last frame
    this.sy = new Float32Array(n);
    this.edgePx = new Float32Array(n); // edge of the cube on screen, px, for the last frame
    this.depth = new Float32Array(n);
    this.band = new Uint8Array(n); // depth band, 0 far to BANDS - 1 near
    this.shrink = new Float32Array(n); // depth factor of the cube size
    this.order = new Uint32Array(n); // back to front
    this.edgeOrder = new Uint32Array(graph.edgeCount); // back to front, by the depth of the middle
    this.edgeDepth = new Float32Array(graph.edgeCount);
    this.role = new Uint8Array(n);
    this.trail = new Map(); // index -> number shown on its badge
    this.inTrail = new Uint8Array(n);
    this.labelBoxes = []; // [{ i, x, y, w, h }] of the labels drawn in the last frame
    this.labelCache = new Map();
    this.labelMemo = null; // the last placement of the labels (graph-labels.js)
    this.obstacles = []; // screen rectangles over the canvas (the mini-map) that labels avoid
    this.allOnScreen = true;
    this.focus = -1;
    this.hover = -1;
    this.rotation = 0; // nearest quarter view, 0 to 3
    this.angle = 0;
    this.cx = 0;
    this.cy = 0;
    this.scale = 10;
    this.minScale = 0.5;
    this.width = 0;
    this.height = 0;
    this.insetBottom = 0;
    this.dpr = 1;
    this.pending = 0;
    this.animation = null;
    this.lastDrawMs = 0;
    this.edgesOnScreen = 0;
    this.mode = "block";
    this.edgeAlpha = 1;
    this.crowded = false;
    let zSum = 0;
    for (let i = 0; i < n; i++) { zSum += graph.z[i]; }
    this.zMid = n ? zSum / n : 0; // the height the picture turns around
    this.readColors();
    this.project();
  }

  readColors() {
    const style = getComputedStyle(this.canvas);
    this.color = {};
    for (const name of TOKENS) { this.color[name] = style.getPropertyValue("--color-" + name).trim(); }
    this.fontFamily = style.fontFamily;
    // Faded topics get opaque colours mixed with the background, not transparency, so nothing drawn
    // under a faded cube (an edge) shows through it. Depth bands fade the same way, a little.
    this.dim = {};
    for (const name of TOKENS) { this.dim[name] = this.mix(this.color[name], this.color.bg, DIM); }
    this.palette = [];
    for (let b = 0; b < BANDS; b++) {
      const weight = FAR + (1 - FAR) * b / (BANDS - 1);
      const colors = {};
      for (const name of TOKENS) { colors[name] = this.mix(this.color[name], this.color.bg, weight); }
      this.palette.push(colors);
    }
    this.labelCache.clear();
    this.labelMemo = null;
    this.request();
  }

  // `color` at `weight` over `background`, as an opaque rgb() colour.
  mix(color, background, weight) {
    if (weight >= 1) { return color; }
    const a = this.rgb(color); const b = this.rgb(background);
    if (!a || !b) { return color; }
    const c = a.map((value, k) => Math.round(value * weight + b[k] * (1 - weight)));
    return "rgb(" + c.join(",") + ")";
  }

  rgb(color) {
    this.ctx.fillStyle = "#000";
    this.ctx.fillStyle = color; // the canvas normalises any CSS colour to #rrggbb or rgba()
    const value = this.ctx.fillStyle;
    if (value[0] === "#") { return [1, 3, 5].map((k) => parseInt(value.slice(k, k + 2), 16)); }
    const parts = value.match(/[\d.]+/g);
    return parts ? parts.slice(0, 3).map(Number) : null;
  }

  resize(width, height) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (Math.abs(width - this.width) > 1) { this.labelCache.clear(); }
    this.width = width;
    this.height = height;
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.request();
  }

  // Projection of every topic at the current angle, the depth order of topics and edges, the depth
  // bands and the hit grid.
  project() {
    const g = this.graph;
    let near = -Infinity; let far = Infinity;
    for (let i = 0; i < g.count; i++) {
      const [qx, qy, depth] = project(g.x[i], g.y[i], g.z[i], this.angle);
      this.px[i] = qx;
      this.py[i] = qy;
      this.depth[i] = depth;
      near = Math.max(near, depth); far = Math.min(far, depth);
    }
    const range = near - far || 1;
    for (let i = 0; i < g.count; i++) {
      const t = Math.min(1, Math.max(0, (this.depth[i] - far) / range)); // depth is stored as float32
      this.band[i] = Math.min(BANDS - 1, Math.floor(t * BANDS));
      this.shrink[i] = 1 - SHRINK * (1 - t);
    }
    const order = Array.from({ length: g.count }, (_, i) => i);
    order.sort((a, b) => this.depth[a] - this.depth[b] || a - b);
    this.order.set(order);
    for (let e = 0; e < g.edgeCount; e++) { this.edgeDepth[e] = (this.depth[g.source[e]] + this.depth[g.target[e]]) / 2; }
    const edges = Array.from({ length: g.edgeCount }, (_, e) => e);
    edges.sort((a, b) => this.edgeDepth[a] - this.edgeDepth[b] || a - b);
    this.edgeOrder.set(edges);
    this.grid = null; // rebuilt on the next hit test
  }

  request() {
    if (this.pending) { return; }
    this.pending = requestAnimationFrame((time) => {
      this.pending = 0;
      this.step(time);
      this.draw();
    });
  }

  // --- camera -------------------------------------------------------------------------------

  toScreen(qx, qy) {
    return [(qx - this.cx) * this.scale + this.width / 2, (qy - this.cy) * this.scale + this.viewHeight() / 2];
  }

  viewHeight() { return Math.max(80, this.height - this.insetBottom); }

  setInsetBottom(px) {
    this.insetBottom = Math.max(0, Math.min(px, this.height - 80));
    this.request();
  }

  clampScale(value) { return Math.min(MAX_SCALE, Math.max(this.minScale, value)); }

  // Edge of the largest cube on screen, px: it follows the zoom, up to a cap.
  sidePx() { return Math.min(MAX_SIDE_PX, SIDE * this.scale); }

  panBy(dx, dy) {
    this.stopAnimation();
    this.cx -= dx / this.scale;
    this.cy -= dy / this.scale;
    this.request();
  }

  zoomAt(factor, sx, sy) {
    this.stopAnimation();
    const next = this.clampScale(this.scale * factor);
    const ox = sx - this.width / 2;
    const oy = sy - this.viewHeight() / 2;
    this.cx += ox / this.scale - ox / next;
    this.cy += oy / this.scale - oy / next;
    this.scale = next;
    this.request();
  }

  zoomBy(factor) { this.zoomAt(factor, this.width / 2, this.viewHeight() / 2); }

  centerOn(qx, qy) {
    this.stopAnimation();
    this.cx = qx;
    this.cy = qy;
    this.request();
  }

  // The camera that shows the topics of `indices` (all when null), with room around for the labels.
  frame(indices) {
    let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
    const take = (i) => {
      minX = Math.min(minX, this.px[i]); maxX = Math.max(maxX, this.px[i]);
      minY = Math.min(minY, this.py[i]); maxY = Math.max(maxY, this.py[i]);
    };
    if (indices) { indices.forEach(take); } else { for (let i = 0; i < this.graph.count; i++) { take(i); } }
    if (minX === Infinity) { return null; }
    const narrow = this.width < 560;
    const padX = narrow ? 12 : Math.min(110, this.width * 0.09); // room for the labels at the sides
    const padY = narrow ? 30 : 40;
    // A part of the graph leaves topics off screen, so the mini-map shows: keep its column free.
    const mini = indices && this.obstacles.length && !narrow ? this.obstacles[0].w : 0;
    const usableW = Math.max(40, this.width - 2 * padX - mini);
    const usableH = Math.max(40, this.viewHeight() - 2 * padY);
    const w = Math.max(maxX - minX, 1e-3);
    const h = Math.max(maxY - minY, 1e-3);
    const scale = Math.min(MAX_SCALE, usableW / w, usableH / h, 70);
    return { cx: (minX + maxX) / 2 + mini / 2 / scale, cy: (minY + maxY) / 2, scale };
  }

  // On first load: the quarter view in which the whole graph shows largest in this map box (a wide
  // box and a tall phone screen may prefer different sides of the same graph). The first view wins
  // unless another is clearly better.
  chooseView() {
    const g = this.graph;
    const [wx, wy] = this.pivot();
    let best = 0; let bestScale = 0;
    for (let k = 0; k < 4; k++) {
      let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
      for (let i = 0; i < g.count; i++) {
        const [qx, qy] = project(g.x[i], g.y[i], g.z[i], k * QUARTER);
        minX = Math.min(minX, qx); maxX = Math.max(maxX, qx); minY = Math.min(minY, qy); maxY = Math.max(maxY, qy);
      }
      const scale = Math.min((this.width - 120) / Math.max(1e-3, maxX - minX), (this.viewHeight() - 80) / Math.max(1e-3, maxY - minY));
      if (scale > bestScale * (k === 0 ? 1 : 1.12)) { best = k; bestScale = scale; }
    }
    if (best !== this.rotation) { this.setAngle(best * QUARTER, wx, wy); }
  }

  fitAll(animate) {
    const all = this.frame(null);
    if (!all) { return; }
    this.minScale = Math.min(all.scale * 0.5, 4);
    this.flyTo(all, animate);
  }

  fitIndices(indices, animate) {
    const target = this.frame(indices);
    if (target) { this.flyTo(target, animate); }
  }

  // Shows a topic with its neighbours (`around`) when they fit at a size where cubes still read;
  // otherwise centres the topic, zoomed in enough to read its label.
  showNode(i, animate, around) {
    const readable = LABEL_SCALE * 1.2;
    const group = around ? this.frame(around) : null;
    if (group && SIDE * group.scale >= BLOCK_SIDE) {
      group.scale = Math.min(group.scale, readable * 1.6);
      this.flyTo(group, animate);
      return;
    }
    this.flyTo({ cx: this.px[i], cy: this.py[i], scale: Math.max(this.scale, readable) }, animate);
  }

  flyTo(target, animate) {
    this.stopAnimation();
    target.scale = this.clampScale(target.scale);
    if (!animate || this.reduced.matches) {
      this.cx = target.cx; this.cy = target.cy; this.scale = target.scale;
      this.request();
      return;
    }
    const from = { cx: this.cx, cy: this.cy, scale: this.scale };
    this.animation = { kind: "fly", from, to: target, start: -1, duration: 520 };
    this.request();
  }

  // The world point at the middle height under the centre of the screen: the picture turns around it.
  pivot() { return unproject(this.cx, this.cy, this.angle, this.zMid); }

  setAngle(angle, wx, wy) {
    this.angle = angle;
    this.rotation = ((Math.round(angle / QUARTER) % 4) + 4) % 4;
    this.project();
    const [qx, qy] = project(wx, wy, this.zMid, angle);
    this.cx = qx; this.cy = qy;
    this.request();
  }

  // One quarter turn, counter-clockwise on screen seen from above (direction 1) or back (-1), to the
  // next quarter view; after a free turn, to the nearest quarter view that way.
  rotate(direction) {
    this.stopAnimation();
    const [wx, wy] = this.pivot();
    const steps = this.angle / QUARTER;
    const near = Math.round(steps);
    const base = Math.abs(steps - near) < 1e-6 ? near : direction > 0 ? Math.floor(steps) : Math.ceil(steps);
    const to = (base + direction) * QUARTER;
    if (this.reduced.matches) { this.setAngle(to, wx, wy); return; }
    this.animation = { kind: "turn", from: this.angle, to, wx, wy, start: -1, duration: 560 };
    this.request();
  }

  // A free turn by `radians` (Shift and drag).
  orbitBy(radians) {
    this.stopAnimation();
    const [wx, wy] = this.pivot();
    this.setAngle(this.angle + radians, wx, wy);
  }

  orbitByPixels(dx) { this.orbitBy(dx * ORBIT_SPEED); }

  stopAnimation() {
    if (this.animation && this.animation.kind === "turn") {
      const anim = this.animation;
      this.animation = null;
      this.setAngle(anim.to, anim.wx, anim.wy);
    }
    this.animation = null;
  }

  step(time) {
    const anim = this.animation;
    if (!anim) { return; }
    if (anim.start < 0) { anim.start = time; }
    const t = Math.min(1, (time - anim.start) / anim.duration);
    const k = ease(t);
    if (anim.kind === "fly") {
      this.cx = anim.from.cx + (anim.to.cx - anim.from.cx) * k;
      this.cy = anim.from.cy + (anim.to.cy - anim.from.cy) * k;
      this.scale = Math.exp(Math.log(anim.from.scale) + (Math.log(anim.to.scale) - Math.log(anim.from.scale)) * k);
    } else {
      this.setAngle(anim.from + (anim.to - anim.from) * k, anim.wx, anim.wy);
    }
    if (t < 1) { this.request(); } else { this.animation = null; }
  }

  // --- highlight state --------------------------------------------------------------------

  setFocus(i) {
    this.focus = i;
    this.role.fill(0);
    if (i >= 0) {
      const g = this.graph;
      for (let k = g.before.start[i]; k < g.before.start[i + 1]; k++) {
        this.role[g.before.list[k]] = g.before.kind[k] === STRONG ? ROLE_STRONG : ROLE_WEAK;
      }
      for (let k = g.after.start[i]; k < g.after.start[i + 1]; k++) { this.role[g.after.list[k]] = ROLE_AFTER; }
      this.role[i] = ROLE_FOCUS;
    }
    this.request();
  }

  // steps: [{ index, number }] of the trail shown in the panel, or [] to clear it.
  setTrail(steps) {
    this.trail.clear();
    this.inTrail.fill(0);
    for (const step of steps) { this.trail.set(step.index, step.number); this.inTrail[step.index] = 1; }
    this.request();
  }

  setHover(i) {
    if (i === this.hover) { return; }
    this.hover = i;
    this.request();
  }

  // --- hit test ---------------------------------------------------------------------------

  buildGrid() {
    const g = this.graph;
    let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
    for (let i = 0; i < g.count; i++) {
      minX = Math.min(minX, this.px[i]); maxX = Math.max(maxX, this.px[i]);
      minY = Math.min(minY, this.py[i]); maxY = Math.max(maxY, this.py[i]);
    }
    const cols = Math.max(1, Math.ceil((maxX - minX) / CELL) + 1);
    const rows = Math.max(1, Math.ceil((maxY - minY) / CELL) + 1);
    const cellOf = new Uint32Array(g.count);
    const start = new Uint32Array(cols * rows + 1);
    for (let i = 0; i < g.count; i++) {
      const cell = Math.floor((this.py[i] - minY) / CELL) * cols + Math.floor((this.px[i] - minX) / CELL);
      cellOf[i] = cell;
      start[cell + 1]++;
    }
    for (let c = 0; c < cols * rows; c++) { start[c + 1] += start[c]; }
    const fill = start.slice(0, cols * rows);
    const items = new Uint32Array(g.count);
    for (let i = 0; i < g.count; i++) { items[fill[cellOf[i]]++] = i; }
    this.grid = { minX, minY, cols, rows, start, items };
  }

  // The topic under a screen point, or -1: its label, else its cube (the nearest one wins a tie).
  pick(sx, sy) {
    if (this.animation && this.animation.kind === "turn") { return -1; }
    const label = labelAt(this, sx, sy);
    if (label >= 0) { return label; }
    if (!this.grid) { this.buildGrid(); }
    const grid = this.grid;
    const qx = (sx - this.width / 2) / this.scale + this.cx;
    const qy = (sy - this.viewHeight() / 2) / this.scale + this.cy;
    const radius = Math.max(this.sidePx() * 1.05, 14) / this.scale;
    const c0 = Math.max(0, Math.floor((qx - radius - grid.minX) / CELL));
    const c1 = Math.min(grid.cols - 1, Math.floor((qx + radius - grid.minX) / CELL));
    const r0 = Math.max(0, Math.floor((qy - radius - grid.minY) / CELL));
    const r1 = Math.min(grid.rows - 1, Math.floor((qy + radius - grid.minY) / CELL));
    let best = -1;
    let bestScore = Infinity;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const cell = r * grid.cols + c;
        for (let k = grid.start[cell]; k < grid.start[cell + 1]; k++) {
          const i = grid.items[k];
          const d = Math.hypot(this.px[i] - qx, this.py[i] - qy);
          if (d > radius) { continue; }
          const score = d - this.depth[i] * 1e-4;
          if (score < bestScore) { bestScore = score; best = i; }
        }
      }
    }
    return best;
  }

  // Screen point of a topic's cube (its centre), for tests and for keyboard moves.
  screenOf(i) {
    const [x, y] = this.toScreen(this.px[i], this.py[i]);
    return { x, y };
  }

  // Bounding boxes of the cubes on screen in the last frame, for tests: [{ i, x, y, w, h }].
  nodeBoxes() {
    const boxes = [];
    for (let i = 0; i < this.graph.count; i++) {
      if (!this.onScreen(i)) { continue; }
      const e = this.edgePx[i];
      const a = e * Math.cos(Math.PI / 6);
      boxes.push({ i, x: this.sx[i] - a, y: this.sy[i] - e, w: 2 * a, h: 2 * e });
    }
    return boxes;
  }

  // --- drawing ----------------------------------------------------------------------------

  draw() {
    const started = performance.now();
    const ctx = this.ctx;
    const g = this.graph;
    const s = this.scale;
    const w = this.width;
    const h = this.height;
    const halfW = w / 2;
    const halfH = this.viewHeight() / 2;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    let side = this.sidePx();
    let visible = 0;
    let inside = 0;
    const pad = 40;
    const viewH = this.viewHeight();
    for (let i = 0; i < g.count; i++) {
      const x = (this.px[i] - this.cx) * s + halfW;
      const y = (this.py[i] - this.cy) * s + halfH;
      this.sx[i] = x;
      this.sy[i] = y;
      this.edgePx[i] = side * g.size[i] * this.shrink[i];
      if (x > -pad && x < w + pad && y > -pad && y < h + pad) { visible++; }
      if (x > 0 && x < w && y > 0 && y < viewH) { inside++; }
    }
    // With every topic on screen the mini-map has nothing to show and only hides a corner of the map.
    this.allOnScreen = inside === g.count;
    // A few topics always get readable cubes, even when the whole graph is fitted on a phone.
    if (visible <= FEW && side < FEW_SIDE_PX) {
      const factor = FEW_SIDE_PX / side;
      side = FEW_SIDE_PX;
      for (let i = 0; i < g.count; i++) { this.edgePx[i] *= factor; }
    }
    this.mode = side < DOT_SIDE ? "dot" : side < BLOCK_SIDE || visible > BLOCK_LIMIT ? "tile" : "block";
    drawScene(this, this.mode);
    drawBadges(this);
    drawLabels(this, visible);
    this.lastDrawMs = performance.now() - started;
    if (this.onFrame) { this.onFrame(); }
  }

  lit(i) { return this.focus < 0 || this.role[i] !== 0 || this.inTrail[i] === 1; }

  onScreen(i) {
    const x = this.sx[i]; const y = this.sy[i];
    return x > -20 && x < this.width + 20 && y > -20 && y < this.height + 20;
  }
}

export { ROLE_AFTER, ROLE_FOCUS, ROLE_STRONG, ROLE_WEAK };
