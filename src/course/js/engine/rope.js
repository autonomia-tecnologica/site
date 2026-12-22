// A cable that behaves like one: a chain of points with gravity, resting on the desk.
import * as THREE from 'three';
import { material } from '../models/shapes.js';

const SEGMENTS = 30;
const GRAVITY = -18;

export function createRope(color, length, radius = 0.09) {
  const points = Array.from({ length: SEGMENTS + 1 }, () => new THREE.Vector3());
  let previous = null;
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material(color));
  mesh.castShadow = true;
  mesh.frustumCulled = false;

  // Lays the cable between its ends with a loose curve.
  function lay(a, b) {
    points.forEach((p, i) => {
      const k = i / SEGMENTS;
      p.lerpVectors(a, b, k).z += Math.sin(k * Math.PI) * 1.2;
    });
    previous = points.map((p) => p.clone());
  }

  function simulate(a, b, delta) {
    const dt = Math.min(delta, 1 / 30);
    points.forEach((p, i) => {
      const moved = p.clone().sub(previous[i]).multiplyScalar(0.92);
      previous[i].copy(p);
      p.add(moved).y += GRAVITY * dt * dt;
    });
    // A cable pulled further than its length just stretches straight.
    const rest = Math.max(length, a.distanceTo(b)) / SEGMENTS;
    for (let pass = 0; pass < 30; pass++) {
      points[0].copy(a);
      points[SEGMENTS].copy(b);
      for (let i = 0; i < SEGMENTS; i++) pull(points[i], points[i + 1], rest, 0.5);
      // Keeping second neighbours apart makes it bend in curves instead of kinks.
      for (let i = 0; i < SEGMENTS - 1; i++) {
        if (points[i].distanceTo(points[i + 2]) < rest * 1.96) pull(points[i], points[i + 2], rest * 1.96, 0.12);
      }
      for (const p of points) p.y = Math.max(radius, p.y);
    }
    points[0].copy(a);
    points[SEGMENTS].copy(b);
  }

  // Moves two points toward the wanted distance between them.
  function pull(p, q, wanted, strength) {
    const gap = q.clone().sub(p);
    const size = gap.length() || 1;
    gap.multiplyScalar(((size - wanted) / size) * strength);
    p.add(gap);
    q.sub(gap);
  }

  function draw() {
    mesh.geometry.dispose();
    mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), SEGMENTS * 2, radius, 8);
  }

  return {
    mesh,
    frozen: false,
    update(a, b, delta) {
      if (this.frozen) return;
      if (!previous) lay(a, b);
      simulate(a, b, delta);
      draw();
    },
    /** Jumps straight to the resting shape and keeps it stiff. */
    settle(a, b) {
      lay(a, b);
      for (let i = 0; i < 180; i++) simulate(a, b, 1 / 60);
      draw();
      this.frozen = true;
    },
    release() {
      this.frozen = false;
      previous = null;
    },
  };
}
