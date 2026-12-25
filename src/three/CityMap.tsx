// A stylised three.js map of Lagos neighbourhoods around the church (v1.6; ZapX palette in v1.7). Everything is built in code from
// primitives (no downloaded models or textures), following the img2threejs idea of procedural, code-only scenes.
// Positions come from the neighbourhood centres in shared/member.ts; it is a diagram, not a survey map.
// The canvas is decoration: the numbers it shows are also in an accessible list next to it.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { AREA_CENTRES, CHURCH_PIN } from '../../shared/member';

export interface AreaCount {
  area: string;
  count: number;
}

interface Props {
  areas: AreaCount[];
  /** Name the church pin. */
  churchLabel?: string;
  /** Short accessible description of what the picture shows. */
  label: string;
  height?: number;
  /** Public pages show neighbourhood names only, never counts. */
  showCounts?: boolean;
}

const SCALE = 60; // scene units per degree; Lagos fits in about 20 units
const [CLAT, CLNG] = CHURCH_PIN;
const toScene = ([lat, lng]: [number, number]) => new THREE.Vector3((lng - CLNG) * SCALE, 0, -(lat - CLAT) * SCALE);

function webglOk(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export default function CityMap({ areas, churchLabel = 'TWB, Ikoyi', label, height = 320, showCounts = true }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    if (!webglOk()) {
      setFailed(true);
      return;
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const known = areas.filter(a => AREA_CENTRES[a.area] && !a.area.includes('(other)'));
    const max = Math.max(1, ...known.map(a => a.count));

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('aria-hidden', 'true');

    // Frame the neighbourhoods: centre on them (and the church), and size the ground and camera to their spread.
    const points = [new THREE.Vector3(), ...known.map(a => toScene(AREA_CENTRES[a.area]))];
    const centre = points.reduce((c, p) => c.add(p), new THREE.Vector3()).divideScalar(points.length);
    const radius = Math.max(6, ...points.map(p => p.distanceTo(centre))) + 2.5;

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x1b1a3f, radius * 2.2, radius * 4.5);
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
    camera.position.set(centre.x + radius * 0.25, radius * 1.15, centre.z + radius * 1.55);

    // Light: a cool sky fill and a warm key from the church side.
    scene.add(new THREE.HemisphereLight(0xf2ebdd, 0x1b1a3f, 1.15));
    const key = new THREE.DirectionalLight(0xffe2a8, 1.6);
    key.position.set(6, 14, 8);
    scene.add(key);

    const disposables: { dispose: () => void }[] = [];
    const keep = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);

    // Ground: a soft disc with a faint survey grid, so the pillars read as standing on the city.
    const ground = new THREE.Mesh(
      keep(new THREE.CircleGeometry(radius, 64)),
      keep(new THREE.MeshStandardMaterial({ color: 0x232257, roughness: 0.95, metalness: 0 }))
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(centre.x, 0, centre.z);
    scene.add(ground);
    const grid = new THREE.PolarGridHelper(radius, 12, 6, 64, 0x3b4266, 0x2b2a63);
    grid.position.set(centre.x, 0.01, centre.z);
    disposables.push(grid.geometry, grid.material as THREE.Material);
    scene.add(grid);

    // The church: a gold beacon with a ring, at the centre of everything.
    const church = new THREE.Group();
    const gold = keep(new THREE.MeshStandardMaterial({ color: 0xffc914, emissive: 0x7a5200, emissiveIntensity: 0.6, roughness: 0.35, metalness: 0.4 }));
    const spire = new THREE.Mesh(keep(new THREE.ConeGeometry(0.45, 2.2, 6)), gold);
    spire.position.y = 1.1;
    const base = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.75, 0.85, 0.35, 6)), gold);
    base.position.y = 0.18;
    const ring = new THREE.Mesh(
      keep(new THREE.RingGeometry(1.1, 1.25, 48)),
      keep(new THREE.MeshBasicMaterial({ color: 0xf2472b, transparent: true, opacity: 0.7, side: THREE.DoubleSide }))
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    church.add(spire, base, ring);
    scene.add(church);

    // Each neighbourhood: a pillar whose height is its share, a glowing cap, and an arc home to the church.
    const pillarMat = keep(new THREE.MeshStandardMaterial({ color: 0xa99bff, emissive: 0x3a2f8a, emissiveIntensity: 0.45, roughness: 0.4, metalness: 0.2 }));
    const emptyMat = keep(new THREE.MeshStandardMaterial({ color: 0x3b4266, roughness: 0.8 }));
    const capMat = keep(new THREE.MeshBasicMaterial({ color: 0xf2ebdd }));
    const arcMat = keep(new THREE.MeshBasicMaterial({ color: 0x3fe0c5, transparent: true, opacity: 0.55 }));
    const sparkMat = keep(new THREE.MeshBasicMaterial({ color: 0xffc914 }));
    const sparkGeo = keep(new THREE.SphereGeometry(0.09, 10, 10));
    const pillarGeo = keep(new THREE.CylinderGeometry(0.32, 0.38, 1, 12));
    const capGeo = keep(new THREE.SphereGeometry(0.22, 16, 12));

    const labels: { el: HTMLSpanElement; at: THREE.Vector3; w?: number; h?: number }[] = [];
    const sparks: { mesh: THREE.Mesh; curve: THREE.QuadraticBezierCurve3; t: number; speed: number }[] = [];
    const addLabel = (text: string, at: THREE.Vector3, cls = '') => {
      const span = document.createElement('span');
      span.className = `city-label ${cls}`.trim();
      span.textContent = text;
      span.setAttribute('aria-hidden', 'true');
      el.appendChild(span);
      labels.push({ el: span, at });
    };
    addLabel(churchLabel, new THREE.Vector3(0, 2.5, 0), 'church');

    for (const a of known) {
      const at = toScene(AREA_CENTRES[a.area]);
      if (at.length() < 0.5) continue; // the church's own area sits under the beacon
      const h = a.count ? 0.5 + 3.2 * (a.count / max) : 0.25;
      const pillar = new THREE.Mesh(pillarGeo, a.count ? pillarMat : emptyMat);
      pillar.scale.y = h;
      pillar.position.set(at.x, h / 2, at.z);
      scene.add(pillar);
      if (a.count) {
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.set(at.x, h + 0.1, at.z);
        scene.add(cap);
        const mid = at.clone().multiplyScalar(0.5);
        mid.y = 2 + at.length() * 0.18;
        const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(at.x, 0.05, at.z), mid, new THREE.Vector3(0, 0.3, 0));
        scene.add(new THREE.Mesh(keep(new THREE.TubeGeometry(curve, 40, 0.025 + 0.05 * (a.count / max), 6, false)), arcMat));
        const spark = new THREE.Mesh(sparkGeo, sparkMat);
        scene.add(spark);
        sparks.push({ mesh: spark, curve, t: Math.random(), speed: 0.12 + 0.18 * (a.count / max) });
      }
      addLabel(showCounts ? `${a.area} ${a.count}` : a.area, new THREE.Vector3(at.x, h + 0.5, at.z));
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enableZoom = false; // never take over the page scroll
    controls.enablePan = false;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = 1.25;
    controls.autoRotate = !still;
    controls.autoRotateSpeed = 0.45;
    controls.target.set(centre.x, 0.8, centre.z);

    const v = new THREE.Vector3();
    const resize = () => {
      const w = el.clientWidth || 600;
      const hgt = el.clientHeight || height;
      renderer.setSize(w, hgt, false);
      camera.aspect = w / hgt;
      // Narrow screens: step back a little so the outer neighbourhoods and their names stay in view.
      camera.zoom = camera.aspect < 1.2 ? 0.68 : camera.aspect < 1.6 ? 0.8 : 1;
      camera.updateProjectionMatrix();
    };
    const placeLabels = () => {
      const w = el.clientWidth;
      const hgt = el.clientHeight;
      // v1.8: labels never sit on top of each other. The church label is placed first, then the
      // nearer neighbourhoods; a label that would overlap one already placed moves up until it is clear.
      const placed: { l: number; r: number; t: number; b: number }[] = [];
      const order = labels
        .map((l, i) => {
          v.copy(l.at).project(camera);
          return { l, i, x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * hgt, hidden: v.z > 1 };
        })
        .sort((a, b) => (a.i === 0 ? -1 : b.i === 0 ? 1 : b.y - a.y));
      for (const o of order) {
        o.l.el.style.display = o.hidden ? 'none' : '';
        if (o.hidden) continue;
        if (!o.l.w) {
          o.l.w = o.l.el.offsetWidth;
          o.l.h = o.l.el.offsetHeight;
        }
        const lw = o.l.w ?? 0;
        const lh = o.l.h ?? 0;
        let top = o.y;
        // v1.13: near the edge of a narrow map, the label slides in so its name is never cut off.
        const x = Math.min(Math.max(o.x, lw / 2 + 4), Math.max(lw / 2 + 4, w - lw / 2 - 4));
        for (let tries = 0; tries < 6; tries++) {
          const box = { l: x - lw / 2 - 3, r: x + lw / 2 + 3, t: top - lh * 1.3 - 3, b: top - lh * 0.3 + 3 };
          const hit = placed.find(p => box.l < p.r && box.r > p.l && box.t < p.b && box.b > p.t);
          if (!hit) {
            placed.push(box);
            break;
          }
          top -= box.b - hit.t + 1;
        }
        o.l.el.style.left = `${x}px`;
        o.l.el.style.top = `${top}px`;
      }
    };

    let visible = true;
    let frame = 0;
    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!still) {
        ring.scale.setScalar(1 + 0.08 * Math.sin(now / 600));
        for (const s of sparks) {
          s.t = (s.t + dt * s.speed) % 1;
          s.mesh.position.copy(s.curve.getPoint(s.t));
        }
      } else {
        for (const s of sparks) s.mesh.position.copy(s.curve.getPoint(0.5));
      }
      controls.update();
      renderer.render(scene, camera);
      placeLabels();
    };
    const loop = (now: number) => {
      frame = 0;
      if (!visible) return;
      draw(now);
      if (!still) frame = requestAnimationFrame(loop);
    };
    resize();
    draw(performance.now());
    if (!still) frame = requestAnimationFrame(loop);
    // Still mode: redraw only when someone drags.
    const onChange = () => {
      if (still) draw(performance.now());
    };
    controls.addEventListener('change', onChange);

    const ro = new ResizeObserver(() => {
      resize();
      draw(performance.now());
    });
    ro.observe(el);
    // Stop drawing when the map is scrolled out of view, to save the phone's battery.
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !still && !frame) frame = requestAnimationFrame(loop);
    });
    io.observe(el);

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      io.disconnect();
      controls.removeEventListener('change', onChange);
      controls.dispose();
      for (const d of disposables) d.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      for (const l of labels) l.el.remove();
    };
  }, [areas, churchLabel, height, showCounts]);

  if (failed) {
    return (
      <div className="city-map city-map-fallback" role="img" aria-label={label} style={{ minHeight: height / 2 }}>
        This browser cannot draw the 3D map. The numbers are in the list.
      </div>
    );
  }
  return <div ref={host} className="city-map" role="img" aria-label={label} style={{ height }} />;
}
