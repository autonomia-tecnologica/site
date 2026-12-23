/*
 * Pointer input of the map: drag pans (mouse, pen or one finger), the wheel and two fingers zoom
 * around the point under them, a double click zooms in, and a press that does not move is a tap
 * on the topic under it. Shift and drag turns the picture freely about the vertical axis (a turning
 * picture is the strongest depth cue a flat screen has). A mouse that only moves marks the topic
 * under it.
 */

const TAP_SLOP = 5; // px a press may move and still count as a tap

export function attachPointer(canvas, view, handlers) {
  const pointers = new Map();
  let moved = 0;
  let pinch = 0;
  let orbit = false;

  function local(event) {
    const rect = canvas.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 && event.pointerType === "mouse") { return; }
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, local(event));
    if (pointers.size === 1) { moved = 0; orbit = event.shiftKey; }
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = Math.hypot(a[0] - b[0], a[1] - b[1]);
      moved = TAP_SLOP + 1;
    }
  });

  canvas.addEventListener("pointermove", (event) => {
    const point = local(event);
    const previous = pointers.get(event.pointerId);
    if (!previous) {
      if (event.pointerType === "mouse") {
        const hit = view.pick(point[0], point[1]);
        view.setHover(hit);
        canvas.style.cursor = hit >= 0 ? "pointer" : "grab";
      }
      return;
    }
    if (pointers.size === 1) {
      const dx = point[0] - previous[0]; const dy = point[1] - previous[1];
      moved += Math.abs(dx) + Math.abs(dy);
      pointers.set(event.pointerId, point);
      if (moved > TAP_SLOP) {
        canvas.style.cursor = "grabbing";
        view.setHover(-1);
        if (orbit) { view.orbitByPixels(dx); } else { view.panBy(dx, dy); }
      }
      return;
    }
    orbit = false;
    const before = [...pointers.values()];
    const midBefore = [(before[0][0] + before[1][0]) / 2, (before[0][1] + before[1][1]) / 2];
    pointers.set(event.pointerId, point);
    const after = [...pointers.values()];
    const midAfter = [(after[0][0] + after[1][0]) / 2, (after[0][1] + after[1][1]) / 2];
    const distance = Math.hypot(after[0][0] - after[1][0], after[0][1] - after[1][1]);
    view.panBy(midAfter[0] - midBefore[0], midAfter[1] - midBefore[1]);
    if (pinch > 0 && distance > 0) { view.zoomAt(distance / pinch, midAfter[0], midAfter[1]); }
    pinch = distance;
  });

  function release(event) {
    if (!pointers.has(event.pointerId)) { return; }
    const single = pointers.size === 1;
    pointers.delete(event.pointerId);
    pinch = 0;
    if (event.type === "pointerup" && single && moved <= TAP_SLOP) {
      const point = local(event);
      handlers.tap(view.pick(point[0], point[1]));
    }
    if (!pointers.size) { canvas.style.cursor = "grab"; }
  }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("pointerleave", (event) => { if (event.pointerType === "mouse") { view.setHover(-1); } });

  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
    const delta = Math.max(-200, Math.min(200, event.deltaY * unit));
    const [x, y] = local(event);
    view.zoomAt(Math.exp(-delta * 0.0022), x, y);
  }, { passive: false });

  canvas.addEventListener("dblclick", (event) => {
    const [x, y] = local(event);
    view.zoomAt(2, x, y);
  });
}
