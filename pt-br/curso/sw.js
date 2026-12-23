// Network first, cache as fallback: always fresh while online, still works offline.
const CACHE = 'curso-ti-v6';
const FILES = [
  './',
  'index.html',
  'css/style.css',
  'favicon.svg',
  'i18n/pt-BR.json',
  'js/engine/aura.js',
  'js/engine/i18n.js',
  'js/engine/rope.js',
  'js/engine/runner.js',
  'js/engine/stage.js',
  'js/engine/store.js',
  'js/engine/ui.js',
  'js/engine/world.js',
  'js/lessons/build.js',
  'js/lessons/course.js',
  'js/lessons/internet.js',
  'js/lessons/logic.js',
  'js/lessons/machine.js',
  'js/lessons/redstone.js',
  'js/lessons/rules.js',
  'js/lessons/scenes.js',
  'js/lessons/system.js',
  'js/main.js',
  'js/models/blocks.js',
  'js/models/devices.js',
  'js/models/pc.js',
  'js/models/shapes.js',
  'vendor/three/OrbitControls.js',
  'vendor/three/three.core.js',
  'vendor/three/three.module.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request, { cache: 'no-cache' })
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true })),
  );
});
