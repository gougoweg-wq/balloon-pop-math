import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { initUI, state, t, fmt, sfx, toast, textCanvas, onLang, shake, hitstop, stepFx, popText, qualityGuard, roundEnd } from './common.js';
import { makeWave, makeBalloon, ofWord } from './gen.js';

const GAME = 'balloon-pop-math';
const WAVES = 3; // волн в раунде
const STR = {
  ru: {
    popEq: 'Сбей всё, что равно', popFrac: 'Сбей дроби, равные', popX: 'Сбей уравнения, где',
    wave: 'Волна {n} из {m}', waveDone: 'Волна {n}!', stats: 'Очки <b>{s}</b> · точность {p}%', combo: 'Комбо ×{n}',
  },
  en: {
    popEq: 'Pop everything equal to', popFrac: 'Pop fractions equal to', popX: 'Pop equations where',
    wave: 'Wave {n} of {m}', waveDone: 'Wave {n}!', stats: 'Score <b>{s}</b> · accuracy {p}%', combo: 'Combo ×{n}',
  },
};
const BODY = 'Rubik, system-ui, sans-serif';

// ---------- сцена ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xdbe4ec, 60, 300);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 400);
const CAM = new THREE.Vector3(0, 3.4, 11);
camera.position.copy(CAM); camera.lookAt(0, 4.4, -8);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
const sun = new THREE.DirectionalLight(0xfff1dc, 2.2); sun.position.set(-8, 14, 8); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
scene.add(sun, new THREE.HemisphereLight(0xd6e8ff, 0x6b5a3c, 0.8));
const quality = qualityGuard(renderer, () => { sun.castShadow = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); });

let loaded = 0; const NEED = 4;
const done = () => { loaded++; };
const texL = new THREE.TextureLoader();
texL.load('assets/sky.jpg', tx => { tx.mapping = THREE.EquirectangularReflectionMapping; tx.colorSpace = THREE.SRGBColorSpace; scene.background = tx; scene.environment = tx; scene.environmentIntensity = 0.7; done(); });
const gm = texL.load('assets/grass.jpg', done);
gm.colorSpace = THREE.SRGBColorSpace; gm.wrapS = gm.wrapT = THREE.RepeatWrapping; gm.repeat.set(60, 60); gm.anisotropy = 4;
Promise.all([document.fonts.load(`700 40px ${BODY}`, 'от 0123456789+−×÷=x%/'), document.fonts.load(`700 40px ${BODY}`, 'of')]).then(done, done);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ map: gm, roughness: 1, color: 0xb9cf98 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

// ярмарочный тир: полосатый задник, столбы, гирлянда флажков, прилавок
const RED = '#c8312b', CREAM = '#f4ead5', NAVY = '#1c2340', MUST = '#e9b43c';
function stripes(w, h, n, scallop = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  const sw = w / n;
  for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? CREAM : RED; g.fillRect(i * sw, 0, sw + 1, h); }
  if (scallop) { g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) { g.beginPath(); g.arc(i * sw + sw / 2, h + sw * 0.15, sw * 0.5, Math.PI, 0); g.fill(); } }
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; return tx;
}
{
  const back = new THREE.Mesh(new THREE.PlaneGeometry(64, 7), new THREE.MeshStandardMaterial({ map: stripes(1024, 128, 32), roughness: 0.9, side: THREE.DoubleSide }));
  back.position.set(0, 3.5, -26); back.receiveShadow = true; scene.add(back);
  const val = new THREE.Mesh(new THREE.PlaneGeometry(64, 2), new THREE.MeshStandardMaterial({ map: stripes(1024, 64, 32, true), transparent: true, alphaTest: 0.5, roughness: 0.9, side: THREE.DoubleSide }));
  val.position.set(0, 7.9, -25.9); scene.add(val);
  const poleTx = stripes(64, 256, 8); poleTx.wrapS = THREE.RepeatWrapping; poleTx.rotation = Math.PI / 4;
  const poleMat = new THREE.MeshStandardMaterial({ map: poleTx, roughness: 0.6 });
  for (const x of [-12, 12]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 11, 16), poleMat); p.position.set(x, 5.5, -6); p.castShadow = true; scene.add(p);
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), new THREE.MeshStandardMaterial({ color: MUST, metalness: 0.6, roughness: 0.3 })); k.position.set(x, 11.2, -6); scene.add(k);
  }
  // флажки по провисающей верёвке
  const N = 26, flag = new THREE.BufferGeometry();
  flag.setAttribute('position', new THREE.Float32BufferAttribute([-0.38, 0, 0, 0.38, 0, 0, 0, -0.85, 0], 3)); flag.computeVertexNormals();
  const flags = new THREE.InstancedMesh(flag, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), N);
  const dmy = new THREE.Object3D(), col = new THREE.Color(), cols = [RED, CREAM, MUST, NAVY];
  const ropePts = [];
  for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N, x = -12 + 24 * u, y = 10.4 - Math.sin(u * Math.PI) * 2.2;
    dmy.position.set(x, y, -6); dmy.rotation.set(0, 0, 0); dmy.updateMatrix(); flags.setMatrixAt(i, dmy.matrix); flags.setColorAt(i, col.set(cols[i % 4]));
  }
  for (let i = 0; i <= 40; i++) { const u = i / 40; ropePts.push(new THREE.Vector3(-12 + 24 * u, 10.4 - Math.sin(u * Math.PI) * 2.2, -6)); }
  scene.add(flags, new THREE.Line(new THREE.BufferGeometry().setFromPoints(ropePts), new THREE.LineBasicMaterial({ color: 0x3a3226 })));
  // прилавок
  const counter = new THREE.Mesh(new THREE.BoxGeometry(18, 1.0, 1.2), [
    new THREE.MeshStandardMaterial({ color: 0x8e1f1a }), new THREE.MeshStandardMaterial({ color: 0x8e1f1a }),
    new THREE.MeshStandardMaterial({ color: 0x6d4a2a, roughness: 0.7 }), new THREE.MeshStandardMaterial({ color: 0x8e1f1a }),
    new THREE.MeshStandardMaterial({ map: stripes(1024, 64, 24), roughness: 0.8 }), new THREE.MeshStandardMaterial({ color: 0x8e1f1a }),
  ]);
  counter.position.set(0, 0.5, 6.2); counter.receiveShadow = true; scene.add(counter);
}

// пушка (Poly Haven, CC0), сжата meshopt + webp
const cannon = new THREE.Group(); cannon.position.set(0, 0, 3); scene.add(cannon);
const muzzle = new THREE.Object3D(); cannon.add(muzzle);
new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load('assets/cannon.glb', g => {
  const m = g.scene;
  m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } if (o.name.startsWith('cannon_01_ball')) o.visible = false; });
  const box = new THREE.Box3().setFromObject(m), sz = box.getSize(new THREE.Vector3());
  const s = 2.6 / Math.max(sz.x, sz.z); m.scale.setScalar(s);
  const b2 = new THREE.Box3().setFromObject(m), c = b2.getCenter(new THREE.Vector3());
  m.position.set(-c.x, -b2.min.y, -c.z);
  const holder = new THREE.Group(); holder.add(m);
  holder.rotation.y = sz.x > sz.z ? Math.PI / 2 : Math.PI;
  cannon.add(holder);
  muzzle.position.set(0, (b2.max.y - b2.min.y) * 0.75, -1.4);
  done();
});

// ---------- шарики ----------
const COLORS = [0xc8312b, 0x2b5fb8, 0xe9b43c, 0x2f8a4e, 0x7a4fa0, 0xe0702a, 0xd94f86, 0x1b9aaa];
const balloonGeo = new THREE.SphereGeometry(1.1, 32, 24);
const knotGeo = new THREE.ConeGeometry(0.16, 0.25, 12);
const strGeo = new THREE.CylinderGeometry(0.012, 0.012, 2.2, 4);
const strMat = new THREE.MeshBasicMaterial({ color: 0xf0f0f0 });
const mats = COLORS.map(c => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.4 }));
let balloons = [], balls = [], wave = null, waveN = 0, popped = 0, totalOk = 0, totalBad = 0, spawnT = 0, waveDoneT = 0, score = 0, combo = 0;

function labelTex(text, bg, fg) {
  const c = textCanvas(text, { w: 640, h: 200, bg, fg, stroke: null, size: 116, radius: 14, border: NAVY, font: BODY, weight: 700 });
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  return tx;
}
const showLabel = b => b.data.label.replace('{of}', ofWord(state.lang));
function paintBalloon(b, wrong = false) {
  const val = wave.topic === 'eq' ? 'x = ' + b.data.valueLabel : b.data.valueLabel;
  const txt = wrong ? `${showLabel(b)} → ${val} ≠ ${wave.topic === 'eq' ? wave.goalLabel.replace('x = ', '') : wave.goalLabel}` : showLabel(b);
  b.label.material.map?.dispose();
  b.label.material.map = labelTex(txt, wrong ? '#ffe3df' : '#fff9ec', wrong ? '#8e1f1a' : NAVY);
  b.label.material.needsUpdate = true;
  const w = Math.min(7.5, 2.2 + txt.length * 0.3);
  b.label.scale.set(w, w * 200 / 640, 1);
}
function spawn() {
  // разгон по волнам: первая спокойнее, последняя плотнее и быстрее
  const ramp = waveN <= 1 ? 0.85 : waveN >= WAVES ? 1.12 : 1;
  const max = { easy: 5, medium: 6, hard: 7 }[wave.diff] + (waveN <= 1 ? -1 : waveN >= WAVES ? 1 : 0);
  if (balloons.length >= max) return;
  const okOnScreen = balloons.filter(b => b.data.ok && !b.dead).length;
  const ok = okOnScreen === 0 ? true : Math.random() < 0.45;
  let data = null;
  for (let i = 0; i < 6 && !data; i++) { const d = makeBalloon(wave, ok); if (!balloons.some(b => b.data.label === d.label)) data = d; }
  if (!data) return;
  const g = new THREE.Group();
  const mat = mats[Math.floor(Math.random() * mats.length)];
  const ball = new THREE.Mesh(balloonGeo, mat); ball.scale.y = 1.15; ball.castShadow = true; g.add(ball);
  const knot = new THREE.Mesh(knotGeo, mat); knot.position.y = -1.32; knot.rotation.x = Math.PI; g.add(knot);
  const str = new THREE.Mesh(strGeo, strMat); str.position.y = -2.45; g.add(str);
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false }));
  label.position.set(0, 0, 1.25); label.renderOrder = 3; g.add(label);
  // свободная колонка, чтобы надписи не налезали
  const xs = [-10, -7, -4, -1, 2, 5, 8, 11].map(x => x - 0.5).filter(x => !balloons.some(b => (Math.abs(b.x0 - x) < 2.5 && b.g.position.y < 7) || (Math.abs(b.x0 - x) < 5 && b.g.position.y < 3.6)));
  if (!xs.length) return;
  const x0 = xs[Math.floor(Math.random() * xs.length)];
  const b = { g, ball, label, data, x0, z: -8 - Math.random() * 4, ph: Math.random() * 6, vy: { easy: 0.7, medium: 0.85, hard: 1.0 }[wave.diff] * ramp * (0.85 + Math.random() * 0.3), shake: 0, wrongT: 0, dead: false, scale: 0 };
  g.position.set(x0, 1.2, b.z);
  paintBalloon(b);
  scene.add(g); balloons.push(b);
}
function removeBalloon(b) { scene.remove(b.g); b.label.material.map?.dispose(); b.label.material.dispose(); balloons = balloons.filter(x => x !== b); if (lock === b) lock = null; }

// осколки при лопании
const FR = 160;
const frag = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.24, 0.24), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.4 }), FR);
frag.frustumCulled = false; scene.add(frag);
const fp = Array.from({ length: FR }, () => ({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), life: 0, r: 0 }));
let fpi = 0, fragLive = false;
const dmy = new THREE.Object3D(), col = new THREE.Color();
function popFx(pos, color, n = 30) {
  for (let i = 0; i < n; i++) {
    const f = fp[fpi = (fpi + 1) % FR];
    f.p.set(pos.x + Math.random() - .5, pos.y + Math.random() - .5, pos.z + Math.random() - .5);
    f.v.set((Math.random() - .5) * 10, (Math.random() - .2) * 9, (Math.random() - .5) * 10); f.life = 1.4; f.r = Math.random() * 6;
    frag.setColorAt(fpi, col.set(color));
  }
  frag.instanceColor.needsUpdate = true; fragLive = true;
}
function updFrag(dt) {
  if (!fragLive) return;
  let any = false;
  for (let i = 0; i < FR; i++) {
    const f = fp[i];
    if (f.life > 0) { any = true; f.life -= dt; f.v.y -= 12 * dt; f.p.addScaledVector(f.v, dt); f.r += dt * 8; } else f.p.y = -50;
    dmy.position.copy(f.p); dmy.rotation.set(f.r, f.r * 1.3, 0); dmy.scale.setScalar(Math.max(0, f.life)); dmy.updateMatrix(); frag.setMatrixAt(i, dmy.matrix);
  }
  frag.instanceMatrix.needsUpdate = true; fragLive = any;
}
frag.setColorAt(0, col.set(0xffffff));

// ---------- стрельба: мышь / касание / клавиатура (← → выбрать шарик, пробел — огонь) ----------
const ballGeo = new THREE.SphereGeometry(0.2, 16, 12), ballMat = new THREE.MeshStandardMaterial({ color: 0x1d1f22, metalness: 0.8, roughness: 0.35 });
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
let cool = 0, lock = null, kick = 0;
const aim = new THREE.Vector3(0, 5, -10);
const cross = document.querySelector('#cross');
const cx = { x: innerWidth / 2, y: innerHeight / 2 };
function aimAt(clientX, clientY) {
  ptr.set(clientX / innerWidth * 2 - 1, -(clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hits = ray.intersectObjects(balloons.filter(b => !b.dead).map(b => b.ball), false);
  if (hits.length) aim.copy(hits[0].point); else ray.ray.at(26, aim);
  cx.x = clientX; cx.y = clientY;
}
renderer.domElement.addEventListener('pointermove', e => { lock = null; cross.classList.remove('lock'); aimAt(e.clientX, e.clientY); });
renderer.domElement.addEventListener('pointerdown', e => {
  if (!state.inGame || state.paused || waveDoneT > 0) return;
  lock = null; cross.classList.remove('lock');
  aimAt(e.clientX, e.clientY); fire();
});
function fire() {
  if (cool > 0) return;
  cool = 0.25;
  const m = new THREE.Mesh(ballGeo, ballMat);
  muzzle.getWorldPosition(m.position);
  const v = aim.clone().sub(m.position).normalize().multiplyScalar(48);
  scene.add(m); balls.push({ m, v, life: 1.2 }); sfx('whoosh');
  kick = 1; shake(0.12);
}
const sv = new THREE.Vector3();
function toScreen(v3) { sv.copy(v3).project(camera); return [(sv.x + 1) / 2 * innerWidth, (1 - sv.y) / 2 * innerHeight]; }
addEventListener('keydown', e => {
  if (!state.inGame || state.paused || !wave) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'a' || e.key === 'd') {
    const list = balloons.filter(b => !b.dead).sort((p, q) => p.g.position.x - q.g.position.x);
    if (!list.length) return;
    let i = lock ? list.indexOf(lock) : -1;
    i = e.key === 'ArrowLeft' || e.key === 'a' ? (i <= 0 ? list.length - 1 : i - 1) : (i + 1) % list.length;
    lock = list[i]; cross.classList.add('lock'); sfx('tick');
  }
  if ((e.key === ' ' || e.key === 'Enter') && !(e.target && e.target.tagName === 'BUTTON')) {
    e.preventDefault();
    if (lock && waveDoneT <= 0) { lock.g.getWorldPosition(aim); fire(); }
  }
});

function hit(b, ball) {
  const [x, y] = toScreen(b.g.position);
  if (b.data.ok) {
    b.dead = true; popped++; totalOk++; combo++;
    const pts = 10 * combo; score += pts;
    popFx(b.g.position, b.ball.material.color); sfx('pop', 1 + Math.min(combo, 8) * 0.06); hitstop(55); shake(0.25);
    popText(x, y, '+' + pts, combo >= 3 ? 'big' : '');
    removeBalloon(b);
    renderHUD(true);
    if (popped >= wave.need) {
      waveDoneT = 2.0; sfx('win');
      for (const o of [...balloons]) { popFx(o.g.position, o.ball.material.color, 10); removeBalloon(o); }
      if (waveN < WAVES) toast(fmt(t('waveDone'), { n: waveN + 1 }), 1600);
    }
  } else {
    totalBad++; combo = 0; b.shake = 0.6; b.wrongT = 3.2; paintBalloon(b, true); sfx('bad'); shake(0.45);
    popText(x, y - 50, '≠', 'bad');
    ball.v.multiplyScalar(-0.3); ball.v.y = 6; renderHUD();
  }
}

// ---------- HUD ----------
const hud = { root: q('#hud'), goal: q('#goal'), prog: q('#prog'), stats: q('#stats'), combo: q('#combo') };
function q(s) { return document.querySelector(s); }
function renderHUD(bump = false) {
  if (!wave) return;
  const lead = wave.topic === 'eq' ? t('popX') : wave.topic === 'frac' ? t('popFrac') : t('popEq');
  hud.goal.innerHTML = `<small>${lead}</small><b>${wave.goalLabel}</b>`;
  hud.prog.innerHTML = `${fmt(t('wave'), { n: waveN, m: WAVES })}<div class="dots">${Array.from({ length: wave.need }, (_, i) => `<i class="${i < popped ? 'on' : ''}"></i>`).join('')}</div>`;
  const shots = totalOk + totalBad;
  hud.stats.innerHTML = fmt(t('stats'), { s: score, p: shots ? Math.round(totalOk / shots * 100) : 100 });
  hud.combo.hidden = combo < 2;
  hud.combo.textContent = fmt(t('combo'), { n: combo });
  if (bump && combo >= 2) { hud.combo.classList.remove('bump'); void hud.combo.offsetWidth; hud.combo.classList.add('bump'); }
}
function newWave() {
  for (const b of [...balloons]) removeBalloon(b);
  if (waveN >= WAVES) { // раунд окончен
    const shots = totalOk + totalBad, acc = shots ? totalOk / shots : 1;
    const stars = acc >= 0.9 ? 3 : acc >= 0.7 ? 2 : 1;
    wave = null; cross.hidden = true;
    roundEnd({ correct: totalOk, total: shots, score, stars });
    return;
  }
  wave = makeWave(state.topic, state.diff); waveN++; popped = 0; spawnT = 0.3; renderHUD();
}
onLang(() => { for (const b of balloons) paintBalloon(b, b.wrongT > 0); renderHUD(); });

initUI({
  id: GAME,
  str: STR,
  kicker: { ru: 'Ярмарочный тир', en: 'Fairground shooting gallery' },
  title: { ru: 'Шарики-пушка', en: 'Balloon Blast' },
  sub: { ru: 'На вывеске — число. Из-за прилавка взлетают шарики с примерами: сбивай только те, что ему равны.', en: 'The sign shows a number. Balloons with sums float up behind the counter: pop only the ones equal to it.' },
  how: {
    ru: ['Наведи прицел и нажми — пушка выстрелит. На клавиатуре: ← → выбрать шарик, пробел — огонь', 'Верный шарик лопается, неверный покажет, чему он равен', 'Подряд без промахов — комбо и больше очков', 'Три волны в раунде, проиграть нельзя. Пауза — P или Esc'],
    en: ['Aim and click — the cannon fires. Keyboard: ← → pick a balloon, space fires', 'A correct balloon pops, a wrong one shows what it equals', 'Hits in a row build a combo for more points', 'Three waves per round and you can’t lose. Pause — P or Esc'],
  },
  resultTitle: { ru: ['Мимо кассы', 'Есть попадания', 'Меткий стрелок', 'Король тира'], en: ['Missed the stall', 'Some hits', 'Sharp shooter', 'King of the stall'] },
  ready: () => loaded >= NEED,
  progress: () => loaded / NEED,
  onStart: () => { waveN = 0; totalOk = 0; totalBad = 0; score = 0; combo = 0; waveDoneT = 0; hud.root.hidden = false; cross.hidden = false; newWave(); },
  onPause: on => { cross.hidden = on; },
  onMenu: () => { hud.root.hidden = true; cross.hidden = true; for (const b of [...balloons]) removeBalloon(b); wave = null; },
});

// ---------- цикл ----------
const clock = new THREE.Clock();
const dir = new THREE.Vector3();
let time = 0;
function tick() {
  requestAnimationFrame(tick);
  const raw = Math.min(clock.getDelta(), 0.1) * (window.__ts || 1);
  quality(raw);
  const live = state.inGame && !state.paused && wave;
  const dt = live ? stepFx(raw, camera, CAM) : 0;
  if (live) {
    time += dt; cool -= dt;
    if (waveDoneT > 0) { waveDoneT -= dt; if (waveDoneT <= 0) newWave(); }
    else if ((spawnT -= dt) <= 0) { spawn(); spawnT = { easy: 1.9, medium: 1.6, hard: 1.4 }[wave.diff]; }
    for (let i = balloons.length - 1; i >= 0; i--) {
      const b = balloons[i];
      b.scale = Math.min(1, b.scale + dt * 2.5);
      b.g.scale.setScalar(b.scale < 1 ? b.scale + Math.sin(b.scale * Math.PI) * 0.25 : 1); // упругое появление
      b.g.position.y += b.vy * dt * (b.wrongT > 0 ? 0.6 : 1);
      b.shake = Math.max(0, b.shake - dt);
      b.g.position.x = b.x0 + Math.sin(time * 0.6 + b.ph) * 0.5 + Math.sin(b.shake * 40) * b.shake * 0.5;
      b.g.rotation.z = Math.sin(time * 0.9 + b.ph) * 0.06;
      if (b.wrongT > 0 && (b.wrongT -= dt) <= 0) paintBalloon(b);
      if (b.g.position.y > 15.5) removeBalloon(b);
    }
    for (let i = balls.length - 1; i >= 0; i--) {
      const s = balls[i];
      s.life -= dt; s.v.y -= 4 * dt; s.m.position.addScaledVector(s.v, dt);
      const tgt = s.v.z < 0 ? balloons.find(b => !b.dead && b.g.position.distanceTo(s.m.position) < 1.25) : null;
      if (tgt) hit(tgt, s);
      if (s.life <= 0 || s.m.position.y < 0) { scene.remove(s.m); balls.splice(i, 1); }
    }
    if (lock) { lock.g.getWorldPosition(aim); const [x, y] = toScreen(aim); cx.x = x; cx.y = y; }
    cross.style.transform = `translate(${cx.x - innerWidth / 2}px,${cx.y - innerHeight / 2}px)`;
    // пушка смотрит на прицел
    dir.copy(aim).sub(cannon.position);
    cannon.rotation.y += (Math.atan2(-dir.x, -dir.z) - cannon.rotation.y) * Math.min(1, dt * 10);
    kick = Math.max(0, kick - dt * 5);
    cannon.position.z = 3 + kick * 0.25;
  }
  updFrag(dt);
  renderer.render(scene, camera);
}
tick();
window.__game = {
  get wave() { return wave; }, get balloons() { return balloons.map(b => ({ ok: b.data.ok, label: b.data.label, pos: b.g.position.clone().project(camera) })); },
  get popped() { return popped; }, get totalOk() { return totalOk; }, get totalBad() { return totalBad; }, get waveN() { return waveN; },
  shootOk() { const b = balloons.find(x => x.data.ok && !x.dead); if (b) { lock = b; b.g.getWorldPosition(aim); cool = 0; fire(); } return !!b; },
  shootBad() { const b = balloons.find(x => !x.data.ok && !x.dead); if (b) { lock = b; b.g.getWorldPosition(aim); cool = 0; fire(); } return !!b; },
};
