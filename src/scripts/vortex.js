/* Vortex: a light 2D canvas behind the cover pages (Home and About) and the hidden screensaver.
   It draws a few thin Archimedean spirals in the accent color, with low alpha, rotating slowly.
   The center follows the pointer with damping; a click or tap sends a short pulse.
   It is deliberately cheap: DPR capped at 1.5, requestAnimationFrame, pauses while the tab is
   hidden, and draws one still frame under prefers-reduced-motion or below 780 px. A canvas with
   data-vortex-static always gets the still frame. No libraries and no textures. */
(function () {
  "use strict";
  var root = document.documentElement;
  var SAVER = root.hasAttribute("data-screensaver");
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  var narrow = window.matchMedia("(max-width: 780px)");
  var canvas = document.querySelector("canvas[data-vortex]");
  var ctx = null;
  var cssWidth = 0;
  var cssHeight = 0;
  var dpr = 1;
  var color = [124, 58, 237];
  var centerX = 0;
  var centerY = 0;
  var targetX = 0;
  var targetY = 0;
  var pointerSeen = false;
  var phase = 0;
  var pulse = 0;
  var active = false;
  var still = false;
  var running = false;
  var raf = 0;
  var last = 0;

  function accent() {
    var value = getComputedStyle(root).getPropertyValue("--color-accent").trim();
    var match = /^#([0-9a-f]{6})$/i.exec(value);
    if (match) {
      var n = parseInt(match[1], 16);
      return [n >> 16 & 255, n >> 8 & 255, n & 255];
    }
    match = /^#([0-9a-f]{3})$/i.exec(value);
    if (match) {
      var h = match[1];
      return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
    }
    match = /^rgba?\(([^)]+)\)$/i.exec(value);
    if (match) {
      var parts = match[1].split(",");
      return [parseInt(parts[0], 10), parseInt(parts[1], 10), parseInt(parts[2], 10)];
    }
    return [124, 58, 237];
  }

  function paint(alpha) {
    return "rgba(" + color[0] + ", " + color[1] + ", " + color[2] + ", " + alpha + ")";
  }

  function ensureCanvas() {
    if (canvas) { return; }
    canvas = document.createElement("canvas");
    canvas.setAttribute("data-vortex", "");
    canvas.setAttribute("aria-hidden", "true");
    document.body.insertBefore(canvas, document.body.firstChild);
  }

  function resize() {
    if (!canvas) { return; }
    var w = Math.max(1, canvas.clientWidth || window.innerWidth);
    var h = Math.max(1, canvas.clientHeight || window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var pixelWidth = Math.max(1, Math.round(w * dpr));
    var pixelHeight = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    cssWidth = w;
    cssHeight = h;
    ctx = canvas.getContext("2d");
    if (ctx) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    if (!pointerSeen) {
      targetX = w * 0.72;
      targetY = h * 0.42;
    }
  }

  function draw() {
    if (!ctx) { return; }
    ctx.clearRect(0, 0, cssWidth, cssHeight);
    var maxR = Math.hypot(cssWidth, cssHeight) * 0.52;
    var arms = 5;
    var layers = 3;
    var steps = 150;
    var turns = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (var a = 0; a < arms; a += 1) {
      for (var l = 0; l < layers; l += 1) {
        ctx.beginPath();
        var start = a * (Math.PI * 2 / arms) + phase + l * 0.08;
        for (var i = 0; i <= steps; i += 1) {
          var f = i / steps;
          var r = maxR * Math.pow(f, 0.94);
          var angle = start + f * turns * Math.PI * 2;
          var x = centerX + Math.cos(angle) * r;
          var y = centerY + Math.sin(angle) * r * 0.94;
          if (i === 0) { ctx.moveTo(x, y); } else { ctx.lineTo(x, y); }
        }
        var alpha = (0.24 - l * 0.03) * (1 + pulse * 1.4);
        ctx.strokeStyle = paint(Math.max(0.06, Math.min(0.35, alpha)));
        ctx.lineWidth = 1 + pulse * 1.4;
        ctx.stroke();
      }
    }
    if (pulse > 0.01) {
      var progress = 1 - pulse;
      var ring = maxR * (0.06 + 0.8 * progress);
      ctx.beginPath();
      ctx.arc(centerX, centerY, ring, 0, Math.PI * 2);
      ctx.strokeStyle = paint(0.32 * pulse);
      ctx.lineWidth = 1 + 2 * pulse;
      ctx.stroke();
    }
  }

  function loop(now) {
    if (!running) { return; }
    raf = requestAnimationFrame(loop);
    var dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    phase += dt * 0.16;
    centerX += (targetX - centerX) * 0.055;
    centerY += (targetY - centerY) * 0.055;
    if (pulse > 0) { pulse = Math.max(0, pulse - dt / 0.65); }
    draw();
  }

  function play() {
    if (running || still || !active || document.hidden) { return; }
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(loop);
  }

  function stopLoop() {
    running = false;
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  function drawStill() {
    phase = 0.6;
    centerX = targetX;
    centerY = targetY;
    draw();
  }

  function refreshMode() {
    var forcedStill = canvas.hasAttribute("data-vortex-static");
    still = !SAVER && (reduced.matches || narrow.matches || forcedStill);
    if (still) {
      stopLoop();
      drawStill();
    } else if (active && !document.hidden) {
      play();
    }
  }

  function show() {
    ensureCanvas();
    if (!canvas) { return; }
    active = true;
    canvas.hidden = false;
    resize();
    color = accent();
    refreshMode();
    canvas.setAttribute("data-ready", "");
  }

  function hide() {
    active = false;
    stopLoop();
    if (canvas) {
      canvas.removeAttribute("data-ready");
      canvas.hidden = true;
    }
  }

  function onPointerMove(event) {
    if (!active || still || SAVER) { return; }
    targetX = event.clientX;
    targetY = event.clientY;
    pointerSeen = true;
  }

  function onPointerDown(event) {
    if (!active || still || SAVER) { return; }
    targetX = event.clientX;
    targetY = event.clientY;
    pointerSeen = true;
    pulse = 1;
  }

  function onResize() {
    if (!active) { return; }
    resize();
    refreshMode();
  }

  function boot() {
    if (SAVER || document.body.hasAttribute("data-cover")) { show(); }
  }

  document.addEventListener("vortex:toggle", function (event) {
    if (event.detail && event.detail.on) { show(); } else { hide(); }
  });
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerdown", onPointerDown, { passive: true });
  document.addEventListener("pointerleave", function () { pointerSeen = false; });
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) { stopLoop(); } else if (active && !still) { play(); }
  });
  if (reduced.addEventListener) {
    reduced.addEventListener("change", function () { if (active) { refreshMode(); } });
  }
  if (narrow.addEventListener) {
    narrow.addEventListener("change", function () { if (active) { refreshMode(); } });
  }
  new MutationObserver(function () {
    color = accent();
    if (active && still) { drawStill(); }
  }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  var scheme = window.matchMedia("(prefers-color-scheme: dark)");
  if (scheme.addEventListener) {
    scheme.addEventListener("change", function () {
      color = accent();
      if (active && still) { drawStill(); }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { requestAnimationFrame(boot); });
  } else {
    requestAnimationFrame(boot);
  }
})();
