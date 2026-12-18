/*
 * Knowledge graph page: wires the isometric map (graph-view.js) to the topic panel, the URL, the
 * keyboard, the search and the tool buttons.
 *
 * A topic is focused (highlighted on the map with its prerequisites and the topics it leads to)
 * or open (focused, with its text in the panel and its study trail numbered on the map). A tap,
 * Enter, a search result or a link opens it, with pushState, so the URL can be shared. Without this
 * script the page works by the fragment alone (see graph.css), and the list of topics is the index.
 * Nothing is stored in the browser.
 */

import { eachNeighbour, parseGraph, search, studyTrail } from "./graph-data.js";
import { attachPointer } from "./graph-input.js";
import { MiniMap } from "./graph-minimap.js";
import { MapView } from "./graph-view.js";

const SEARCH_LIMIT = 8;
const ZOOM_STEP = 1.4;
const ARROWS = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const root = document.querySelector("[data-graph]");
const source = root && root.querySelector("[data-graph-map]");
if (root && source) { start(root, parseGraph(JSON.parse(source.textContent))); }

function start(root, graph) {
  const canvas = root.querySelector("[data-canvas]");
  const wrap = root.querySelector("[data-canvas-wrap]");
  const panel = root.querySelector("[data-panel]");
  const status = root.querySelector("[data-graph-status]");
  const trailFilter = root.querySelector("[data-trail-filter]");
  const fitFocus = root.querySelector("[data-action='fit-focus']");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const minimapCanvas = root.querySelector("[data-minimap]");
  let minimap = null;
  const view = new MapView(canvas, graph, { reduced, onFrame: () => { if (minimap) { minimap.draw(); } } });
  minimap = new MiniMap(minimapCanvas, view);
  canvas.mapView = view; // read by the browser tests
  let opener = null; // what opened the open topic: Esc gives the focus back to it
  let trailMode = checkedTrailMode();
  let sized = false;

  // --- topics and the panel ---------------------------------------------------------------

  function articleOf(index) { return document.getElementById(String(graph.ids[index])); }

  function openArticle() { return panel.querySelector("article[data-node][data-current]"); }

  function indexFromHash(hash) {
    let id;
    try { id = decodeURIComponent(hash.slice(1)); } catch (error) { return -1; }
    const index = graph.indexOf.get(id);
    return index === undefined ? -1 : index;
  }

  // The study trail is computed here, from the map data, and written into the topic once.
  function ensureTrail(article, index) {
    if (article.hasAttribute("data-trail-ready")) { return; }
    article.setAttribute("data-trail-ready", "");
    const steps = studyTrail(graph, index);
    if (!steps.length) { return; }
    const block = panel.querySelector("[data-trail-template]").content.firstElementChild.cloneNode(true);
    const list = block.querySelector("ol");
    const stepTemplate = panel.querySelector("[data-trail-step]").content.firstElementChild;
    for (const step of steps) {
      const item = stepTemplate.cloneNode(true);
      item.setAttribute("data-strength", step.required ? "strong" : "weak");
      item.querySelector(step.required ? "[data-recommended]" : "[data-required]").remove();
      const link = item.querySelector("a");
      link.href = "#" + graph.ids[step.index];
      link.textContent = graph.titles[step.index];
      list.appendChild(item);
    }
    const leadsTo = article.querySelector("[data-leads-to]");
    article.insertBefore(block, leadsTo);
  }

  // The filter hides the recommended steps (and the whole trail when none is required);
  // the map numbers the steps that are shown, in the same order.
  function applyTrail(article) {
    const block = article.querySelector("[data-trail-block]");
    if (trailFilter) { trailFilter.hidden = !block; }
    if (!block) { view.setTrail([]); return; }
    const marks = [];
    let number = 0;
    for (const item of block.querySelectorAll("ol[data-trail] > li")) {
      const hide = trailMode === "strong" && item.getAttribute("data-strength") !== "strong";
      item.hidden = hide;
      if (hide) { continue; }
      number++;
      marks.push({ index: indexFromHash(item.querySelector("a").getAttribute("href")), number });
    }
    block.hidden = number === 0;
    view.setTrail(marks);
  }

  // Below 780 px the panel is a bottom sheet over the map: the map keeps its centre above it.
  function sheetOverlap() {
    if (getComputedStyle(panel).position !== "fixed") { return 0; }
    const map = canvas.getBoundingClientRect();
    return Math.max(0, map.bottom - panel.getBoundingClientRect().top);
  }

  function nodeVisible(index) {
    const point = view.screenOf(index);
    return point.x > 24 && point.x < view.width - 24 && point.y > 24 && point.y < view.viewHeight() - 24;
  }

  function focusTopic(index, options) {
    view.setFocus(index);
    fitFocus.disabled = index < 0;
    if (index < 0) { status.textContent = ""; return; }
    const before = graph.before.start[index + 1] - graph.before.start[index];
    const after = graph.after.start[index + 1] - graph.after.start[index];
    status.textContent = status.getAttribute("data-template-focus")
      .replace("{title}", graph.titles[index]).replace("{before}", before).replace("{after}", after);
    if (options.fly || !nodeVisible(index)) { view.showNode(index, options.animate !== false, neighbourhood(index)); }
  }

  function open(index, options) {
    const article = articleOf(index);
    if (!article) { return; }
    const current = openArticle();
    if (current && current !== article) { current.removeAttribute("data-current"); }
    ensureTrail(article, index);
    article.setAttribute("data-current", "");
    applyTrail(article);
    if (options.opener) { opener = options.opener; }
    if (options.push && window.location.hash !== "#" + graph.ids[index]) {
      window.history.pushState(null, "", "#" + graph.ids[index]);
    }
    // On a phone the sheet covers the lower half: the map moves to the top of the screen first.
    if (getComputedStyle(panel).position === "fixed" && wrap.getBoundingClientRect().top > 8) {
      wrap.scrollIntoView({ block: "start" });
    }
    view.setInsetBottom(sheetOverlap());
    focusTopic(index, { fly: options.fly, animate: options.animate });
    if (options.focus) {
      const title = article.querySelector("h2");
      title.setAttribute("tabindex", "-1");
      title.focus({ preventScroll: true });
    }
  }

  function close(options) {
    const current = openArticle();
    if (!current) { return; }
    current.removeAttribute("data-current");
    if (trailFilter) { trailFilter.hidden = true; }
    view.setTrail([]);
    view.setInsetBottom(0);
    if (options.push && window.location.hash) {
      window.history.pushState(null, "", window.location.pathname + window.location.search);
    }
  }

  function closeAndReturn() {
    const current = openArticle();
    if (!current) { return false; }
    close({ push: true });
    const back = opener && opener.isConnected && opener.getClientRects().length ? opener : canvas;
    back.focus({ preventScroll: true });
    return true;
  }

  // --- links, history and keys ------------------------------------------------------------

  root.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) { return; }
    const link = event.target.closest ? event.target.closest("a[href^='#']") : null;
    if (!link || !root.contains(link)) { return; }
    event.preventDefault();
    if (link.hasAttribute("data-close")) { closeAndReturn(); return; }
    const index = indexFromHash(link.getAttribute("href"));
    if (index >= 0) { open(index, { push: true, focus: true, opener: link, fly: true }); }
  });

  window.addEventListener("popstate", () => {
    const current = openArticle();
    const inside = current !== null && current.contains(document.activeElement);
    const index = indexFromHash(window.location.hash);
    if (index >= 0) {
      open(index, { push: false, focus: inside, fly: true });
    } else {
      close({ push: false });
      if (inside) { canvas.focus({ preventScroll: true }); }
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") { return; }
    if (closeAndReturn()) { return; }
    if (view.focus >= 0 && (document.activeElement === canvas || !document.activeElement || document.activeElement === document.body)) {
      focusTopic(-1, {});
    }
  });

  // The neighbour whose block lies closest to the direction of the arrow; with no neighbour that
  // way, the closest topic on screen that way. With nothing focused, the topic nearest the centre.
  function step(direction) {
    const from = view.focus;
    if (from < 0) {
      let best = -1; let bestDistance = Infinity;
      for (let i = 0; i < graph.count; i++) {
        const point = view.screenOf(i);
        const distance = Math.hypot(point.x - view.width / 2, point.y - view.viewHeight() / 2);
        if (distance < bestDistance) { bestDistance = distance; best = i; }
      }
      return best;
    }
    const origin = view.screenOf(from);
    const score = (i) => {
      const point = view.screenOf(i);
      const dx = point.x - origin.x; const dy = point.y - origin.y;
      const distance = Math.hypot(dx, dy) || 1;
      const cos = (dx * direction[0] + dy * direction[1]) / distance;
      return cos < 0.35 ? Infinity : distance * (2 - cos);
    };
    let best = -1; let bestScore = Infinity;
    eachNeighbour(graph, from, (other) => {
      const value = score(other);
      if (value < bestScore) { bestScore = value; best = other; }
    });
    if (best >= 0) { return best; }
    for (let i = 0; i < graph.count; i++) {
      if (i === from || !view.onScreen(i)) { continue; }
      const value = score(i);
      if (value < bestScore) { bestScore = value; best = i; }
    }
    return best;
  }

  canvas.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) { return; }
    const direction = ARROWS[event.key];
    if (direction) {
      event.preventDefault();
      const next = step(direction);
      if (next < 0) { return; }
      if (openArticle()) { open(next, { push: true, focus: false, opener: canvas }); } else { focusTopic(next, {}); }
      return;
    }
    if (event.key === "Enter" && view.focus >= 0) {
      event.preventDefault();
      open(view.focus, { push: true, focus: true, opener: canvas });
    } else if (event.key === "+" || event.key === "=") {
      event.preventDefault(); view.zoomBy(ZOOM_STEP);
    } else if (event.key === "-" || event.key === "_") {
      event.preventDefault(); view.zoomBy(1 / ZOOM_STEP);
    } else if (event.key === "r" || event.key === "R") {
      event.preventDefault(); view.rotate(event.shiftKey ? -1 : 1);
    }
  });

  attachPointer(canvas, view, {
    tap(index) {
      if (index >= 0) { open(index, { push: true, focus: false, opener: canvas }); }
    },
  });

  // --- tools ------------------------------------------------------------------------------

  function neighbourhood(index) {
    const set = [index];
    eachNeighbour(graph, index, (other) => set.push(other));
    return set;
  }

  root.querySelector("[data-graph-tools]").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) { return; }
    const action = button.getAttribute("data-action");
    if (action === "zoom-in") { view.zoomBy(ZOOM_STEP); }
    if (action === "zoom-out") { view.zoomBy(1 / ZOOM_STEP); }
    if (action === "rotate") { view.rotate(1); }
    if (action === "fit") { view.fitAll(true); }
    if (action === "fit-focus" && view.focus >= 0) { view.fitIndices(neighbourhood(view.focus), true); }
  });

  // Search by title: up to SEARCH_LIMIT results as buttons; Enter takes the first.
  const input = root.querySelector("#graph-search");
  const results = root.querySelector("[data-search-results]");
  const searchStatus = root.querySelector("#graph-search-status");
  const messages = { count: results.getAttribute("data-count"), none: results.getAttribute("data-none") };

  function showResults() {
    const found = search(graph, input.value, SEARCH_LIMIT);
    results.replaceChildren();
    for (const index of found.items) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("data-index", String(index));
      button.textContent = graph.titles[index];
      item.appendChild(button);
      results.appendChild(item);
    }
    results.hidden = found.items.length === 0;
    const query = input.value.trim();
    searchStatus.textContent = !query ? "" : found.total ? messages.count.replace("{count}", found.total) : messages.none;
    return found.items;
  }

  function choose(index) {
    results.hidden = true;
    open(index, { push: true, focus: true, opener: input, fly: true });
  }

  input.addEventListener("input", showResults);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      const items = showResults();
      if (items.length) { choose(items[0]); }
    } else if (event.key === "ArrowDown" && !results.hidden) {
      event.preventDefault();
      results.querySelector("button").focus();
    } else if (event.key === "Escape" && !results.hidden) {
      event.stopPropagation();
      results.hidden = true;
    }
  });
  results.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-index]");
    if (button) { choose(Number(button.getAttribute("data-index"))); }
  });
  results.addEventListener("keydown", (event) => {
    const buttons = [...results.querySelectorAll("button")];
    const at = buttons.indexOf(document.activeElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = at + (event.key === "ArrowDown" ? 1 : -1);
      if (next < 0) { input.focus(); } else if (next < buttons.length) { buttons[next].focus(); }
    } else if (event.key === "Escape") {
      event.stopPropagation();
      results.hidden = true;
      input.focus();
    }
  });

  // --- trail filter, scheme, size ---------------------------------------------------------

  function checkedTrailMode() {
    const checked = trailFilter ? trailFilter.querySelector("input:checked") : null;
    return checked ? checked.value : "all";
  }

  if (trailFilter) {
    trailFilter.addEventListener("change", () => {
      trailMode = checkedTrailMode();
      const current = openArticle();
      if (current) { applyTrail(current); }
    });
  }

  const refreshColors = () => { view.readColors(); minimap.invalidate(); };
  new MutationObserver(refreshColors).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", refreshColors);

  // Labels keep clear of the mini-map, which sits over the corner of the map.
  function placeObstacles() {
    const map = canvas.getBoundingClientRect();
    const hidden = minimapCanvas.hidden;
    minimapCanvas.hidden = false;
    const mini = minimapCanvas.getBoundingClientRect();
    minimapCanvas.hidden = hidden;
    view.obstacles = mini.width ? [{ x: mini.left - map.left - 4, y: mini.top - map.top - 4, w: mini.width + 8, h: mini.height + 8 }] : [];
  }

  new ResizeObserver(() => {
    const rect = wrap.getBoundingClientRect();
    view.resize(rect.width, rect.height);
    placeObstacles();
    if (sized) { view.setInsetBottom(openArticle() ? sheetOverlap() : 0); return; }
    sized = true;
    view.chooseView();
    view.fitAll(false);
    const initial = indexFromHash(window.location.hash);
    if (initial >= 0) {
      open(initial, { push: false, focus: false });
      view.fitIndices(neighbourhood(initial), false);
    }
  }).observe(wrap);

  root.setAttribute("data-js", "");
}
