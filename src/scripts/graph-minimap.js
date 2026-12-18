/*
 * Mini-map of the knowledge graph: every topic as a dot and the part of the map on screen as a
 * frame, so the reader always knows where the view is in the whole map. No floor, as on the map.
 * It is hidden while every topic is on screen: then it has nothing to add and only covers a corner.
 * The dots are drawn once per rotation, scheme and size into a cached
 * bitmap; each frame only copies it and draws the frame. A click or a drag moves the camera there.
 */

const PAD = 6;

export class MiniMap {
  constructor(canvas, view) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.view = view;
    this.cache = null;
    this.key = "";
    this.dragging = false;
    canvas.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.dragging = true;
      canvas.setPointerCapture(event.pointerId);
      this.jump(event);
    });
    canvas.addEventListener("pointermove", (event) => { if (this.dragging) { this.jump(event); } });
    const stop = () => { this.dragging = false; };
    canvas.addEventListener("pointerup", stop);
    canvas.addEventListener("pointercancel", stop);
  }

  // Bounds of the projected points and the scale that fits them into the mini-map.
  fit() {
    const view = this.view;
    const rect = this.canvas.getBoundingClientRect();
    let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
    for (let i = 0; i < view.graph.count; i++) {
      minX = Math.min(minX, view.px[i]); maxX = Math.max(maxX, view.px[i]);
      minY = Math.min(minY, view.py[i]); maxY = Math.max(maxY, view.py[i]);
    }
    const w = Math.max(1e-3, maxX - minX); const h = Math.max(1e-3, maxY - minY);
    const scale = Math.min((rect.width - 2 * PAD) / w, (rect.height - 2 * PAD) / h);
    return {
      width: rect.width,
      height: rect.height,
      scale,
      ox: (rect.width - w * scale) / 2 - minX * scale,
      oy: (rect.height - h * scale) / 2 - minY * scale,
    };
  }

  jump(event) {
    if (!this.layout) { return; }
    const rect = this.canvas.getBoundingClientRect();
    const m = this.layout;
    this.view.centerOn((event.clientX - rect.left - m.ox) / m.scale, (event.clientY - rect.top - m.oy) / m.scale);
  }

  invalidate() { this.key = ""; }

  draw() {
    const view = this.view;
    this.canvas.hidden = view.allOnScreen && !this.dragging;
    if (this.canvas.hidden) { return; }
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !view.graph.count) { return; }
    const dpr = view.dpr;
    const key = [view.angle.toFixed(3), rect.width, rect.height, dpr, view.color.text].join();
    if (key !== this.key) {
      this.key = key;
      this.layout = this.fit();
      this.canvas.width = Math.round(rect.width * dpr);
      this.canvas.height = Math.round(rect.height * dpr);
      this.cache = this.render(this.layout, dpr);
    }
    const ctx = this.ctx;
    const m = this.layout;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.cache, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // The part of the map on screen.
    const left = (view.cx - view.width / 2 / view.scale) * m.scale + m.ox;
    const top = (view.cy - view.viewHeight() / 2 / view.scale) * m.scale + m.oy;
    const width = view.width / view.scale * m.scale;
    const height = view.viewHeight() / view.scale * m.scale;
    ctx.strokeStyle = view.color.accent;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(Math.max(1, left), Math.max(1, top), Math.min(m.width - 2, width), Math.min(m.height - 2, height));
    if (view.focus >= 0) {
      ctx.fillStyle = view.color.accent;
      ctx.beginPath();
      ctx.arc(view.px[view.focus] * m.scale + m.ox, view.py[view.focus] * m.scale + m.oy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  render(m, dpr) {
    const view = this.view;
    const g = view.graph;
    const bitmap = document.createElement("canvas");
    bitmap.width = this.canvas.width;
    bitmap.height = this.canvas.height;
    const ctx = bitmap.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = view.color.bg;
    ctx.fillRect(0, 0, m.width, m.height);
    ctx.fillStyle = view.color["text-muted"];
    const dot = g.count > 2000 ? 1 : 2;
    for (let i = 0; i < g.count; i++) {
      ctx.fillRect(view.px[i] * m.scale + m.ox - dot / 2, view.py[i] * m.scale + m.oy - dot / 2, dot, dot);
    }
    return bitmap;
  }
}
