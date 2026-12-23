/*
 * Labels of the map: each topic's title, wrapped on at most three lines, placed beside its cube where it
 * covers no other label and no other cube (a greedy point-feature placement with eight candidate
 * positions in three rings, as in cartographic label placement; Christensen, Marks and Shieber 1995).
 *
 * When few topics are on screen (EVERY_LIMIT), every one gets its label: if no candidate is free, the
 * one that covers least is used. Further out, the focused topic, the one under
 * the pointer and their neighbours come first, then the larger cubes, and a label that does not fit
 * is left out. The boxes of the drawn labels are kept for the hit test (a click on a label opens its
 * topic) and for the browser tests.
 */

import { ROLE_FOCUS } from "./graph-draw.js";
import { C30 } from "./graph-projection.js";

const EVERY_LIMIT = 120; // topics on screen up to which every one gets a label
const LABEL_LIMIT = 400;
const BLOCK_LABELS = 200; // labels tried, largest cubes first, when not every topic gets one
const TILE_LABELS = 60;
const CELL = 24; // collision grid cell, px
const GAP = 5; // px between a cube and its label
const RING = 16; // px further out for the second ring of candidates
const NUDGE = 5; // px of the small vertical nudges
const RING_COST = 6; // cost of each ring further out (a label crossing one line costs about 2)
const EDGE_OBSTACLES = 400; // edges on screen up to which labels avoid crossing them
const EDGE_WEIGHT = 0.03; // cost of a label crossing a line, per px², against 1 for a label or a cube
const HALO = 8; // px around another cube that a label avoids, if it can
const HALO_WEIGHT = 0.02;
const SEARCH_LIMIT = 40; // labels up to which the placement is refined by local search
const SWEEPS = 4;

function font(view) {
  const narrow = view.width < 560;
  return { size: narrow ? 12 : 13, line: narrow ? 14 : 16, max: narrow ? 118 : 150 };
}

// The title on at most three lines no wider than `max`, cut with an ellipsis when it does not fit.
function wrap(ctx, title, max) {
  const words = title.split(/\s+/);
  const lines = [];
  let current = "";
  for (const word of words) {
    const next = current ? current + " " + word : word;
    if (!current || ctx.measureText(next).width <= max) { current = next; continue; }
    lines.push(current);
    current = word;
  }
  if (current) { lines.push(current); }
  if (lines.length > 3) { lines.splice(2, lines.length - 2, lines.slice(2).join(" ")); }
  return lines.map((line) => {
    if (ctx.measureText(line).width <= max) { return line; }
    let cut = line;
    while (cut.length > 1 && ctx.measureText(cut + "…").width > max) { cut = cut.slice(0, -1); }
    return cut.trimEnd() + "…";
  });
}

function textOf(view, i, f) {
  let item = view.labelCache.get(i);
  if (!item) {
    const lines = wrap(view.ctx, view.graph.titles[i], f.max);
    let width = 0;
    for (const line of lines) { width = Math.max(width, view.ctx.measureText(line).width); }
    item = { lines, w: Math.ceil(width) + 2, h: lines.length * f.line };
    view.labelCache.set(i, item);
  }
  return item;
}

class Grid {
  constructor() { this.cells = new Map(); this.rects = []; }

  keys(r, fn) {
    const c0 = Math.floor(r.x / CELL); const c1 = Math.floor((r.x + r.w) / CELL);
    const r0 = Math.floor(r.y / CELL); const r1 = Math.floor((r.y + r.h) / CELL);
    for (let row = r0; row <= r1; row++) { for (let col = c0; col <= c1; col++) { fn(col * 100003 + row); } }
  }

  add(r) {
    const index = this.rects.length;
    this.rects.push(r);
    this.keys(r, (key) => {
      const list = this.cells.get(key);
      if (list) { list.push(index); } else { this.cells.set(key, [index]); }
    });
  }

  // Area of `r` covered by the stored rectangles, except `owner`'s own cube; lines count little.
  cover(r, owner) {
    let area = 0;
    const seen = new Set();
    this.keys(r, (key) => {
      const list = this.cells.get(key);
      if (!list) { return; }
      for (const index of list) {
        if (seen.has(index)) { continue; }
        seen.add(index);
        const o = this.rects[index];
        if (o.cube === owner || o.owner === owner) { continue; }
        const w = Math.min(r.x + r.w, o.x + o.w) - Math.max(r.x, o.x);
        const h = Math.min(r.y + r.h, o.y + o.h) - Math.max(r.y, o.y);
        if (w > 0 && h > 0) { area += w * h * (o.cube === -3 ? EDGE_WEIGHT : o.cube === -4 ? HALO_WEIGHT : 1); }
      }
    });
    return area;
  }
}

// Candidate boxes for a label w x h beside a cube of edge e at (x, y), best first; with `slide`, also
// slid along each side.
function candidates(x, y, e, w, h, slide) {
  const a = e * C30;
  const out = [];
  [0, RING, 2 * RING].forEach((extra, ring) => {
    const g = GAP + extra;
    const far = ring * RING_COST; // a label further from its cube is harder to tie to it
    out.push(
      [x + a + g, y - h / 2, far], // right
      [x - a - g - w, y - h / 2, far + 0.4], // left
      [x - w / 2, y + e + g - 2, far + 0.8], // below
      [x - w / 2, y - e - g - h + 2, far + 1], // above
      [x + a * 0.5 + g, y - e - h + 2, far + 1.4], // upper right
      [x + a * 0.5 + g, y + e - 2, far + 1.4], // lower right
      [x - a * 0.5 - g - w, y - e - h + 2, far + 1.6], // upper left
      [x - a * 0.5 - g - w, y + e - 2, far + 1.6], // lower left
    );
    if (slide) {
      // The slider model: the same sides, slid along the cube (van Kreveld, Strijk and Wolff 1999).
      const s = far + 2;
      out.push(
        [x + a + g, y - h * 0.15, s], [x + a + g, y - h * 0.85, s], [x - a - g - w, y - h * 0.15, s], [x - a - g - w, y - h * 0.85, s],
        [x - w * 0.15, y + e + g - 2, s], [x - w * 0.85, y + e + g - 2, s], [x - w * 0.15, y - e - g - h + 2, s], [x - w * 0.85, y - e - g - h + 2, s],
      );
    }
  });
  if (slide) {
    // Small nudges up and down, for the last few pixels in a crowded corner.
    const count = out.length;
    for (let k = 0; k < count; k++) { out.push([out[k][0], out[k][1] - NUDGE, out[k][2] + 1], [out[k][0], out[k][1] + NUDGE, out[k][2] + 1]); }
  }
  return out;
}

export function drawLabels(view, visible) {
  const g = view.graph;
  const ctx = view.ctx;
  view.labelBoxes = [];
  const f = font(view);
  ctx.font = "600 " + f.size + "px " + view.fontFamily;
  const every = visible <= EVERY_LIMIT; // more than that, overlapping labels would be unreadable
  const chosen = new Uint8Array(g.count);
  const picks = [];
  const add = (i) => { if (i >= 0 && !chosen[i] && view.onScreen(i)) { chosen[i] = 1; picks.push(i); } };
  add(view.focus); add(view.hover);
  if (view.focus >= 0) {
    for (let i = 0; i < g.count; i++) { if (view.role[i] > ROLE_FOCUS) { add(i); } }
    for (const i of view.trail.keys()) { add(i); }
  }
  if (view.mode !== "dot" || every) {
    const rest = [];
    for (let i = 0; i < g.count; i++) { if (!chosen[i] && view.onScreen(i)) { rest.push(i); } }
    rest.sort((p, q) => g.size[q] - g.size[p] || p - q);
    const limit = every ? LABEL_LIMIT : view.mode === "block" ? BLOCK_LABELS : TILE_LABELS;
    for (const i of rest) { if (picks.length >= limit) { break; } add(i); }
  }
  if (!picks.length) { return; }
  // A pan moves every label with its cube: the placement of the last frame is kept while the zoom,
  // the angle, the highlight and the labelled topics stay the same.
  const key = [view.scale, view.angle, view.focus, view.hover, view.trail.size, view.width, view.height,
    view.insetBottom, view.mode, view.allOnScreen, picks.join(",")].join("|");
  const memo = view.labelMemo;
  if (memo && memo.key === key) {
    paint(view, f, memo.items.map(([i, dx, dy, w, h, text]) => [i, { x: view.sx[i] + dx, y: view.sy[i] + dy, w, h }, text]));
    return;
  }
  const small = every && picks.length <= SEARCH_LIMIT;
  const grid = new Grid();
  const width = view.width; const height = view.viewHeight();
  for (const o of view.allOnScreen ? [] : view.obstacles) { grid.add({ x: o.x, y: o.y, w: o.w, h: o.h, cube: -2 }); }
  if (view.mode !== "dot") {
    for (let i = 0; i < g.count; i++) {
      if (!view.onScreen(i)) { continue; }
      const e = view.edgePx[i]; const a = e * C30;
      grid.add({ x: view.sx[i] - a, y: view.sy[i] - e, w: 2 * a, h: 2 * e, cube: i });
      if (small) { grid.add({ x: view.sx[i] - a - HALO, y: view.sy[i] - e - HALO, w: 2 * (a + HALO), h: 2 * (e + HALO), cube: -4, owner: i }); }
    }
  }
  // Edges are soft obstacles: a label may cross a line when nothing else is free, but prefers not to.
  if (view.mode === "block" && view.edgesOnScreen <= EDGE_OBSTACLES) {
    for (let e = 0; e < g.edgeCount; e++) {
      const a = g.source[e]; const b = g.target[e];
      if (!view.onScreen(a) && !view.onScreen(b)) { continue; }
      const dx = view.sx[b] - view.sx[a]; const dy = view.sy[b] - view.sy[a];
      const steps = Math.floor(Math.hypot(dx, dy) / 10);
      for (let k = 1; k < steps; k++) {
        grid.add({ x: view.sx[a] + dx * k / steps - 2, y: view.sy[a] + dy * k / steps - 2, w: 4, h: 4, cube: -3 });
      }
    }
  }
  // Greedy, best candidate first; with few labels, a few sweeps then move each label to its best
  // place given all the others (a local search), so an early choice does not block a later label.
  const placed = [];
  const cost = (i, penalty, box, skip) => {
    const outside = box.x < 2 || box.y < 2 || box.x + box.w > width - 2 || box.y + box.h > height - 2;
    let value = grid.cover(box, i) + (outside ? 1e6 : 0) + penalty;
    if (small) {
      for (const other of placed) {
        if (other === skip) { continue; }
        const o = other[1];
        const w = Math.min(box.x + box.w, o.x + o.w) - Math.max(box.x, o.x);
        const h = Math.min(box.y + box.h, o.y + o.h) - Math.max(box.y, o.y);
        if (w > 0 && h > 0) { value += w * h; }
      }
    }
    return value;
  };
  const bestFor = (i, text, skip) => {
    let best = null; let bestCost = Infinity; let bestPenalty = 0;
    candidates(view.sx[i], view.sy[i], view.edgePx[i], text.w, text.h, small).forEach(([x, y, penalty]) => {
      const box = { x, y, w: text.w, h: text.h };
      const value = cost(i, penalty, box, skip);
      if (value < bestCost) { best = box; bestCost = value; bestPenalty = penalty; }
    });
    return [best, bestCost, bestPenalty];
  };
  for (const i of picks) {
    const forced = every || view.role[i] !== 0 || i === view.hover || view.inTrail[i] === 1;
    const text = textOf(view, i, f);
    const [best, bestCost, bestPenalty] = bestFor(i, text, null);
    if (!best || (bestCost - bestPenalty >= 8 && !forced)) { continue; } // below 8, only lines are crossed
    const item = [i, best, text, bestPenalty];
    placed.push(item);
    if (!small) { grid.add({ ...best, cube: -1 }); }
  }
  if (small) {
    for (let sweep = 0; sweep < SWEEPS; sweep++) {
      let changed = false;
      for (const item of placed) {
        const current = cost(item[0], item[3], item[1], item);
        const [best, bestCost, bestPenalty] = bestFor(item[0], item[2], item);
        if (best && bestCost < current - 0.5 && (best.x !== item[1].x || best.y !== item[1].y)) { item[1] = best; item[3] = bestPenalty; changed = true; }
      }
      if (!changed) { break; }
    }
  }
  view.labelMemo = { key, items: placed.map(([i, box, text]) => [i, box.x - view.sx[i], box.y - view.sy[i], box.w, box.h, text]) };
  paint(view, f, placed);
}

function paint(view, f, placed) {
  const ctx = view.ctx;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.lineJoin = "round";
  for (const [i, box, text] of placed) {
    ctx.globalAlpha = view.lit(i) ? 1 : 0.5;
    ctx.strokeStyle = view.color.bg;
    ctx.lineWidth = 4;
    ctx.fillStyle = view.color.text;
    text.lines.forEach((line, k) => {
      const y = box.y + k * f.line + (f.line - f.size) / 2;
      ctx.strokeText(line, box.x + 1, y);
      ctx.fillText(line, box.x + 1, y);
    });
    view.labelBoxes.push({ i, x: box.x, y: box.y, w: box.w, h: box.h });
  }
  ctx.globalAlpha = 1;
}

// The topic whose label is under a screen point, or -1 (the last drawn is on top).
export function labelAt(view, x, y) {
  for (let k = view.labelBoxes.length - 1; k >= 0; k--) {
    const b = view.labelBoxes[k];
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { return b.i; }
  }
  return -1;
}
