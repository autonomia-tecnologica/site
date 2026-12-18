/*
 * Knowledge graph data: the map payload written by the build (graph_layout.map_payload), parsed
 * once into typed arrays, with the adjacency in compressed rows (CSR) for both directions.
 * Topics are kept in id order, so comparing two indices compares two ids.
 * studyTrail() mirrors compute_trail in src/build/graph.py: the closure of the prerequisites in
 * study order (dependencies first, ties by the smaller id), required when reached by strong
 * dependencies only ("the weakest link" of the path decides, the strongest path wins).
 */

export const STRONG = 1;

// Lower case without accents, so "seguranca" finds "Segurança".
export function fold(text) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function rows(count, from, to, strength) {
  const start = new Uint32Array(count + 1);
  for (let e = 0; e < from.length; e++) { start[from[e] + 1]++; }
  for (let i = 0; i < count; i++) { start[i + 1] += start[i]; }
  const fill = start.slice(0, count);
  const list = new Uint32Array(from.length);
  const kind = new Uint8Array(from.length);
  for (let e = 0; e < from.length; e++) {
    const slot = fill[from[e]]++;
    list[slot] = to[e];
    kind[slot] = strength[e];
  }
  return { start, list, kind };
}

export function parseGraph(raw) {
  const count = raw.id.length;
  const edgeCount = raw.edges.length / 3;
  const source = new Uint32Array(edgeCount);
  const target = new Uint32Array(edgeCount);
  const strength = new Uint8Array(edgeCount);
  for (let e = 0; e < edgeCount; e++) {
    source[e] = raw.edges[e * 3];
    target[e] = raw.edges[e * 3 + 1];
    strength[e] = raw.edges[e * 3 + 2];
  }
  const indexOf = new Map();
  for (let i = 0; i < count; i++) { indexOf.set(String(raw.id[i]), i); }
  return {
    count,
    edgeCount,
    ids: raw.id,
    titles: raw.title,
    folded: raw.title.map(fold),
    x: Float32Array.from(raw.x),
    y: Float32Array.from(raw.y),
    z: Float32Array.from(raw.z),
    size: Float32Array.from(raw.s), // cube edge as a share of the largest
    refs: Uint8Array.from(raw.refs),
    source,
    target,
    strength,
    // prerequisites of i: before.list[before.start[i] .. before.start[i + 1]], with before.kind
    before: rows(count, target, source, strength),
    // topics that i leads to
    after: rows(count, source, target, strength),
    indexOf,
  };
}

// Calls fn(other, strength) for each prerequisite and each topic it leads to.
export function eachNeighbour(graph, i, fn) {
  for (const side of [graph.before, graph.after]) {
    for (let k = side.start[i]; k < side.start[i + 1]; k++) { fn(side.list[k], side.kind[k]); }
  }
}

function closure(graph, start, strongOnly) {
  const seen = new Set([start]);
  const stack = [start];
  const rows = graph.before;
  while (stack.length) {
    const i = stack.pop();
    for (let k = rows.start[i]; k < rows.start[i + 1]; k++) {
      if (strongOnly && rows.kind[k] !== STRONG) { continue; }
      const dep = rows.list[k];
      if (!seen.has(dep)) { seen.add(dep); stack.push(dep); }
    }
  }
  return seen;
}

// A small binary min-heap of indices (indices follow the ids).
function heapPush(heap, value) {
  heap.push(value);
  let i = heap.length - 1;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (heap[parent] <= heap[i]) { break; }
    [heap[parent], heap[i]] = [heap[i], heap[parent]];
    i = parent;
  }
}

function heapPop(heap) {
  const top = heap[0];
  const last = heap.pop();
  if (heap.length) {
    heap[0] = last;
    let i = 0;
    for (;;) {
      const left = 2 * i + 1;
      const right = left + 1;
      let small = i;
      if (left < heap.length && heap[left] < heap[small]) { small = left; }
      if (right < heap.length && heap[right] < heap[small]) { small = right; }
      if (small === i) { break; }
      [heap[small], heap[i]] = [heap[i], heap[small]];
      i = small;
    }
  }
  return top;
}

// The study trail of topic i, without i: [{ index, required }] in study order.
export function studyTrail(graph, i) {
  const all = closure(graph, i, false);
  const strong = closure(graph, i, true);
  const remaining = new Map();
  const ready = [];
  for (const node of all) {
    let count = 0;
    for (let k = graph.before.start[node]; k < graph.before.start[node + 1]; k++) {
      if (all.has(graph.before.list[k])) { count++; }
    }
    remaining.set(node, count);
    if (count === 0) { heapPush(ready, node); }
  }
  const order = [];
  while (ready.length) {
    const node = heapPop(ready);
    if (node !== i) { order.push({ index: node, required: strong.has(node) }); }
    for (let k = graph.after.start[node]; k < graph.after.start[node + 1]; k++) {
      const next = graph.after.list[k];
      if (!all.has(next)) { continue; }
      const left = remaining.get(next) - 1;
      remaining.set(next, left);
      if (left === 0) { heapPush(ready, next); }
    }
  }
  return order;
}

// Topics whose title holds the query: the title start first, then a word start, then anywhere.
export function search(graph, query, limit) {
  const needle = fold(query.trim());
  if (!needle) { return []; }
  const found = [];
  for (let i = 0; i < graph.count; i++) {
    const at = graph.folded[i].indexOf(needle);
    if (at < 0) { continue; }
    const rank = at === 0 ? 0 : /[\s(-]/.test(graph.folded[i][at - 1]) ? 1 : 2;
    found.push([rank, graph.titles[i].length, i]);
  }
  found.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  return { total: found.length, items: found.slice(0, limit).map((item) => item[2]) };
}
