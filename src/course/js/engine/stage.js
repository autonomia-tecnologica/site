// The only renderer, camera and animation loop. Lessons never create their own.
import * as THREE from 'three';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;

export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b1430);
export const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
export const controls = new OrbitControls(camera, canvas);
controls.enablePan = false;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 4;
controls.maxDistance = 120;
export { canvas };

scene.add(new THREE.HemisphereLight(0xffffff, 0x443366, 1.9));
const sun = new THREE.DirectionalLight(0xfff2dd, 1.8);
sun.position.set(6, 14, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16 });
scene.add(sun);

let framing = { target: [0, 0, 0], width: 12, height: 8, elevation: 0.7 };
export const isTall = () => innerWidth / innerHeight < 0.9;

/** Fits a box of width x height around target into the area the card leaves free. */
export function frame(next = framing) {
  framing = next;
  const { target, width, height, elevation = 0.7 } = framing;
  const wide = innerWidth > 700;
  const card = document.getElementById('card').offsetWidth;
  const freeW = wide ? innerWidth - card - 24 : innerWidth;
  const freeH = wide ? innerHeight - 70 : innerHeight * 0.55;
  camera.aspect = innerWidth / innerHeight;
  camera.setViewOffset(innerWidth, innerHeight, wide ? -(card + 24) / 2 : 0, wide ? -35 : -innerHeight * 0.1, innerWidth, innerHeight);
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const distance = Math.max(
    (width / 2) / (tan * camera.aspect * (freeW / innerWidth)),
    (height / 2) / (tan * (freeH / innerHeight)),
  );
  controls.target.set(...target);
  camera.position.set(target[0], target[1] + Math.sin(elevation) * distance, target[2] + Math.cos(elevation) * distance);
  camera.updateProjectionMatrix();
  controls.update();
}

export function toScreen(point) {
  const v = point.clone().project(camera);
  return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
}

export function start(update) {
  const timer = new THREE.Timer();
  renderer.setAnimationLoop((now) => {
    timer.update(now);
    update(timer.getElapsed(), Math.min(timer.getDelta(), 0.1));
    controls.update();
    renderer.render(scene, camera);
  });
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  frame();
}
addEventListener('resize', resize);
resize();
