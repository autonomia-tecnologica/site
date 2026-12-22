// Items of the current lesson: picking, dragging, name tags, ghosts, animations.
import * as THREE from 'three';
import { canvas, scene, camera, controls, toScreen } from './stage.js';
import { aura, pulse } from './aura.js';

let root = new THREE.Group();
scene.add(root);
const items = new Map();
let handlers = {};
let tweens = [];
let drag = null;
let hovered = null;
export let showNames = true;
export const setNames = (value) => { showNames = value; };

const tags = document.getElementById('tags');
/** Makes the one thing the person has to touch now glow. */
export const point = (id) => { aura(items.get(id)?.object); };

export function reset(next = {}) {
  scene.remove(root);
  root = new THREE.Group();
  scene.add(root);
  for (const item of items.values()) item.tag?.remove();
  items.clear();
  tweens = [];
  drag = null;
  hovered = null;
  aura(null);
  controls.enabled = true;
  handlers = next;
}

const shade = (object) => object.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

export function add(...objects) {
  objects.forEach(shade);
  root.add(...objects);
}

/**
 * Registers an interactive object. name shows in a tag; drag lets it be moved;
 * rotate adds a button on the tag; quiet shows the tag only under the pointer.
 */
export function item(id, object, { name = '', drag: draggable = false, rotate = null, quiet = false } = {}) {
  object.userData.item = id;
  shade(object);
  root.add(object);
  const entry = { id, object, name, draggable, rotate, quiet };
  if (name) {
    entry.tag = document.createElement('div');
    entry.tag.className = 'tag';
    entry.tag.textContent = name;
    if (rotate) {
      const button = document.createElement('button');
      button.textContent = '⟳';
      button.title = button.ariaLabel = handlers.rotateLabel;
      button.onclick = () => entry.rotate();
      entry.tag.append(button);
    }
    tags.append(entry.tag);
  }
  items.set(id, entry);
  return entry;
}

export const get = (id) => items.get(id);

/** Translucent copy showing where something goes. */
export function ghost(object) {
  object.traverse((o) => {
    if (o.isMesh) {
      o.material = new THREE.MeshBasicMaterial({ color: 0xc4b5fd, transparent: true, opacity: 0.4, depthWrite: false });
    }
  });
  object.userData.ghost = true;
  root.add(object);
  return object;
}

export function animate(seconds, step, done) {
  tweens.push({ seconds, step, done, age: 0 });
}

export function moveTo(object, position, seconds = 0.45) {
  const from = object.position.clone();
  const to = new THREE.Vector3(...position);
  animate(seconds, (k) => object.position.lerpVectors(from, to, k));
}

const visible = (object) => !object || (object.visible && visible(object.parent));

export function update(time, delta) {
  for (const tween of [...tweens]) {
    tween.age += delta;
    const k = Math.min(1, tween.age / tween.seconds);
    tween.step(k * k * (3 - 2 * k));
    if (k === 1) {
      tweens.splice(tweens.indexOf(tween), 1);
      tween.done?.();
    }
  }
  root.traverse((o) => {
    if (o.userData.ghost && o.visible) {
      const opacity = 0.25 + 0.3 * (0.5 + 0.5 * Math.sin(time * 4));
      o.traverse((m) => { if (m.isMesh) m.material.opacity = opacity; });
    }
  });
  pulse(time);
  const box = new THREE.Box3();
  for (const { object, tag, quiet, id } of items.values()) {
    if (!tag) continue;
    const shown = showNames && visible(object) && (!quiet || hovered === id);
    tag.hidden = !shown;
    if (!shown) continue;
    box.setFromObject(object);
    const top = box.getCenter(new THREE.Vector3()).setY(box.max.y);
    const at = toScreen(top);
    tag.style.left = `${at.x}px`;
    tag.style.top = `${at.y}px`;
  }
}

// ---------- pointer ----------
const raycaster = new THREE.Raycaster();
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.4);

function aim(event) {
  raycaster.setFromCamera(new THREE.Vector2((event.clientX / innerWidth) * 2 - 1, -(event.clientY / innerHeight) * 2 + 1), camera);
}

function under(event) {
  aim(event);
  for (const hit of raycaster.intersectObjects(root.children, true)) {
    if (!visible(hit.object)) continue;
    let object = hit.object;
    while (object && !object.userData.item && !object.userData.ghost) object = object.parent;
    if (object?.userData.item) return object.userData.item;
  }
  return near(event);
}

// Small things are hard to hit with a finger: take the closest one within reach.
function near(event) {
  let best = null;
  for (const { id, object } of items.values()) {
    if (!visible(object)) continue;
    const at = screenOf(id);
    const distance = Math.hypot(at.x - event.clientX, at.y - event.clientY);
    if (distance < 28 && (!best || distance < best.distance)) best = { id, distance };
  }
  return best?.id ?? null;
}

canvas.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  const id = under(event);
  drag = { id, x: event.clientX, y: event.clientY, moved: false };
  if (items.get(id)?.draggable) {
    controls.enabled = false;
    canvas.setPointerCapture(event.pointerId);
    handlers.grab?.(id);
  }
}, { capture: true });

canvas.addEventListener('pointermove', (event) => {
  if (!drag) {
    hovered = under(event);
    canvas.style.cursor = hovered ? 'pointer' : 'grab';
    return;
  }
  if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 8) drag.moved = true;
  const entry = items.get(drag.id);
  if (!entry?.draggable || !drag.moved) return;
  aim(event);
  const point = raycaster.ray.intersectPlane(plane, new THREE.Vector3());
  if (point) entry.object.position.copy(point);
});

canvas.addEventListener('pointerup', (event) => {
  controls.enabled = true;
  if (!drag) return;
  const { id, moved } = drag;
  drag = null;
  if (moved) {
    if (items.get(id)?.draggable) handlers.drop?.(id, event);
  } else {
    hovered = id;
    handlers.tap?.(id, event);
  }
});

canvas.addEventListener('pointercancel', () => {
  controls.enabled = true;
  drag = null;
  handlers.cancel?.();
});

/** Screen position of an item, for automated checks. */
export function screenOf(id) {
  const entry = items.get(id);
  return entry && toScreen(new THREE.Box3().setFromObject(entry.object).getCenter(new THREE.Vector3()));
}
