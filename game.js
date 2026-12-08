import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { initUI, state, t, sfx, toast, textCanvas, onLang, menuReady } from './common.js';
import { makeWave, makeBalloon, ofWord } from './gen.js';

const STR = {
  ru: {
    popEq: 'Сбей всё, что равно', popFrac: 'Сбей дроби, равные', popX: 'Сбей уравнения, где',
    wave: 'Волна {n}', left: 'Осталось сбить: {n}', waveDone: 'Волна пройдена! 🎉', stats: 'Сбито верно: {a} · Промахов по неверным: {b}',
  },
  en: {
    popEq: 'Pop everything equal to', popFrac: 'Pop fractions equal to', popX: 'Pop equations where',
    wave: 'Wave {n}', left: 'Still to pop: {n}', waveDone: 'Wave cleared! 🎉', stats: 'Correct pops: {a} · Wrong hits: {b}',
  },
};
const fmt = (s, o) => s.replace(/\{(\w+)\}/g, (_, k) => o[k]);

// ---------- сцена ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xdbe4ec, 40, 300);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 400);
camera.position.set(0, 3.4, 11); camera.lookAt(0, 3.6, -8);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
const sun = new THREE.DirectionalLight(0xfff1dc, 2.0); sun.position.set(-8, 14, 8); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 40 });
scene.add(sun, new THREE.HemisphereLight(0xd6e8ff, 0x4c5a2c, 0.45));

let loaded = 0; const NEED = 3;
const done = () => { if (++loaded === NEED) menuReady(); };
new RGBELoader().load('assets/kloofendal_48d_partly_cloudy_puresky.hdr', hdr => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = hdr; scene.background = hdr; scene.environmentIntensity = 0.85;
  done();
});
const gm = new THREE.TextureLoader().load('assets/aerial_grass_rock_Diffuse.jpg', done);
gm.colorSpace = THREE.SRGBColorSpace; gm.wrapS = gm.wrapT = THREE.RepeatWrapping; gm.repeat.set(110, 110); gm.anisotropy = 4;
const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.MeshStandardMaterial({ map: gm, roughness: 1, color: 0xcfe0b0 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

// пушка (Poly Haven, CC0)
const cannon = new THREE.Group(); cannon.position.set(0, 0, 3); scene.add(cannon);
const muzzle = new THREE.Object3D(); cannon.add(muzzle);
new GLTFLoader().load('assets/cannon_01/cannon_01.gltf', g => {
  const m = g.scene;
  m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } if (o.name.startsWith('cannon_01_ball')) o.visible = false; });
  const box = new THREE.Box3().setFromObject(m), sz = box.getSize(new THREE.Vector3());
  const s = 2.6 / Math.max(sz.x, sz.z); m.scale.setScalar(s);
  const b2 = new THREE.Box3().setFromObject(m), c = b2.getCenter(new THREE.Vector3());
  m.position.set(-c.x, -b2.min.y, -c.z);
  const holder = new THREE.Group(); holder.add(m);
  // ствол модели смотрит вдоль длинной оси; поворачиваем к −z
  holder.rotation.y = sz.x > sz.z ? Math.PI / 2 : Math.PI;
  cannon.add(holder);
  muzzle.position.set(0, (b2.max.y - b2.min.y) * 0.75, -1.4);
  done();
});

// ---------- шарики ----------
const COLORS = [0xe8283a, 0x2f7bff, 0xffc21a, 0x22b856, 0x9b4dff, 0xff7a1a, 0xff4fa0, 0x16b8c8];
const balloonGeo = new THREE.SphereGeometry(1.1, 32, 24);
const knotGeo = new THREE.ConeGeometry(0.16, 0.25, 12);
const strGeo = new THREE.CylinderGeometry(0.012, 0.012, 2.2, 4);
const strMat = new THREE.MeshBasicMaterial({ color: 0xf0f0f0 });
const mats = COLORS.map(c => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.4 }));
let balloons = [], balls = [], wave = null, waveN = 0, popped = 0, totalOk = 0, totalBad = 0, spawnT = 0, waveDoneT = 0;

function labelTex(text, bg, fg) {
  const c = textCanvas(text, { w: 640, h: 200, bg, fg, stroke: null, size: 112, radius: 40, border: '#00000033' });
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  return tx;
}
const showLabel = b => b.data.label.replace('{of}', ofWord(state.lang));
function paintBalloon(b, wrong = false) {
  const txt = wrong ? `${showLabel(b)} → ${wave.topic === 'eq' ? 'x = ' + b.data.valueLabel : b.data.valueLabel}` : showLabel(b);
  b.label.material.map?.dispose();
  b.label.material.map = labelTex(txt, wrong ? '#ffe1e1f4' : '#fffffff2', wrong ? '#b3121f' : '#111827');
  b.label.material.needsUpdate = true;
  const w = Math.min(7, 2.2 + txt.length * 0.3);
  b.label.scale.set(w, w * 200 / 640, 1);
}
function spawn() {
  const max = { easy: 5, medium: 6, hard: 7 }[wave.diff];
  if (balloons.length >= max) return;
  const okOnScreen = balloons.filter(b => b.data.ok && !b.dead).length;
  const ok = okOnScreen === 0 ? true : Math.random() < 0.45;
  const data = makeBalloon(wave, ok);
  const g = new THREE.Group();
  const mat = mats[Math.floor(Math.random() * mats.length)];
  const ball = new THREE.Mesh(balloonGeo, mat); ball.scale.y = 1.15; ball.castShadow = true; g.add(ball);
  const knot = new THREE.Mesh(knotGeo, mat); knot.position.y = -1.32; knot.rotation.x = Math.PI; g.add(knot);
  const str = new THREE.Mesh(strGeo, strMat); str.position.y = -2.45; g.add(str);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false }));
  label.position.set(0, 0, 1.25); label.renderOrder = 3; g.add(label);
  // занимаем свободную колонку, чтобы надписи не налезали
  const xs = [-10, -7, -4, -1, 2, 5, 8, 11].map(x => x - 0.5).filter(x => !balloons.some(b => (Math.abs(b.x0 - x) < 2.5 && b.g.position.y < 7) || (Math.abs(b.x0 - x) < 5 && b.g.position.y < 3.6)));
  if (!xs.length) return;
  const x0 = xs[Math.floor(Math.random() * xs.length)];
  const b = { g, ball, label, data, x0, z: -8 - Math.random() * 4, ph: Math.random() * 6, vy: { easy: 0.75, medium: 0.95, hard: 1.1 }[wave.diff] * (0.85 + Math.random() * 0.3), shake: 0, wrongT: 0, dead: false, scale: 0 };
  g.position.set(x0, 1.2, b.z);
  paintBalloon(b);
  scene.add(g); balloons.push(b);
}
function removeBalloon(b) { scene.remove(b.g); b.label.material.map?.dispose(); b.label.material.dispose(); balloons = balloons.filter(x => x !== b); }

// осколки при лопании
const FR = 140;
const frag = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.22, 0.22), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.4 }), FR);
frag.frustumCulled = false; scene.add(frag);
const fp = Array.from({ length: FR }, () => ({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), life: 0, r: 0 }));
let fpi = 0;
const dmy = new THREE.Object3D(), col = new THREE.Color();
function popFx(pos, color, n = 28) {
  for (let i = 0; i < n; i++) {
    const f = fp[fpi = (fpi + 1) % FR];
    f.p.copy(pos).add(new THREE.Vector3((Math.random() - .5), (Math.random() - .5), (Math.random() - .5)));
    f.v.set((Math.random() - .5) * 9, (Math.random() - .2) * 8, (Math.random() - .5) * 9); f.life = 1.4; f.r = Math.random() * 6;
    frag.setColorAt(fpi, col.set(color));
  }
  frag.instanceColor.needsUpdate = true;
}
function updFrag(dt) {
  fp.forEach((f, i) => {
    if (f.life > 0) { f.life -= dt; f.v.y -= 12 * dt; f.p.addScaledVector(f.v, dt); f.r += dt * 8; } else f.p.y = -50;
    dmy.position.copy(f.p); dmy.rotation.set(f.r, f.r * 1.3, 0); dmy.scale.setScalar(Math.max(0, f.life)); dmy.updateMatrix(); frag.setMatrixAt(i, dmy.matrix);
  });
  frag.instanceMatrix.needsUpdate = true;
}
frag.setColorAt(0, col.set(0xffffff));

// ---------- стрельба ----------
const ballGeo = new THREE.SphereGeometry(0.2, 16, 12), ballMat = new THREE.MeshStandardMaterial({ color: 0x1d1f22, metalness: 0.8, roughness: 0.35 });
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
let cool = 0, aim = new THREE.Vector3(0, 5, -10);
const cross = document.querySelector('#cross');
function aimAt(e) {
  ptr.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hits = ray.intersectObjects(balloons.filter(b => !b.dead).map(b => b.ball), false);
  aim.copy(hits.length ? hits[0].point : ray.ray.at(26, new THREE.Vector3()));
  cross.style.left = e.clientX + 'px'; cross.style.top = e.clientY + 'px';
}
renderer.domElement.addEventListener('pointermove', aimAt);
renderer.domElement.addEventListener('pointerdown', e => {
  if (!state.inGame || state.paused || waveDoneT > 0) return;
  aimAt(e);
  if (cool > 0) return;
  cool = 0.25;
  const m = new THREE.Mesh(ballGeo, ballMat);
  muzzle.getWorldPosition(m.position);
  const v = aim.clone().sub(m.position).normalize().multiplyScalar(48);
  scene.add(m); balls.push({ m, v, life: 1.2 }); sfx('whoosh');
  kick = 1;
});
let kick = 0;

function hit(b, ball) {
  if (b.data.ok) {
    b.dead = true; popped++; totalOk++;
    popFx(b.g.position, b.ball.material.color); sfx('pop'); sfx('good');
    removeBalloon(b);
    renderHUD();
    if (popped >= wave.need) { waveDoneT = 2.2; sfx('win'); toast(t('waveDone'), 1800, '#ffe36b'); for (const o of [...balloons]) { popFx(o.g.position, o.ball.material.color, 10); removeBalloon(o); } }
  } else {
    totalBad++; b.shake = 0.6; b.wrongT = 2.8; paintBalloon(b, true); sfx('bad');
    ball.v.multiplyScalar(-0.3); ball.v.y = 6; renderHUD();
  }
}

// ---------- HUD ----------
const hud = { root: q('#hud'), goal: q('#goal'), prog: q('#prog'), stats: q('#stats') };
function q(s) { return document.querySelector(s); }
function renderHUD() {
  if (!wave) return;
  const lead = wave.topic === 'eq' ? t('popX') : wave.topic === 'frac' ? t('popFrac') : t('popEq');
  hud.goal.innerHTML = `<small>${lead}</small><b>${wave.goalLabel}</b>`;
  hud.prog.innerHTML = `${fmt(t('wave'), { n: waveN })} · ${t(state.topic)} · ${t(state.diff)}<div class="dots">${Array.from({ length: wave.need }, (_, i) => `<i class="${i < popped ? 'on' : ''}"></i>`).join('')}</div>`;
  hud.stats.textContent = fmt(t('stats'), { a: totalOk, b: totalBad });
}
function newWave() {
  for (const b of [...balloons]) removeBalloon(b);
  wave = makeWave(state.topic, state.diff); waveN++; popped = 0; spawnT = 0.3; renderHUD();
}
onLang(() => { for (const b of balloons) paintBalloon(b, b.wrongT > 0); renderHUD(); });

initUI({
  str: STR,
  title: { ru: 'Шарики-пушка', en: 'Balloon Blast' },
  sub: { ru: 'Сверху цель. Сбивай из пушки только те шарики, которые ей равны', en: 'The target is on top. Fire the cannon only at balloons equal to it' },
  how: {
    ru: ['Наведи прицел мышью и кликни — пушка выстрелит', 'Верный шарик лопается, неверный покажет своё значение', 'Верных шариков несколько — ищи разные записи одного числа', 'Шарики летят медленно, проигрыша нет. Пауза — ⏸ или P'],
    en: ['Aim with the mouse and click — the cannon fires', 'A correct balloon pops, a wrong one shows its value', 'Several balloons are correct — look for different ways to write the same number', 'Balloons rise slowly and you can’t lose. Pause — ⏸ or P'],
  },
  ready: () => loaded >= NEED,
  onStart: () => { waveN = 0; totalOk = 0; totalBad = 0; waveDoneT = 0; hud.root.hidden = false; cross.hidden = false; newWave(); },
  onPause: on => { cross.hidden = on; },
  onMenu: () => { hud.root.hidden = true; cross.hidden = true; for (const b of [...balloons]) removeBalloon(b); wave = null; },
});

// ---------- цикл ----------
const clock = new THREE.Clock();
let time = 0;
function tick() {
  requestAnimationFrame(tick);
  const dt = Math.min(clock.getDelta(), 0.05);
  const live = state.inGame && !state.paused && wave;
  if (live) {
    time += dt; cool -= dt;
    if (waveDoneT > 0) { waveDoneT -= dt; if (waveDoneT <= 0) newWave(); }
    else if ((spawnT -= dt) <= 0) { spawn(); spawnT = { easy: 1.9, medium: 1.6, hard: 1.4 }[wave.diff]; }
    for (const b of [...balloons]) {
      b.scale = Math.min(1, b.scale + dt * 2.5);
      b.g.scale.setScalar(b.scale);
      b.g.position.y += b.vy * dt * (b.wrongT > 0 ? 0.6 : 1);
      b.shake = Math.max(0, b.shake - dt);
      b.g.position.x = b.x0 + Math.sin(time * 0.6 + b.ph) * 0.5 + Math.sin(b.shake * 40) * b.shake * 0.5;
      b.g.rotation.z = Math.sin(time * 0.9 + b.ph) * 0.06;
      if (b.wrongT > 0 && (b.wrongT -= dt) <= 0) paintBalloon(b);
      if (b.g.position.y > 15.5) removeBalloon(b);
    }
    for (const s of [...balls]) {
      s.life -= dt; s.v.y -= 4 * dt; s.m.position.addScaledVector(s.v, dt);
      const tgt = balloons.find(b => !b.dead && b.g.position.distanceTo(s.m.position) < 1.25 && s.v.z < 0);
      if (tgt) hit(tgt, s);
      if (s.life <= 0 || s.m.position.y < 0) { scene.remove(s.m); balls = balls.filter(x => x !== s); }
    }
    // пушка смотрит на прицел
    const dir = aim.clone().sub(cannon.position);
    cannon.rotation.y += (Math.atan2(-dir.x, -dir.z) - cannon.rotation.y) * Math.min(1, dt * 10);
    kick = Math.max(0, kick - dt * 5);
    cannon.position.z = 3 + kick * 0.25;
    updFrag(dt);
  }
  renderer.render(scene, camera);
}
tick();
window.__game = {
  get wave() { return wave; }, get balloons() { return balloons.map(b => ({ ok: b.data.ok, label: b.data.label, pos: b.g.position.clone().project(camera) })); },
  get popped() { return popped; }, get totalOk() { return totalOk; }, get totalBad() { return totalBad; }, get waveN() { return waveN; },
};
