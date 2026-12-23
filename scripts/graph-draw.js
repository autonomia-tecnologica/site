/*
 * Drawing of the map in space: cubes and edges, and the trail badges. There is no floor: the picture
 * is only topics and the arrows between them.
 *
 * Up close, cubes and edges are painted together from back to front (painter's algorithm), so a
 * nearer cube hides the part of a farther line behind it, and every edge has a thin halo in the
 * background colour, stops at the boundary of its cubes, and ends in an arrow head of a fixed size,
 * outlined so it reads on any colour. Far out, topics are dots or flat glyphs in one path and edges
 * are thin batched lines, fainter as more are on screen, so a large graph never turns into a hairball.
 * Each function reads the screen positions that MapView.draw() computed for the frame.
 */

import { STRONG } from "./graph-data.js";
import { C30 } from "./graph-projection.js";

export const SIDE = 0.8; // edge of the largest cube, in world units (graph_layout.py has the same constant)
export const MAX_SIDE_PX = 46; // the largest cube never grows past this on screen
export const DOT_SIDE = 3.5; // px of the largest cube below which topics are dots
export const BLOCK_SIDE = 6; // px of the largest cube from which topics are cubes
export const LABEL_SCALE = 30; // px per world unit at which a topic shown alone reads well
export const BANDS = 4; // depth bands of the atmospheric fade
export const ROLE_FOCUS = 1;
export const ROLE_STRONG = 2;
export const ROLE_WEAK = 3;
export const ROLE_AFTER = 4;
const CROWDED_EDGES = 300; // edges on screen above which far weak edges lose their dashes
const CROWD = 160; // edges with an end on screen above which the plain ones fade (to 40% at most)
const DASH = [6, 4];
const DASH_PERIOD = 10;
const HEAD = 10; // px from the base of an arrow head to its tip
const HEAD_FOCUS = 13;
const GAP = 2; // px between a cube and the end of a line
const clipped = new Float64Array(2); // the visible part of the last clipped segment, as [t0, t1]

// Clips the segment to the viewport (Liang-Barsky); false when nothing of it is on screen.
function clip(x1, y1, x2, y2, w, h) {
  let t0 = 0; let t1 = 1;
  const dx = x2 - x1; const dy = y2 - y1;
  for (let k = 0; k < 4; k++) {
    const p = k === 0 ? -dx : k === 1 ? dx : k === 2 ? -dy : dy;
    const q = k === 0 ? x1 + 4 : k === 1 ? w + 4 - x1 : k === 2 ? y1 + 4 : h + 4 - y1;
    if (p === 0) { if (q < 0) { return false; } continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) { return false; } if (r > t0) { t0 = r; } } else { if (r < t0) { return false; } if (r < t1) { t1 = r; } }
  }
  clipped[0] = t0; clipped[1] = t1;
  return true;
}

// Distance from the centre of a cube glyph (a regular hexagon, pointed at the top, of circumradius
// `e`) to its outline, in the direction (ux, uy).
function toOutline(e, ux, uy) {
  let deg = Math.atan2(uy, ux) * 180 / Math.PI;
  deg = ((deg % 60) + 60) % 60;
  if (deg > 30) { deg -= 60; }
  return e * C30 / Math.cos(deg * Math.PI / 180);
}

// How an edge looks in this frame: 0 plain, 1 on the open topic's trail, 2 touching the focused
// topic, -1 faded (something else is focused).
function edgeRole(view, e) {
  if (view.focus < 0) { return 0; }
  const a = view.graph.source[e]; const b = view.graph.target[e];
  if (a === view.focus || b === view.focus) { return 2; }
  if (view.trail.size && (view.inTrail[a] || a === view.focus) && (view.inTrail[b] || b === view.focus)) { return 1; }
  return -1;
}

export function drawScene(view, mode) {
  if (mode === "block") { drawDepthOrdered(view); return; }
  drawFar(view, mode);
}

// --- up close: cubes and edges back to front --------------------------------------------------

function drawDepthOrdered(view) {
  const g = view.graph;
  const ctx = view.ctx;
  const w = view.width; const h = view.height;
  // Edges that only pass through the view (both ends off screen) say little up close: they are drawn
  // first, thin and faint, in one path. The others fade a little when many are on screen.
  const passing = new Path2D();
  let ends = 0;
  let passingCount = 0;
  for (let e = 0; e < g.edgeCount; e++) {
    const a = g.source[e]; const b = g.target[e];
    if (view.onScreen(a) || view.onScreen(b)) { ends++; continue; }
    if (edgeRole(view, e) > 0 || !clip(view.sx[a], view.sy[a], view.sx[b], view.sy[b], w, h)) { continue; }
    const x1 = view.sx[a]; const y1 = view.sy[a]; const x2 = view.sx[b]; const y2 = view.sy[b];
    passing.moveTo(x1 + (x2 - x1) * clipped[0], y1 + (y2 - y1) * clipped[0]);
    passing.lineTo(x1 + (x2 - x1) * clipped[1], y1 + (y2 - y1) * clipped[1]);
    passingCount++;
  }
  ctx.lineCap = "butt";
  ctx.lineJoin = "round";
  ctx.setLineDash([]);
  if (passingCount) {
    ctx.globalAlpha = 0.18;
    ctx.lineWidth = 1;
    ctx.strokeStyle = view.color["dep-weak"];
    ctx.stroke(passing);
    ctx.globalAlpha = 1;
  }
  view.edgeAlpha = Math.min(1, Math.max(0.4, CROWD / Math.max(1, ends)));
  view.crowded = ends > CROWDED_EDGES; // then plain edges lose the halo and the dashes
  let k = 0;
  let count = passingCount;
  for (let n = 0; n < g.count; n++) {
    const i = view.order[n];
    while (k < g.edgeCount && view.edgeDepth[view.edgeOrder[k]] <= view.depth[i]) {
      if (drawEdge(view, view.edgeOrder[k])) { count++; }
      k++;
    }
    const x = view.sx[i]; const y = view.sy[i]; const e = view.edgePx[i];
    if (x < -e || x > w + e || y < -e || y > h + e) { continue; }
    drawCube(view, i, e);
  }
  for (; k < g.edgeCount; k++) { if (drawEdge(view, view.edgeOrder[k])) { count++; } }
  ctx.globalAlpha = 1;
  view.edgesOnScreen = count;
}

// One edge with its halo and arrow head; false when it is off screen.
function drawEdge(view, e) {
  const g = view.graph;
  const ctx = view.ctx;
  const a = g.source[e]; const b = g.target[e];
  const role = edgeRole(view, e);
  if (role <= 0 && !view.onScreen(a) && !view.onScreen(b)) { return false; } // drawn as passing
  const x1 = view.sx[a]; const y1 = view.sy[a]; const x2 = view.sx[b]; const y2 = view.sy[b];
  const dx = x2 - x1; const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (length < 1) { return false; }
  const ux = dx / length; const uy = dy / length;
  const start = toOutline(view.edgePx[a], ux, uy) + GAP;
  const end = toOutline(view.edgePx[b], -ux, -uy) + GAP;
  const head = role === 2 ? HEAD_FOCUS : HEAD;
  if (length - start - end < head + 4) { return false; }
  const ax = x1 + ux * start; const ay = y1 + uy * start; // where the line leaves the source
  const tx = x2 - ux * end; const ty = y2 - uy * end; // tip of the arrow, at the target's outline
  const bx = tx - ux * head * 0.8; const by = ty - uy * head * 0.8; // the line ends under the head
  if (!clip(ax, ay, tx, ty, view.width, view.height)) { return false; }
  const strong = g.strength[e] === STRONG;
  const band = Math.min(view.band[a], view.band[b]);
  const colors = role < 0 ? view.dim : role > 0 ? view.color : view.palette[band];
  const color = strong ? colors["dep-strong"] : colors["dep-weak"];
  const width = role === 2 ? 2.6 : role === 1 ? 2 : role < 0 ? 1 : 1.3 + 0.25 * band;
  ctx.globalAlpha = role > 0 || view.mode !== "block" ? 1 : view.edgeAlpha;
  const tipVisible = clipped[1] === 1;
  // Only the part on screen is stroked: a long dashed line off screen costs raster time.
  if (clip(ax, ay, bx, by, view.width, view.height)) {
    const run = Math.hypot(bx - ax, by - ay) || 1;
    const t0 = clipped[0] > 0 ? Math.floor(clipped[0] * run / DASH_PERIOD) * DASH_PERIOD / run : 0; // keeps the dash phase
    ctx.beginPath();
    ctx.moveTo(ax + (bx - ax) * t0, ay + (by - ay) * t0);
    ctx.lineTo(ax + (bx - ax) * clipped[1], ay + (by - ay) * clipped[1]);
    // The halo: a solid line in the background colour under the line, so it reads over anything.
    ctx.setLineDash([]);
    const plain = role <= 0 && view.crowded && view.mode === "block";
    if (!plain) {
      ctx.strokeStyle = view.color.bg;
      ctx.lineWidth = width + 3;
      ctx.stroke();
    }
    // Dashes cost the most to raster: with many edges on screen a plain weak edge is solid, thinner
    // and lighter instead; highlighted edges keep their dashes at any count.
    if (!strong && !plain) { ctx.setLineDash(DASH); }
    if (!strong && plain) { ctx.lineWidth = width * 0.6; ctx.globalAlpha *= 0.7; }
    ctx.strokeStyle = color;
    if (strong || !plain) { ctx.lineWidth = width; }
    ctx.stroke();
  }
  if (!tipVisible) { return true; }
  // The arrow head: a fixed size, whatever the zoom, outlined in the background colour.
  const half = head * 0.42;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(tx - ux * head - uy * half, ty - uy * head + ux * half);
  ctx.lineTo(tx - ux * head * 0.78, ty - uy * head * 0.78);
  ctx.lineTo(tx - ux * head + uy * half, ty - uy * head - ux * half);
  ctx.closePath();
  ctx.lineWidth = 2;
  ctx.strokeStyle = view.color.bg;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
  return true;
}

export function topColor(view, i, colors) {
  const role = view.role[i];
  if (role === ROLE_FOCUS) { return view.color.accent; }
  if (role === ROLE_STRONG) { return view.color["dep-strong"]; }
  if (role === ROLE_WEAK) { return view.color["dep-weak"]; }
  if (role === ROLE_AFTER) { return view.color.link; }
  return colors["surface-elevated"];
}

// One cube glyph of edge `e` px centred on the topic: the top and the two sides facing the camera,
// all opaque. A topic with no material yet has a dashed outline.
export function drawCube(view, i, e) {
  const ctx = view.ctx;
  const lit = view.lit(i);
  const colors = lit ? view.palette[view.band[i]] : view.dim;
  const x = view.sx[i]; const y = view.sy[i];
  const a = e * C30; const b = e / 2;
  const role = view.role[i];
  const special = role !== 0 || i === view.hover;
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
  ctx.fillStyle = role === ROLE_FOCUS ? view.color["surface-brand"] : colors.surface;
  ctx.beginPath();
  ctx.moveTo(x - a, y - b); ctx.lineTo(x, y); ctx.lineTo(x, y + e); ctx.lineTo(x - a, y + b); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = role === ROLE_FOCUS ? view.color["surface-brand"] : colors.border;
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x + a, y - b); ctx.lineTo(x + a, y + b); ctx.lineTo(x, y + e); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = lit ? topColor(view, i, colors) : colors["surface-elevated"];
  ctx.beginPath();
  ctx.moveTo(x, y - e); ctx.lineTo(x + a, y - b); ctx.lineTo(x, y); ctx.lineTo(x - a, y - b); ctx.closePath();
  ctx.fill();
  // Outline of the whole glyph and the three inner edges.
  ctx.beginPath();
  ctx.moveTo(x, y - e); ctx.lineTo(x + a, y - b); ctx.lineTo(x + a, y + b); ctx.lineTo(x, y + e);
  ctx.lineTo(x - a, y + b); ctx.lineTo(x - a, y - b); ctx.closePath();
  ctx.moveTo(x - a, y - b); ctx.lineTo(x, y); ctx.lineTo(x + a, y - b);
  ctx.moveTo(x, y); ctx.lineTo(x, y + e);
  if (!view.graph.refs[i]) { ctx.setLineDash([3, 2]); }
  ctx.strokeStyle = i === view.hover ? view.color.focus : role === ROLE_FOCUS ? view.color.text : lit ? view.color["border-strong"] : colors["border-strong"];
  ctx.lineWidth = i === view.hover || role === ROLE_FOCUS ? 2.5 : special ? 1.5 : 1;
  ctx.stroke();
  ctx.setLineDash([]);
}

// --- far out: batched edges, then dots or flat glyphs ----------------------------------------

function drawFar(view, mode) {
  const g = view.graph;
  const ctx = view.ctx;
  const w = view.width; const h = view.height;
  const strong = new Path2D(); const weak = new Path2D();
  const lit = [];
  let count = 0;
  for (let e = 0; e < g.edgeCount; e++) {
    const a = g.source[e]; const b = g.target[e];
    const x1 = view.sx[a]; const y1 = view.sy[a]; const x2 = view.sx[b]; const y2 = view.sy[b];
    if (!clip(x1, y1, x2, y2, w, h)) { continue; }
    count++;
    const role = edgeRole(view, e);
    if (role > 0) { lit.push(e); continue; }
    const path = g.strength[e] === STRONG ? strong : weak;
    path.moveTo(x1 + (x2 - x1) * clipped[0], y1 + (y2 - y1) * clipped[0]);
    path.lineTo(x1 + (x2 - x1) * clipped[1], y1 + (y2 - y1) * clipped[1]);
  }
  view.edgesOnScreen = count;
  const crowded = count > CROWDED_EDGES;
  const alpha = view.focus >= 0 ? 0.12 : Math.min(0.55, Math.max(0.1, 900 / Math.max(1, count)));
  ctx.lineCap = "round";
  ctx.lineWidth = crowded ? 0.8 : 1.1;
  ctx.globalAlpha = alpha;
  ctx.setLineDash([]);
  ctx.strokeStyle = view.color["dep-strong"];
  ctx.stroke(strong);
  ctx.setLineDash(mode === "tile" && !crowded ? DASH : []);
  ctx.globalAlpha = crowded ? alpha * 0.7 : alpha;
  ctx.strokeStyle = view.color["dep-weak"];
  ctx.stroke(weak);
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  // One path per look: the plain topics, then the faded ones; highlighted ones are cubes on top.
  const plain = new Path2D(); const faded = new Path2D();
  let tiles = 0;
  for (let i = 0; i < g.count; i++) {
    const x = view.sx[i]; const y = view.sy[i];
    if (x < -10 || x > w + 10 || y < -10 || y > h + 10 || view.role[i] !== 0 || i === view.hover) { continue; }
    const path = view.lit(i) ? plain : faded;
    if (mode === "dot") {
      const r = 1 + 1.4 * g.size[i];
      path.rect(x - r, y - r, r * 2, r * 2);
    } else {
      // A flat glyph: the outline of the cube as a rhombus, cheaper to fill than the hexagon.
      const e = view.edgePx[i]; const a = e * C30;
      path.moveTo(x, y - e); path.lineTo(x + a, y); path.lineTo(x, y + e); path.lineTo(x - a, y); path.closePath();
      tiles++;
    }
  }
  ctx.lineWidth = 0.75;
  for (const [path, colors] of [[faded, view.dim], [plain, view.color]]) {
    ctx.fillStyle = mode === "dot" ? colors["text-muted"] : colors["surface-elevated"];
    ctx.strokeStyle = colors["border-strong"];
    ctx.fill(path);
    if (mode === "tile" && tiles < 1500) { ctx.stroke(path); }
  }
  // The edges of the focused topic and its trail, then its cubes, on top and readable.
  const side = Math.max(view.sidePx(), 9);
  for (let i = 0; i < g.count; i++) {
    if (view.role[i] !== 0 || view.inTrail[i] || i === view.hover) { view.edgePx[i] = side * g.size[i]; }
  }
  for (const e of lit) { drawEdge(view, e); }
  for (let n = 0; n < g.count; n++) {
    const i = view.order[n];
    if (view.role[i] !== 0 || view.inTrail[i] || i === view.hover) { drawCube(view, i, view.edgePx[i]); }
  }
}

// The numbers of the study trail, at the upper left of their cubes.
export function drawBadges(view) {
  if (!view.trail.size || view.mode === "dot" && view.focus < 0) { return; }
  const ctx = view.ctx;
  ctx.font = "700 11px " + view.fontFamily;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const [i, number] of view.trail) {
    const e = view.edgePx[i];
    const x = view.sx[i] - e * C30; const y = view.sy[i] - e / 2;
    if (x < -20 || x > view.width + 20 || y < -20 || y > view.height + 20) { continue; }
    ctx.fillStyle = view.color.accent;
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = view.color["on-accent"];
    ctx.fillText(String(number), x, y + 0.5);
  }
}
