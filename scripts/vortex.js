/* Vortex: a calm 2D canvas behind the cover pages (Home and About) and the hidden screensaver.
   Three broad, soft spiral arms rotate very slowly, with a low alpha that fades at the center and
   the edges. The center drifts a little with the pointer, and a click sends one slow, faint ring;
   neither flashes nor snaps. It is deliberately cheap: DPR capped at 1.5, requestAnimationFrame,
   pauses while the tab is hidden, and draws one still frame under prefers-reduced-motion or below
   780 px. A canvas with data-vortex-static always gets the still frame. No libraries, no textures. */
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
  var baseX = 0;
  var baseY = 0;
  var centerX = 0;
  var centerY = 0;
  var targetX = 0;
  var targetY = 0;
  var phase = 0;
  var ripple = 0;
  var rippleX = 0;
  var rippleY = 0;
  var active = false;
  var still = false;
  var running = false;
  var raf = 0;
  var last = 0;

  var ARMS = 3;
  var LAYERS = 2;
  var STEPS = 180;
  var TURNS = 2.3;
  var SPIN = 0.03;          /* radians per second: one turn in about 3.5 minutes */
  var FOLLOW = 0.55;        /* 1/s: the center reaches the pointer drift in about two seconds */
  var DRIFT = 0.045;        /* pointer drift as a fraction of the short side */
  var RIPPLE_SECONDS = 4;
  var LAYER_ALPHA = [0.13, 0.06];
  var LAYER_WIDTH = [1.4, 2.2];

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

  function basePoint() {
    if (SAVER) { return [cssWidth / 2, cssHeight / 2]; }
    return [cssWidth * 0.68, cssHeight * 0.42];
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
    var point = basePoint();
    baseX = point[0];
    baseY = point[1];
    targetX = baseX;
    targetY = baseY;
    if (ripple === 0) {
      rippleX = baseX;
      rippleY = baseY;
    }
  }

  /* The stroke fades at the center and at the outer edge, so the arms read as a soft current
     instead of hard lines crossing the whole viewport. */
  function spiralStyle(alpha, maxR) {
    var gradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, maxR);
    gradient.addColorStop(0, paint(0));
    gradient.addColorStop(0.12, paint(alpha * 0.35));
    gradient.addColorStop(0.55, paint(alpha));
    gradient.addColorStop(0.92, paint(alpha * 0.5));
    gradient.addColorStop(1, paint(0));
    return gradient;
  }

  function draw() {
    if (!ctx) { return; }
    ctx.clearRect(0, 0, cssWidth, cssHeight);
    var maxR = Math.hypot(cssWidth, cssHeight) * 0.52;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (var l = 0; l < LAYERS; l += 1) {
      ctx.strokeStyle = spiralStyle(LAYER_ALPHA[l], maxR);
      ctx.lineWidth = LAYER_WIDTH[l];
      for (var a = 0; a < ARMS; a += 1) {
        ctx.beginPath();
        var start = a * (Math.PI * 2 / ARMS) + phase + l * 0.18;
        for (var i = 0; i <= STEPS; i += 1) {
          var f = i / STEPS;
          var r = maxR * Math.pow(f, 0.95);
          var angle = start + f * TURNS * Math.PI * 2;
          var x = centerX + Math.cos(angle) * r;
          var y = centerY + Math.sin(angle) * r * 0.94;
          if (i === 0) { ctx.moveTo(x, y); } else { ctx.lineTo(x, y); }
        }
        ctx.stroke();
      }
    }
    if (ripple > 0.01) {
      var progress = 1 - ripple;
      var ring = Math.min(cssWidth, cssHeight) * 0.5 * progress;
      ctx.beginPath();
      ctx.arc(rippleX, rippleY, ring, 0, Math.PI * 2);
      ctx.strokeStyle = paint(0.12 * ripple);
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  function loop(now) {
    if (!running) { return; }
    raf = requestAnimationFrame(loop);
    var dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    phase += dt * SPIN;
    var follow = 1 - Math.exp(-dt * FOLLOW);
    centerX += (targetX - centerX) * follow;
    centerY += (targetY - centerY) * follow;
    if (ripple > 0) { ripple = Math.max(0, ripple - dt / RIPPLE_SECONDS); }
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
    centerX = baseX;
    centerY = baseY;
    targetX = baseX;
    targetY = baseY;
    ripple = 0;
    rippleX = baseX;
    rippleY = baseY;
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
    centerX = baseX;
    centerY = baseY;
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
    var limit = Math.min(cssWidth, cssHeight) * DRIFT;
    targetX = baseX + (event.clientX / cssWidth - 0.5) * 2 * limit;
    targetY = baseY + (event.clientY / cssHeight - 0.5) * 2 * limit;
  }

  function onPointerDown(event) {
    if (!active || still || SAVER) { return; }
    onPointerMove(event);
    rippleX = event.clientX;
    rippleY = event.clientY;
    ripple = 1;
  }

  function onPointerLeave() {
    targetX = baseX;
    targetY = baseY;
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
  document.addEventListener("pointerleave", onPointerLeave);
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
