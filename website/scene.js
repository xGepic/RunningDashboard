// Running Dashboard website: the 3D scene. One column chart stands in the slot the page gives it: a floor, a wall with
// faint lines, and up to 52 columns that rise, and gather into one when a chart becomes a column of the next.
// 1 world unit = 1 CSS px at z = 0; the chart itself is measured in chart units (chart.js). Nothing is lit: each face has its colour.
import * as THREE from './vendor/three.module.min.js';
import { CW, CH, BASE, COLORS, canvas as make, drawBack, drawLabels } from './chart.js';

const FOV = 30, D = 34, K = 2, FLY = .9;   // a column's depth, the textures' pixels per chart unit, the seconds of the flight to the closing section
const $ = s => document.querySelector(s);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export function start({ canvas, frame, colsOf, type }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, 1, 50, 20000);
  const tex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t; };
  // a box's six faces: its sides, its top and bottom, its front and back
  const faces = ([front, top, side], o) => [side, side, top, top, front, front].map(color => new THREE.MeshBasicMaterial({ color, ...o }));

  const chart = new THREE.Group();
  const [bc, bx] = make(CW * K, CH * K); drawBack(bx, K);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), new THREE.MeshBasicMaterial({ map: tex(bc), transparent: true, depthWrite: false }));
  wall.position.z = -D / 2 - 8;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(CW, 8, D + 16), faces(COLORS.floor));
  floor.position.y = BASE - CH / 2 - 4;   // its top is the chart's baseline
  const [lc, lx] = make(CW * K, CH * K);
  const labels = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), new THREE.MeshBasicMaterial({ map: tex(lc), transparent: true, depthTest: false }));
  labels.position.z = D / 2 + 9; labels.renderOrder = 10;   // in front of the columns, drawn last
  chart.add(wall, floor, labels);
  const unit = new THREE.BoxGeometry(1, 1, 1), mats = { hot: faces(COLORS.hot), dim: faces(COLORS.dim, { transparent: true }) };
  const pool = Array.from({ length: 52 }, () => { const m = new THREE.Mesh(unit, mats.hot); m.visible = false; m.renderOrder = 1; chart.add(m); return m; });
  scene.add(chart);

  let W = 1, H = 1;
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight;
    renderer.setSize(W, H, false);
    cam.aspect = W / H; cam.position.z = H / 2 / Math.tan(FOV * Math.PI / 360); cam.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  // A slot's centre and width in world units.
  const box = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2 - W / 2, y: H / 2 - (r.top + r.height / 2), w: r.width, top: r.top, bottom: r.bottom }; };
  const slots = Object.fromEntries([...document.querySelectorAll('[data-view]')].map(v => [v.dataset.view, v.querySelector('[data-chart]')])), endEl = $('[data-end]');

  let last = performance.now(), cleared = false, key = '', from, time = 1, cur, lean = 0, drawn = '';
  renderer.setAnimationLoop(now => {
    const dt = Math.min(Math.max(now - last, 0) / 1000, .1); last = now;   // the first frame's time can lie before the start
    const s = frame(dt), here = box(slots[s.view]), end = box(endEl);
    // The chart leaves for the closing section just before its place there comes into view.
    const toEnd = end.top < H * .9, to = toEnd ? end : here;
    if (!toEnd && here.bottom < -H * .3) { if (!cleared) { renderer.clear(); cleared = true; } return; }   // between the story and the closing section nothing is on screen
    cleared = false;

    // It stays in its slot as the page moves, and flies when its slot changes.
    if (key !== (toEnd ? 'end' : 'stage')) { key = toEnd ? 'end' : 'stage'; if (cur) { from = cur; time = 0; } }
    time = Math.min(1, time + dt / FLY);
    const e = sstep(0, 1, time);
    cur = e < 1 ? { x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e), w: lerp(from.w, to.w, e) } : { x: to.x, y: to.y, w: to.w };
    lean += ((toEnd ? .7 : 0) - lean) * (1 - Math.exp(-dt * 6));   // how far the chart is turned: nearly face-on while it is read, where the flat picture was; a model on a table in the closing section
    chart.position.set(cur.x, cur.y + Math.sin(e * Math.PI) * 60, 0); chart.scale.setScalar(cur.w / CW);
    chart.rotation.set(.15 + .4 * lean, .44 * lean, 0);

    const cols = colsOf(s);
    mats.dim.forEach(m => m.opacity = cols.find(c => !c.hot)?.a ?? 1);
    pool.forEach((m, i) => {
      const c = cols[i];
      m.visible = !!c && c.h >= .5 && c.a > .01;
      if (!m.visible) return;
      m.material = mats[c.hot ? 'hot' : 'dim'];
      m.scale.set(c.w, c.h, D); m.position.set(c.x + c.w / 2 - CW / 2, BASE - CH / 2 + c.h / 2, 0);
    });
    const size = type(), k = JSON.stringify([size, cols.map(c => [c.top, c.foot, Math.round(c.x), Math.round(c.h), Math.round(c.label * 20)])]);
    if (k !== drawn) { drawn = k; drawLabels(lx, K, cols, size); labels.material.map.needsUpdate = true; }
    labels.material.opacity = Math.max(0, 1 - lean * 2.5);   // turned away, the labels cannot be read, so they are not there
    renderer.render(scene, cam);
  });
}
