/**
 * The hero portrait as a 3D figurine, modelled in code after
 * assets/images/avatar-original.png (no model file, no textures).
 *
 * Progressive enhancement: the <picture> stays until the first 3D frame is
 * drawn, and stays for good without WebGL2 or with Save-Data. three.js is
 * imported after window load so it never competes with first paint.
 * Colours here are portrait colours, exempt from the ink/paper rule.
 */
import { reduced } from './motion-prefs.js';
import { createVoxelMorph } from './voxel-morph.js';

const SKIN = 0xeccaa0, HAT = 0x1d3260, INK = 0x0b0b0b, SHIRT = 0xffffff;
const IRIS = 0xf7e7a1, PUPIL = 0x2b2b2b, BLUSH = 0xf2a08c, NOSE = 0xd9776c;
const TURN = Math.PI * 2;
const HEAD_Y = -0.18;
const RETURN_AFTER = 3; // seconds idle before the cat turns back to face you

/** Builds the cat; returns the parts that move. */
function buildCat(THREE) {
  const cat = new THREE.Group();
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const mats = new Map();
  const mat = (color) => {
    if (!mats.has(color)) mats.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.75, side: THREE.DoubleSide }));
    return mats.get(color);
  };
  // Cartoon line: the same shape pushed out along its normals, back faces only.
  const outline = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  outline.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
      'vec3 transformed = position + normalize(normal) * 0.035;');
  };
  const add = (parent, geometry, color, { at, line = false, shadow = true } = {}) => {
    const mesh = new THREE.Mesh(geometry, mat(color));
    if (at) mesh.position.copy(at);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    if (line) mesh.add(new THREE.Mesh(geometry, outline));
    parent.add(mesh);
    return mesh;
  };
  const ball = (rx, ry = rx, rz = rx) => new THREE.SphereGeometry(1, 40, 28).scale(rx, ry, rz);
  const tube = (points, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 8, r, 10);

  /** Smooth lathe profile through [radius, y] pairs, ending exactly on the axis when radius is 0. */
  const smooth = (pairs) => new THREE.SplineCurve(pairs.map(([x, y]) => new THREE.Vector2(x, y)))
    .getPoints(pairs.length * 5).map((p) => p.setX(Math.max(0, p.x)));

  /* ── body ── */
  const body = new THREE.Group();
  body.position.y = -3;
  cat.add(body);
  const shirt = smooth([[1.42, 0], [1.44, 0.5], [1.38, 1], [1.2, 1.5], [0.9, 1.85], [0.5, 2.02], [0, 2.05]]);
  add(body, new THREE.LatheGeometry(shirt, 56).scale(1, 1, 0.8), SHIRT, { line: true });
  // Skin showing through the neckline.
  add(body, ball(0.72, 0.62, 0.6), SKIN, { at: v(0, 1.72, 0.32), line: true });

  const PAW = 0.36;
  const armCurve = smooth([[0.3, 0], [0.29, 0.6], [0.32, 1.1],
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => [PAW * Math.cos(i * Math.PI / 12), 1.4 + PAW * Math.sin(i * Math.PI / 12)])]);
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 1.12, 0, 0.98);
    body.add(arm);
    add(arm, new THREE.LatheGeometry(armCurve, 32), SKIN, { line: true });
    for (const x of [-0.18, -0.06, 0.06, 0.18]) {
      const z = (y) => Math.sqrt(Math.max(0, PAW ** 2 - x * x - Math.max(0, y - 1.4) ** 2)) + 0.004;
      add(arm, tube([1.64, 1.54, 1.42].map((y) => v(x, y, z(y))), 0.02), INK, { shadow: false });
    }
  }

  /* ── tail: pivots where it meets the body ── */
  const tail = new THREE.Group();
  tail.position.set(-0.85, 0.5, -0.45);
  body.add(tail);
  const TIP = 0.25; // wide enough to cover the outline of the skin part
  const tailPath = new THREE.CatmullRomCurve3(
    [v(0, 0, 0), v(-0.75, 0.4, -0.15), v(-1.2, 1.2, -0.15), v(-1.3, 1.95, -0.05), v(-1.05, 2.4, 0)]).getPoints(40);
  add(tail, tube(tailPath.filter((_, i) => i <= 28 && i % 4 === 0), 0.21), SKIN, { line: true });
  add(tail, tube(tailPath.filter((_, i) => i >= 28 && i % 4 === 0), TIP), INK);
  add(tail, ball(TIP), INK, { at: tailPath[40] });
  add(tail, ball(TIP), INK, { at: tailPath[28] });

  /* ── the hole it climbs out of ── */
  add(cat, new THREE.CylinderGeometry(2.35, 2.35, 0.08, 72).scale(1, 1, 0.8), INK, { at: v(0, -3.04, 0), shadow: false });

  /* ── head ── */
  const head = new THREE.Group();
  head.position.y = HEAD_Y;
  cat.add(head);
  const RX = 1.24, RY = 1.12, RZ = 1.08;
  add(head, ball(RX, RY, RZ), SKIN, { line: true });
  const onFace = (x, y, lift = 0) => v(x, y, RZ * Math.sqrt(Math.max(0, 1 - (x / RX) ** 2 - (y / RY) ** 2)) + lift);

  // Bucket hat: up the inside of the brim, round the edge, over the crown.
  const hat = [...[[1.12, 0.66], [1.5, 0.28], [1.56, 0.26], [1.58, 0.3], [1.24, 0.78]].map(([x, y]) => new THREE.Vector2(x, y)),
    ...smooth([[1.24, 0.78], [1.22, 1.02], [1.12, 1.32], [0.88, 1.54], [0.5, 1.64], [0, 1.66]])];
  add(head, new THREE.LatheGeometry(hat, 64), HAT, { line: true });
  add(head, new THREE.TorusGeometry(1.245, 0.026, 10, 72).rotateX(Math.PI / 2), INK, { at: v(0, 0.78, 0), shadow: false });

  const eyes = [];
  for (const side of [-1, 1]) {
    const ear = new THREE.Group();
    ear.position.set(side * 0.8, 1.56, 0);
    ear.rotation.z = side * -0.38;
    head.add(ear);
    add(ear, new THREE.LatheGeometry(smooth([[0.44, -0.41], [0.27, 0], [0.1, 0.32], [0, 0.38]]), 32).scale(1, 1, 0.55), SKIN, { line: true });
    add(ear, new THREE.LatheGeometry(smooth([[0.27, -0.28], [0.16, 0], [0.06, 0.22], [0, 0.26]]), 32).scale(1, 1, 0.4), BLUSH, { at: v(0, -0.05, 0.15), shadow: false });

    // Everything behind one lens shares a frame that faces out from the head.
    const lens = new THREE.Group();
    lens.position.copy(onFace(side * 0.48, -0.08, 0.02));
    lens.rotation.y = side * 0.3;
    head.add(lens);
    const eye = new THREE.Group();
    lens.add(eye);
    eyes.push(eye);
    add(eye, ball(0.31, 0.31, 0.1), IRIS, { shadow: false });
    add(eye, ball(0.21, 0.225, 0.06), PUPIL, { at: v(side * -0.04, 0, 0.065), shadow: false });
    add(eye, ball(0.075, 0.075, 0.03), SHIRT, { at: v(side * -0.04 - 0.08, 0.08, 0.12), shadow: false });
    add(eye, ball(0.035, 0.035, 0.02), SHIRT, { at: v(side * -0.04 + 0.08, -0.08, 0.12), shadow: false });
    add(lens, new THREE.TorusGeometry(0.385, 0.036, 14, 56), INK, { at: v(0, 0, 0.13) });

    // Temple arm, from the rim back under the hat.
    add(head, tube([v(side * 0.86, -0.04, 0.94), v(side * 1.16, 0, 0.62), v(side * 1.28, 0.04, 0.1)], 0.032), INK);
    add(head, ball(0.17, 0.09, 0.03), BLUSH, { at: onFace(side * 0.66, -0.58, 0), shadow: false }).rotation.set(0.45, side * 0.6, 0);

    // Mouth: half of a "w" each, plus whisker freckles.
    add(head, tube([[0, -0.42], [0.03, -0.54], [0.13, -0.6], [0.24, -0.54]]
      .map(([x, y]) => onFace(side * x, y, 0.01)), 0.02), INK, { shadow: false });
    for (const [x, y] of [[0.26, -0.45], [0.35, -0.49], [0.34, -0.42]]) {
      add(head, ball(0.015), INK, { at: onFace(side * x, y, 0.005), shadow: false });
    }
  }
  add(head, tube([v(-0.13, -0.04, 1.18), v(0, 0, 1.21), v(0.13, -0.04, 1.18)], 0.034), INK);
  add(head, ball(0.075, 0.05, 0.05), NOSE, { at: onFace(0, -0.38, 0.02), shadow: false });

  return { cat, head, body, tail, eyes };
}

export function initHeroCat({ gsap }) {
  const canvas = document.querySelector('[data-hero-cat]');
  if (!canvas || navigator.connection?.saveData) return;
  const start = () => mount(gsap, canvas).catch((err) => console.error(err));
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}

async function mount(gsap, canvas) {
  // Ask for the context first: without one, three.js is never downloaded.
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return;
  const THREE = await import('./vendor/three.module.min.js');

  const wrap = canvas.parentElement;
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 1, 40);
  camera.position.set(0, 0.5, 13.2);
  const target3d = new THREE.Vector3(0, -0.72, 0);
  camera.lookAt(target3d);

  // The lights stay put while the cat turns, so shading slides over it.
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9a99a, 1.7));
  const key = new THREE.DirectionalLight(0xfff3e0, 2.6);
  key.position.set(-4, 3.2, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 4;
  Object.assign(key.shadow.camera, { left: -3.5, right: 3.5, top: 3.5, bottom: -3.5, near: 1, far: 20 });
  const rim = new THREE.DirectionalLight(0xbcd0ff, 1.6);
  rim.position.set(5, 3, -5);
  scene.add(key, rim);

  const { cat, head, body, tail, eyes } = buildCat(THREE);
  scene.add(cat);

  let yaw = 0, target = 0, spin = 0, time = 0, sinceTouch = RETURN_AFTER, dragX = null, dragTime = 0;
  let visible = false, motion = false, running = false, lost = false, morph = null;
  const look = { x: 0, y: 0 };

  function render() {
    if (lost) return;
    cat.rotation.y = yaw + (motion ? Math.sin(time * 0.7) * 0.22 : 0);
    renderer.render(scene, camera);
    const degrees = Math.round((yaw - TURN * Math.round(yaw / TURN)) * 180 / Math.PI);
    if (canvas.getAttribute('aria-valuenow') !== String(degrees)) canvas.setAttribute('aria-valuenow', degrees);
  }

  function tick(_, deltaMs) {
    const dt = Math.min(deltaMs / 1000, 0.1);
    if (morph) {
      // Everything else waits, so the cubes land on a cat that holds still.
      if (morph.update(dt)) endMorph();
      render();
      return;
    }
    time += dt;
    if (dragX === null) {
      target += spin * dt;
      spin *= Math.exp(-dt * 2.5);
      sinceTouch += dt;
      // Ease into the return instead of starting it at full speed.
      const pull = Math.min(1, Math.max(0, sinceTouch - RETURN_AFTER) / 1.5) * 2;
      target += (TURN * Math.round(target / TURN) - target) * (1 - Math.exp(-dt * pull));
    }
    // Pointer events and frames do not line up; following a target hides the steps.
    yaw += (target - yaw) * (1 - Math.exp(-dt * 18));
    const ease = 1 - Math.exp(-dt * 5);
    head.rotation.y += (look.x * 0.35 - head.rotation.y) * ease;
    head.rotation.x += (look.y * 0.16 - head.rotation.x) * ease;
    head.rotation.z = Math.sin(time * 0.9) * 0.035;
    head.position.y = HEAD_Y + Math.sin(time * 1.8) * 0.025;
    body.scale.y = 1 + Math.sin(time * 1.8) * 0.01;
    tail.rotation.z = Math.sin(time * 1.6) * 0.13;
    tail.rotation.y = Math.sin(time * 1.1) * 0.2;
    const blink = 1 - 0.92 * Math.sin(Math.PI * Math.min(1, time % 3.7 / 0.24));
    for (const eye of eyes) eye.scale.y = blink;
    render();
  }

  function endMorph() {
    if (!morph) return;
    scene.remove(morph.object);
    morph.dispose();
    morph = null;
    canvas.dataset.state = 'ready';
  }

  function sync() {
    const run = motion && visible && !document.hidden && !lost;
    if (run === running) return;
    running = run;
    if (run) gsap.ticker.add(tick);
    else gsap.ticker.remove(tick);
  }

  function turn(radians) {
    target += radians;
    sinceTouch = 0;
    if (!running) { yaw = target; render(); } // reduced motion: draw only what the visitor does
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || morph) return;
    dragX = e.clientX;
    dragTime = e.timeStamp;
    spin = 0;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (dragX === null) return;
    const radians = (e.clientX - dragX) * 0.011;
    dragX = e.clientX;
    // Real elapsed time, so the throw feels the same on 60 Hz and 1000 Hz mice.
    const dt = Math.max(e.timeStamp - dragTime, 1) / 1000;
    dragTime = e.timeStamp;
    const blend = 1 - Math.exp(-dt * 25);
    spin = motion ? spin + (gsap.utils.clamp(-12, 12, radians / dt) - spin) * blend : 0;
    turn(radians);
  });
  canvas.addEventListener('lostpointercapture', (e) => {
    dragX = null;
    if (e.timeStamp - dragTime > 80) spin = 0; // held still before letting go: no throw
  });
  canvas.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (!step && e.key !== 'Home') return;
    e.preventDefault();
    if (morph) return;
    spin = 0;
    turn(step ? step * Math.PI / 12 : -target);
  });
  window.addEventListener('pointermove', (e) => {
    if (!running || e.pointerType === 'touch') return;
    const box = canvas.getBoundingClientRect();
    const clamp = gsap.utils.clamp(-1, 1);
    look.x = clamp((e.clientX - box.left - box.width / 2) / box.width);
    look.y = clamp((e.clientY - box.top - box.height / 2) / box.height);
  }, { passive: true });

  const show = (on) => { canvas.hidden = !on; wrap.classList.toggle('is-3d', on); };
  canvas.addEventListener('webglcontextlost', () => { lost = true; show(false); sync(); });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; show(true); render(); sync(); });

  const resize = () => {
    // At least 2x even on 1x screens: the thin outlines need the supersampling.
    renderer.setPixelRatio(gsap.utils.clamp(2, 3, window.devicePixelRatio || 1));
    renderer.setSize(wrap.clientWidth, wrap.clientHeight, false);
    render();
  };
  // Before the loop can start: decode the picture and compile, so nothing hitches.
  const image = wrap.querySelector('img');
  await image.decode();
  if (!reduced()) {
    morph = createVoxelMorph(THREE, { image, camera, target: target3d, model: cat });
    scene.add(morph.object);
  }
  canvas.dataset.state = morph ? 'morphing' : 'ready';
  await renderer.compileAsync(scene, camera);
  resize();
  show(true);

  new ResizeObserver(resize).observe(wrap);
  window.addEventListener('resize', resize, { passive: true }); // zoom or another monitor changes DPR
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(wrap);
  document.addEventListener('visibilitychange', sync);
  gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
    motion = true;
    sync();
    return () => { motion = false; spin = 0; endMorph(); yaw = target; sync(); render(); };
  });

}
