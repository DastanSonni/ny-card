/* ============================================================
   main.js: сцена, камера, свет, снег, скролл, вход, конверт, письмо.
   Конфиг (js/config.js) читается с запасными значениями.
   ============================================================ */
(function () {
'use strict';
const T = THREE, TAU = Math.PI * 2, $ = id => document.getElementById(id);
const CFG = (typeof CONFIG !== 'undefined') ? CONFIG : {};
const NAME = CFG.name || (CFG.letter && /Фатима/.test(CFG.letter.title || '') ? 'Фатима' : 'Фатима');
const YEAR = CFG.year || '2027';
const STORIES = (CFG.stories || ['…']).map(s => typeof s === 'string' ? { text: s } : s);
const LETTER = CFG.letter || { title: '', text: [], sign: '' };
const REACT = CFG.reactive !== false;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V = (x, y, z) => new T.Vector3(x, y, z);
let _s = 99; const rnd = () => { _s = (_s * 1664525 + 1013904223) >>> 0; return _s / 4294967296; };
const R = (a, b) => a + (b - a) * rnd();
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const sstep = x => { x = cl(x, 0, 1); return x * x * (3 - 2 * x); };
const ease = x => 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2);
const on = () => document.body.classList.contains('on');

/* год и имя в разметке */
(function () { const y = document.querySelector('#end .yr'); if (y) y.textContent = YEAR; })();

/* ---------- рендерер ---------- */
const probe = document.createElement('canvas');
if (!(probe.getContext('webgl') || probe.getContext('experimental-webgl'))) {
  const e = $('err'); if (e) e.textContent = 'Браузер не тянет 3D. Открой ссылку в Chrome или Safari.';
  return;
}
const small = Math.min(innerWidth, innerHeight) < 700;
const rd = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!navigator.webdriver });
const PRMAX = navigator.webdriver ? 1 : Math.min(devicePixelRatio || 1, small ? 1.75 : 2);
let pr = PRMAX;
rd.setPixelRatio(pr);
rd.outputEncoding = T.sRGBEncoding; rd.toneMapping = T.ACESFilmicToneMapping; rd.toneMappingExposure = .82;
rd.shadowMap.enabled = true; rd.shadowMap.type = T.PCFSoftShadowMap;
document.body.appendChild(rd.domElement);
const scene = new T.Scene();
scene.background = new T.Color(0x070a10);
scene.fog = new T.FogExp2(0x0a0e16, .016);
const cam = new T.PerspectiveCamera(34, 1, .1, 200);

/* ---------- карта окружения: процедурная софтбокс-студия ---------- */
function makeEnv() {
  const pm = new T.PMREMGenerator(rd), es = new T.Scene();
  const sg = new T.SphereGeometry(50, 32, 16), pa = sg.attributes.position, ca = [];
  for (let i = 0; i < pa.count; i++) { const h = pa.getY(i) / 50, k = cl((h + .3) / 1.2, 0, 1); ca.push(.02 + .08 * k, .025 + .10 * k, .04 + .14 * k); }
  sg.setAttribute('color', new T.Float32BufferAttribute(ca, 3));
  es.add(new T.Mesh(sg, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
  const panel = (w, h, pos, col, i) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(col).multiplyScalar(i), side: T.DoubleSide })); m.position.copy(pos); m.lookAt(0, 0, 0); es.add(m); };
  panel(14, 10, V(8, 12, 10), 0xffd9b0, 7); panel(10, 14, V(-14, 4, -6), 0x8fd6ff, 4); panel(18, 3, V(0, 6, -16), 0xffffff, 3); panel(8, 8, V(-8, -2, 14), 0xffb0c0, 1.5);
  const t = pm.fromScene(es, .02).texture; pm.dispose(); return t;
}
scene.environment = makeEnv();

/* ---------- свет ---------- */
const hemi = new T.HemisphereLight(0xaab8d8, 0x120c10, .38); scene.add(hemi);
const key = new T.DirectionalLight(0xffdcb4, 1.5); key.position.set(4, 10, 7); key.castShadow = true;
key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); key.shadow.bias = -.0006; key.shadow.normalBias = .03;
Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 40 }); scene.add(key);
const rim = new T.DirectionalLight(0x74d8cf, .9); rim.position.set(-6, 3, -5); scene.add(rim);
const AIM = V(0, -.6, 0), SI = [2.0, 1.4, 1.3];
const spots = [0xfff0d8, 0xff8fb0, 0x7fb6ff].map(c => {
  const s = new T.SpotLight(c, 0, 0, .34, .85, 1); s.position.set(0, 12, 12); s.target.position.copy(AIM); scene.add(s, s.target); return s;
});
spots[0].castShadow = true; spots[0].shadow.mapSize.set(1024, 1024); spots[0].shadow.bias = -.0006; spots[0].shadow.normalBias = .03;
const DN = V(0, -1, 0), _d = V(0, 0, 0);
const beams = spots.map(s => {
  const L = 22, mt = new T.ShaderMaterial({
    uniforms: { c: { value: s.color.clone() }, o: { value: 0 } }, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false,
    vertexShader: 'varying vec3 vN;varying float vT;void main(){vN=normalize(normalMatrix*normal);vT=clamp(-position.y/22.,0.,1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 c;uniform float o;varying vec3 vN;varying float vT;void main(){float a=pow(abs(vN.z),2.5)*smoothstep(0.,.12,vT)*(1.-vT*.7)*o;gl_FragColor=vec4(c*a,a);}'
  });
  const bm = new T.Mesh(new T.ConeGeometry(3.2, L, 40, 1, true).translate(0, -L / 2, 0), mt); bm.frustumCulled = false; scene.add(bm); return bm;
});
const focusL = new T.PointLight(0xffe2b8, 0, 9, 2); scene.add(focusL);
const bowL = new T.PointLight(0xffd9a0, 0, 8, 2); bowL.position.set(0, -2.4, 3.8); scene.add(bowL);

/* ---------- сцена: подиум, кольцо, пол ---------- */
const stage = new T.Mesh(new T.CylinderGeometry(3.5, 3.8, .35, 72), new T.MeshStandardMaterial({ color: 0x10151c, roughness: .35, metalness: .4, envMapIntensity: .3 }));
stage.position.y = -4.6; stage.castShadow = stage.receiveShadow = true; scene.add(stage);
const glow = new T.Mesh(new T.TorusGeometry(3.4, .035, 12, 120), new T.MeshBasicMaterial({ color: 0xffd7a0, fog: false }));
glow.rotation.x = Math.PI / 2; glow.position.y = -4.42; scene.add(glow);
const glowD = new T.Mesh(new T.CircleGeometry(4.4, 64), new T.MeshBasicMaterial({
  map: (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 20, 64, 64, 64); g.addColorStop(0, 'rgba(255,200,140,.5)'); g.addColorStop(1, 'rgba(255,200,140,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })(),
  transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
glowD.rotation.x = -Math.PI / 2; glowD.position.y = -4.4; scene.add(glowD);
const floor = new T.Mesh(new T.CircleGeometry(60, 64), new T.MeshStandardMaterial({ color: 0x020306, roughness: .9, metalness: 0, envMapIntensity: .08 }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -4.8; floor.receiveShadow = true; scene.add(floor);

/* ---------- букет ---------- */
const B = Bouquet.build({ small });
const bq = new T.Group(); bq.add(B.group); scene.add(bq);
const heads = B.heads;

/* ---------- частицы ---------- */
const sprite = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
const snow = [[1000, .16, .85, .45], [380, .34, .6, .7], [80, .7, .3, 1]].map(([n, sz, op, v]) => {
  const pos = new Float32Array(n * 3), ph = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = R(-18, 18); pos[i * 3 + 1] = R(-8, 12); pos[i * 3 + 2] = R(-14, 32); ph[i] = R(0, TAU); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3));
  const pt = new T.Points(g, new T.PointsMaterial({ size: sz, map: sprite, color: 0xe6eeff, transparent: true, opacity: op, depthWrite: false, fog: false }));
  pt.frustumCulled = false; scene.add(pt); return { g, n, ph, v };
});
const dust = (() => {
  const n = 140, pos = new Float32Array(n * 3), ph = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = R(-5, 5); pos[i * 3 + 1] = R(-4.5, 4); pos[i * 3 + 2] = R(-5, 6); ph[i] = R(0, TAU); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3));
  const pt = new T.Points(g, new T.PointsMaterial({ size: .09, map: sprite, color: 0xffd9a0, transparent: true, opacity: .8, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
  pt.frustumCulled = false; scene.add(pt); return { g, n, ph };
})();
const NP = 46, petals = new T.InstancedMesh(new T.CircleGeometry(.085, 10).scale(1, 1.4, 1),
  new T.MeshStandardMaterial({ color: 0xc9683f, roughness: .7, side: T.DoubleSide, transparent: true, opacity: .95 }), NP);
petals.frustumCulled = false; scene.add(petals);
const PD = Array.from({ length: NP }, () => ({ x: R(-6, 6), y: R(-4, 9), z: R(-4, 7), rx: R(0, TAU), ry: R(0, TAU), sp: R(.25, .55), ph: R(0, TAU), s: R(.8, 1.4) }));
const _pm = new T.Matrix4(), _pq = new T.Quaternion(), _pe = new T.Euler(), _pp = V(0, 0, 0), _ps = V(1, 1, 1);

/* ---------- подсказка и фейерверки ---------- */
const hint = $('hint');
const fx = document.createElement('canvas'); fx.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:1'; document.body.appendChild(fx);
const fc = fx.getContext('2d'), FP = [], FR = [], FCOL = ['#ffd27a', '#ff7a93', '#7ae0c3', '#8ab4ff', '#d79bff', '#fff1c9'];
let dpr = 1, nextF = 0, FIN = 0;
function fxSize() { dpr = Math.min(devicePixelRatio || 1, 2); fx.width = innerWidth * dpr; fx.height = innerHeight * dpr; }
function launch() { FR.push({ x: R(.15, .85) * fx.width, y: fx.height, vy: -R(520, 700) * dpr, ty: fx.height * R(.16, .42), c: FCOL[Math.floor(rnd() * FCOL.length)] }); }
function burst(x, y, c) { const n = Math.floor(R(50, 76)); for (let i = 0; i < n; i++) { const a = i / n * TAU + R(-.1, .1), s = R(50, 160) * dpr; FP.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, l: 1, d: R(.55, .95), c: rnd() < .25 ? '#ffffff' : c }); } }
function fxStep(dt, t) {
  if (reduce) return;
  if (FIN > .55 && t > nextF && on()) { launch(); nextF = t + R(.8, 1.5); }
  if (!FP.length && !FR.length) { fc.clearRect(0, 0, fx.width, fx.height); return; }
  fc.globalCompositeOperation = 'destination-out'; fc.fillStyle = 'rgba(0,0,0,.2)'; fc.fillRect(0, 0, fx.width, fx.height);
  fc.globalCompositeOperation = 'lighter';
  for (let i = FR.length - 1; i >= 0; i--) { const r = FR[i]; r.y += r.vy * dt; r.vy *= .992; fc.fillStyle = r.c; fc.fillRect(r.x, r.y, 2 * dpr, 6 * dpr); if (r.y <= r.ty) { burst(r.x, r.y, r.c); FR.splice(i, 1); } }
  for (let i = FP.length - 1; i >= 0; i--) { const q = FP[i]; q.vx *= .985; q.vy = q.vy * .985 + 90 * dpr * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.l -= dt / q.d * .55;
    if (q.l <= 0) { FP.splice(i, 1); continue; } fc.globalAlpha = Math.min(1, q.l * 1.4); fc.fillStyle = q.c; fc.fillRect(q.x, q.y, 2.2 * dpr, 2.2 * dpr); }
  fc.globalAlpha = 1;
}

/* ---------- письмо и конверт ---------- */
const env = $('env'), lt = $('letter'); let opened = false;
function showLetter() { lt.classList.add('show'); document.body.style.overflow = 'hidden'; }
function hideLetter() { lt.classList.remove('show'); document.body.style.overflow = ''; }
(function () {
  $('lh').textContent = LETTER.title || ''; $('ls').textContent = LETTER.sign || '';
  (LETTER.text || []).forEach((t, i) => {
    const p = document.createElement('p'); p.textContent = t; p.style.setProperty('--k', i); $('lt').appendChild(p);
    if (i === LETTER.photoAfter && LETTER.photo) { const f = document.createElement('figure'), im = new Image(); im.src = LETTER.photo; im.alt = ''; f.appendChild(im); f.style.setProperty('--k', i + .5); $('lt').appendChild(f); }
  });
})();
function openEnv() {
  if (!env.classList.contains('show')) return;
  if (opened) { showLetter(); return; }
  opened = true; const eb = env.firstElementChild, add = (c, ms) => setTimeout(() => eb.classList.add(c), ms);
  add('untie', 0); add('open', 600); add('flapback', 1000); add('out', 1200);
  [300, 600, 950, 1300].forEach(d => setTimeout(() => { const r = eb.getBoundingClientRect(); burst((r.left + r.width / 2 + R(-60, 60)) * dpr, (r.top + r.height / 2 + R(-40, 40)) * dpr, FCOL[Math.floor(rnd() * FCOL.length)]); }, d));
  setTimeout(showLetter, 2400);
}
env.addEventListener('click', openEnv);
env.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openEnv(); } });
$('lx').addEventListener('click', hideLetter); lt.addEventListener('click', e => { if (e.target === lt) hideLetter(); });
addEventListener('keydown', e => { if (e.key === 'Escape') hideLetter(); });

/* ---------- какой цветок смотрит в камеру на каждой истории ---------- */
const S = STORIES.length, A = [], RX = [], FH = [];
(function () {
  const used = new Set();
  STORIES.forEach((_, k) => {
    const want = -k * TAU / S, target = k * TAU / S;
    let bi = -1, bd = 9;
    const free = heads.some((h, i) => !used.has(i) && 'RMHA'.includes(h.type) && h.pol >= .4);
    if (!free) used.clear(); /* историй больше, чем цветов: идём по второму кругу */
    heads.forEach((h, i) => {
      if (used.has(i) || !'RMHA'.includes(h.type) || h.pol < .4) return;
      let d = ((h.az - target) % TAU + TAU) % TAU; if (d > Math.PI) d -= TAU;
      const sc = Math.abs(d) + (h.type === 'H' ? .15 : 0);
      if (sc < bd) { bd = sc; bi = i; }
    });
    used.add(bi); FH.push(heads[bi]);
    let d = ((-heads[bi].az - want) % TAU + TAU) % TAU; if (d > Math.PI) d -= TAU;
    A.push(want + d); RX.push(cl((Math.PI / 2 - heads[bi].pol - .25) * .7, 0, .55));
  });
})();
const FINAL_Y = (() => { const a = A[S - 1]; let f = Math.floor(a / TAU) * TAU; if (a - f < .6) f -= TAU; return f; })();

/* ---------- скролл ---------- */
/* длина прокрутки в vh: подход к букету, по шагу на историю, финал */
const L1 = 150, L2 = Math.max(1, S - 1) * 76, L3 = 72, LT = L1 + L2 + L3;
$('spacer').style.height = (LT + 100) + 'vh';
let rx = .12, ry = 0, tx = .12, ty = 0, zoom = 2, ch = 4.8, cy = -1, pa = 0, T0 = 1e9, cur = -1, pS = 0, uS = 0;
const dots = $('dots');
for (let i = 0; i < S; i++) { const d = document.createElement('i'); dots.appendChild(d); }
function scrollStep(t, dt) {
  const m = document.documentElement.scrollHeight - innerHeight, pt = m > 0 ? cl(scrollY / m, 0, 1) : 0;
  pS += (pt - pS) * (1 - Math.exp(-dt * (reduce ? 60 : 7)));
  const p = pS;
  pa = cl(p * LT / L1, 0, 1); const ap = sstep(pa), ps = cl((p * LT - L1) / L2, 0, 1), u = ps * (S - 1), i = Math.min(Math.floor(u), Math.max(0, S - 2)), f = u - i;
  const s = sstep((f - .25) / .5), fin = cl((p * LT - L1 - L2) / L3, 0, 1), fs = sstep(fin);
  uS = u; FIN = fin;
  const a0 = A[i], a1 = A[Math.min(i + 1, S - 1)], r0 = RX[i], r1 = RX[Math.min(i + 1, S - 1)];
  ty = a0 + (a1 - a0) * s + Math.sin(t * .4) * .5 * (1 - ap);
  tx = r0 + (r1 - r0) * s;
  ty = ty * (1 - fs) + FINAL_Y * fs; tx = tx * (1 - fs) + .05 * fs;
  const asp = cam.aspect, base = Math.max(13.2, 12.4 / asp);
  zoom = base * (2 - 1.22 * ap + .92 * fs);
  ch = 4.8 - 3 * ap + .5 * fs; cy = -1 + .8 * ap - 1.5 * fs;
  const ri = Math.round(u);
  if (ri !== cur) { cur = ri; typeStory(STORIES[ri]); }
  const show = Math.abs(u - ri) < .25 && fin < .05 && pa > .98 && on();
  $('story').style.opacity = show ? 1 : 0;
  dots.style.opacity = (pa > .98 && fin < .05 && on()) ? 1 : 0;
  [...dots.children].forEach((d, k) => d.classList.toggle('a', k === ri));
  $('end').classList.toggle('show', fin > .3);
  env.classList.toggle('show', fin > .6 && on());
}
let tyTimer = 0;
const stText = document.createElement('span'), stPics = STORIES.map(s => {
  if (!s.photo) return null;
  const im = new Image(); im.src = s.photo; im.alt = ''; im.hidden = true; $('story').appendChild(im); return im;
});
$('story').appendChild(stText);
function typeStory(st) {
  const txt = st.text || '', el = stText; clearInterval(tyTimer); el.textContent = ''; let i = 0;
  stPics.forEach((im, k) => { if (im) im.hidden = STORIES[k] !== st; });
  if (reduce) { el.textContent = txt; return; }
  tyTimer = setInterval(() => { el.textContent = txt.slice(0, ++i) + (i < txt.length ? '▌' : ''); if (i >= txt.length) clearInterval(tyTimer); }, 24);
}

/* ---------- музыка и реакция света ---------- */
const bgm = $('bgm'), snd = $('snd'); let want = false, vt = 0, an = null, ctx = null, gainNode = null, freq = null;
if (!CFG.audio) snd.style.display = 'none';
function setupAnalyser() {
  if (!REACT || an || !/^https?:$/.test(location.protocol)) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext; ctx = new AC();
    const src = ctx.createMediaElementSource(bgm); gainNode = ctx.createGain(); an = ctx.createAnalyser(); an.fftSize = 256; an.smoothingTimeConstant = .8;
    src.connect(an); an.connect(gainNode); gainNode.connect(ctx.destination); freq = new Uint8Array(an.frequencyBinCount);
  } catch (e) { an = null; }
}
function vol(v) { if (gainNode) gainNode.gain.value = v; else bgm.volume = v; }
function ramp() { clearInterval(vt); let v = 0; vol(0); vt = setInterval(() => { v = Math.min(.7, v + .03); vol(v); if (v >= .7) clearInterval(vt); }, 120); }
function musicOn() { want = true; snd.classList.remove('off'); setupAnalyser(); if (ctx && ctx.state === 'suspended') ctx.resume(); vol(0); bgm.play().then(ramp).catch(() => { want = false; snd.classList.add('off'); }); }
function musicOff() { want = false; clearInterval(vt); bgm.pause(); snd.classList.add('off'); }
snd.addEventListener('click', () => want ? musicOff() : musicOn());
document.addEventListener('visibilitychange', () => { if (!CFG.audio || !on()) return; if (document.hidden) bgm.pause(); else if (want) bgm.play().catch(() => {}); });
let energy = 0;
function readEnergy(t) {
  let e;
  if (an && want && !bgm.paused) { an.getByteFrequencyData(freq); let s = 0; for (let i = 1; i < 10; i++) s += freq[i]; e = s / 9 / 255; if (e < .02) e = .3 + .1 * Math.sin(t * 2); }
  else e = .3 + .12 * Math.sin(t * 1.6);
  energy += (e - energy) * .15; return energy;
}

/* ---------- вход ---------- */
function startScene() { document.body.classList.add('on'); T0 = clk.elapsedTime; scrollTo(0, 0); if (CFG.audio) { bgm.src = CFG.audio; musicOn(); } }
function boot() {
  const login = document.querySelector('.login'), ttl = document.querySelector('.ttl'), scr = document.querySelector('.screen');
  login.style.display = 'none'; ttl.style.display = 'none';
  const b = document.createElement('div'); b.className = 'boot'; scr.appendChild(b);
  const lines = ['> ЛОГИН ПРИНЯТ', '> ДОСТУП РАЗРЕШЁН', '> ЗДРАВСТВУЙ, ' + NAME.toUpperCase(), '> ЗАГРУЗКА ПОДАРКА'];
  let k = 0;
  const next = () => {
    if (k < lines.length) { const d = document.createElement('div'); d.textContent = lines[k++]; b.appendChild(d); setTimeout(next, 420); return; }
    const bar = document.createElement('div'); b.appendChild(bar); let n = 0;
    const iv = setInterval(() => { n++; bar.textContent = '[' + '#'.repeat(n) + '.'.repeat(16 - n) + '] ' + Math.round(n / 16 * 100) + '%'; if (n >= 16) { clearInterval(iv); scr.classList.add('pwroff'); setTimeout(() => { $('gate').classList.add('off'); startScene(); }, 650); } }, 70);
  };
  next();
}
function enter() {
  if ($('u').value.trim().toLowerCase() === (CFG.login || 'love') && $('pw').value.trim() === (CFG.password || '2026')) {
    if (ctx0) try { ctx0.resume(); } catch (e) {} boot();
  } else { $('err').textContent = 'не то. подумай ещё'; document.querySelectorAll('.login label').forEach(e => { e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake'); }); }
}
const ctx0 = null;
$('go').onclick = enter; ['u', 'pw'].forEach(id => $(id).addEventListener('keydown', e => { if (e.key === 'Enter') enter(); }));

function size() { rd.setSize(innerWidth, innerHeight); fxSize(); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
addEventListener('resize', size); size();

/* прогрев шейдеров пока человек вводит логин */
try { rd.compile(scene, cam); } catch (e) {}

/* ---------- главный цикл ---------- */
const clk = new T.Clock(); let frames = 0, slow = 0;
const _wp = V(0, 0, 0);
function frame() {
  const dt = Math.min(clk.getDelta(), .05), t = clk.elapsedTime, since = t - T0, rise = reduce ? 1 : cl(since / 2.8, 0, 1);
  scrollStep(t, dt); rx += (tx - rx) * (1 - Math.exp(-dt * 5)); ry += (ty - ry) * (1 - Math.exp(-dt * 5));
  const en = readEnergy(t), a = cam.aspect;
  cam.position.set(Math.sin(pa * Math.PI) * 2.2 * Math.min(1, a), ch, zoom); cam.lookAt(0, cy, 0);
  bq.rotation.set(rx + Math.sin(t * .7) * .01, ry, Math.sin(t * .5) * .012);
  bq.position.y = .35 + Math.sin(t * 1.1) * .15 - 1.6 * (1 - ease(rise));
  spots.forEach((s, i) => {
    const an2 = t * .35 + i * 2.09, r = 11 + i * 1.5;
    s.position.set(Math.cos(an2) * r, 11 + Math.sin(t * .5 + i) * 1.5, Math.sin(an2) * r);
    s.intensity = SI[i] * cl((since - .4 - .6 * i) / 1.2, 0, 1) * (.8 + .5 * en) * (.9 + .1 * Math.sin(t * 1.3 + i * 2));
    const b = beams[i]; b.position.copy(s.position); _d.copy(AIM).sub(s.position).normalize(); b.quaternion.setFromUnitVectors(DN, _d);
    b.material.uniforms.o.value = (.32 + .25 * en) * cl(since / 2, 0, 1) * cl((cam.position.distanceTo(s.position) - 9) / 8, 0, 1) * (1 - pa * .9);
  });
  glow.material.color.setHSL(.09, .9, .55 + .2 * en); glowD.material.opacity = .6 + .5 * en;
  /* свет на выбранном цветке */
  const ri = cl(Math.round(uS), 0, S - 1), fh = FH[ri];
  if (fh && pa > .9 && FIN < .05) { fh.obj.getWorldPosition(_wp); focusL.position.set(_wp.x * .6, _wp.y + 1.2, _wp.z + 3.8); focusL.intensity += (2.4 - focusL.intensity) * .08; }
  else focusL.intensity += (0 - focusL.intensity) * .1;
  bowL.intensity = 2.2 * sstep(FIN);
  if (hint) hint.style.opacity = (on() && since > 3.5 && pa < .05) ? .45 + .45 * Math.sin(t * 3) : 0;
  /* цветы раскрываются по спирали */
  if (!reduce) heads.forEach((h, i) => h.obj.scale.setScalar(h.s * Math.max(.001, ease(cl((since - .5 - i * .06) / 1.5, 0, 1)))));
  /* снег, пыль и лепестки */
  if (!reduce) {
    snow.forEach(L => { const p = L.g.attributes.position; for (let i = 0; i < L.n; i++) { let y = p.getY(i) - dt * L.v; if (y < -8) y = 12; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t * .6 + L.ph[i]) * dt * .35); } p.needsUpdate = true; });
    const dp = dust.g.attributes.position; for (let i = 0; i < dust.n; i++) { let y = dp.getY(i) + dt * .12; if (y > 4.5) y = -4.5; dp.setY(i, y); dp.setX(i, dp.getX(i) + Math.sin(t * .5 + dust.ph[i]) * dt * .15); } dp.needsUpdate = true;
    PD.forEach((q, i) => { q.y -= dt * q.sp; if (q.y < -4.4) { q.y = 9; q.x = R(-6, 6); q.z = R(-4, 7); } q.rx += dt * 1.2; q.ry += dt * .8;
      _pp.set(q.x + Math.sin(t * .7 + q.ph) * .6, q.y, q.z); _pe.set(q.rx, q.ry, 0); _pq.setFromEuler(_pe); _ps.setScalar(q.s); petals.setMatrixAt(i, _pm.compose(_pp, _pq, _ps)); });
    petals.instanceMatrix.needsUpdate = true;
  }
  fxStep(dt, t);
  rd.render(scene, cam);
  /* адаптивное разрешение: если кадры тяжёлые, снижаем */
  if (!navigator.webdriver && ++frames > 40 && on()) { if (dt > .034) slow++; else slow = Math.max(0, slow - 1); if (slow > 25 && pr > 1) { pr = Math.max(1, pr - .25); rd.setPixelRatio(pr); size(); slow = 0; } }
  window.__frames = (window.__frames || 0) + 1;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* отладка и скриншот-тесты */
window.__card = {
  force() { $('gate').classList.add('off'); document.body.classList.add('on'); T0 = clk.elapsedTime - 20; },
  jump(p) { const m = document.documentElement.scrollHeight - innerHeight; scrollTo(0, m * p); pS = p; },
  state() { return { p: pS, u: uS, ry, rx, fin: FIN, frames: window.__frames }; }
};
})();
