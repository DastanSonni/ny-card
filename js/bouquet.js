/* ============================================================
   bouquet.js: процедурный 3D-букет по референсу (Three.js r128).
   Бордовые хризантемы, персиковые садовые розы, зелёная гортензия,
   антуриум, эрингиум, ягоды илекса, обёртка из плёнки и мятой бумаги,
   кремовые ленты с бантом. Всё строится кодом, без внешних моделей.
   ============================================================ */
(function () {
'use strict';
const T = THREE, TAU = Math.PI * 2, GA = 2.399963229728653;

/* ---------- случайность и утилиты ---------- */
let _s = 20261217;
const rnd = () => { _s = (_s + 0x6D2B79F5) | 0; let t = Math.imul(_s ^ (_s >>> 15), 1 | _s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const R = (a, b) => a + (b - a) * rnd();
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const V = (x, y, z) => new T.Vector3(x, y, z);
const UP = V(0, 1, 0);
const C = h => new T.Color(h).convertSRGBToLinear();
const tint = (a, b) => { const k = R(a, b); return new T.Color(k * R(.97, 1.03), k * R(.97, 1.03), k * R(.97, 1.03)); };

function hash2(x, y) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash2(xi, yi), hash2(xi + 1, yi), u), lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), v);
}

/* ---------- текстура мятой бумаги (для bump-карты) ---------- */
function crinkleTexture(size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), img = g.createImageData(size, size), d = img.data;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let n = 0, a = .5, f = 3;
    for (let o = 0; o < 5; o++) { n += a * (1 - Math.abs(2 * vnoise(x / size * f + o * 17.3, y / size * f + o * 31.7) - 1)); a *= .55; f *= 2; }
    const v = cl(Math.round(n * 255 * 1.15), 0, 255), k = (y * size + x) * 4;
    d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.lineCap = 'round';
  for (let i = 0; i < 50; i++) {
    const x0 = rnd() * size, y0 = rnd() * size, a = rnd() * TAU, l = size * R(.2, .6), x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l;
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, 'rgba(255,255,255,' + R(.12, .3) + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.strokeStyle = gr; g.lineWidth = R(1.5, 4.5); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  }
  const tx = new T.CanvasTexture(c);
  tx.wrapS = tx.wrapT = T.MirroredRepeatWrapping; tx.anisotropy = 4; return tx;
}

/* ---------- профили лепестков ---------- */
const roundP = v => v < .5 ? .3 + .7 * Math.sin(v / .5 * 1.5708) : Math.sqrt(Math.max(0, 1 - Math.pow((v - .5) / .5, 2))) * .96 + .04;
const mumP = v => (.5 + .5 * Math.sin(Math.min(1, v * 2.2) * 1.5708)) * Math.pow(Math.max(0, 1 - v), .4);
const leafP = v => Math.pow(Math.sin(Math.PI * Math.pow(v, .75)), .85) * .95 + .02;
const spikeP = v => Math.pow(Math.max(0, 1 - v), .9) * (.35 + .65 * Math.min(1, v * 6));

/* лепесток: поверхность с изгибом, чашей, загнутым краем и градиентом цвета в вершинах */
function petalGeo(o) {
  const nu = o.nu || 6, nv = o.nv || 8, w = o.w, h = o.h, P = [], K = [], I = [];
  const c0 = C(o.c0), c1 = C(o.c1), c2 = C(o.c2 || o.c1), c = new T.Color();
  const bend = o.bend || 0, cup = o.cup || 0, curl = o.curl || 0, ruf = o.ruf || 0, fold = o.fold || 0, ph = o.ph || 0, gp = o.gp || 1.2, edge = o.edge == null ? .5 : o.edge;
  for (let j = 0; j <= nv; j++) {
    const v = j / nv, pw = o.prof(v);
    for (let i = 0; i <= nu; i++) {
      const u = i / nu * 2 - 1, x = u * pw * w, au = Math.abs(u);
      const z = bend * v * v * h - cup * x * x / w + curl * sm(.55, 1, v) * au * au * w * .6
        + ruf * Math.sin(u * 7 + v * 4.5 + ph) * v * v * w * .12 - fold * au * pw * w * .55;
      P.push(x, v * h, z);
      c.copy(c0).lerp(c1, Math.pow(v, gp)).lerp(c2, Math.pow(au, 3) * v * edge).multiplyScalar(.55 + .45 * Math.min(1, v * 2.4));
      K.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, d = a + nu + 1, e = d + 1;
    I.push(a, b, d, b, e, d);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(K, 3));
  g.setIndex(I); return g;
}

function paint(g, col, jit) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const k = jit ? 1 + (rnd() - .5) * jit : 1; a[i * 3] = col.r * k; a[i * 3 + 1] = col.g * k; a[i * 3 + 2] = col.b * k; }
  g.setAttribute('color', new T.BufferAttribute(a, 3)); return g;
}

/* склейка множества частей в один меш (один вызов отрисовки на цветок) */
class Builder {
  constructor() { this.P = []; this.K = []; this.I = []; this.n = 0; }
  add(g, m, tn) {
    const p = g.attributes.position, c = g.attributes.color, ix = g.index, v = new T.Vector3();
    const tr = tn ? tn.r : 1, tg = tn ? tn.g : 1, tb = tn ? tn.b : 1;
    for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).applyMatrix4(m); this.P.push(v.x, v.y, v.z); this.K.push(c.getX(k) * tr, c.getY(k) * tg, c.getZ(k) * tb); }
    if (ix) for (let k = 0; k < ix.count; k++) this.I.push(ix.getX(k) + this.n); else for (let k = 0; k < p.count; k++) this.I.push(k + this.n);
    this.n += p.count;
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.P, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.K, 3));
    g.setIndex(this.I); g.computeVertexNormals(); return g;
  }
  mesh(mat, shadow) { const m = new T.Mesh(this.geometry(), mat); m.castShadow = shadow !== false; m.receiveShadow = true; return m; }
}

const _q = new T.Quaternion(), _e = new T.Euler(), _m = new T.Matrix4(), _p = new T.Vector3(), _sv = new T.Vector3(), ID = new T.Matrix4();
function M(ay, r, y, tilt, roll, s) {
  _e.set(tilt, ay, roll, 'YXZ'); _q.setFromEuler(_e);
  _p.set(Math.sin(ay) * r, y, Math.cos(ay) * r); _sv.set(s, s, s);
  return _m.compose(_p, _q, _sv);
}

/* ---------- материалы ---------- */
let MAT = null;
function materials(small) {
  const bump = crinkleTexture(small ? 384 : 512);
  const std = (o) => new T.MeshStandardMaterial(o);
  const phys = (o) => new T.MeshPhysicalMaterial(o);
  return {
    bump,
    rose: phys({ vertexColors: true, side: T.DoubleSide, roughness: .52, clearcoat: .25, clearcoatRoughness: .55, envMapIntensity: .9 }),
    mum: std({ vertexColors: true, side: T.DoubleSide, roughness: .42, metalness: .05, envMapIntensity: 1.1 }),
    hydra: std({ vertexColors: true, side: T.DoubleSide, roughness: .6, envMapIntensity: .8 }),
    leaf: std({ vertexColors: true, side: T.DoubleSide, roughness: .45, envMapIntensity: .9 }),
    eryn: std({ vertexColors: true, side: T.DoubleSide, roughness: .5, envMapIntensity: 1 }),
    stem: std({ vertexColors: true, roughness: .6, envMapIntensity: .6 }),
    anth: phys({ vertexColors: true, side: T.DoubleSide, roughness: .22, clearcoat: 1, clearcoatRoughness: .18, envMapIntensity: 1.2 }),
    spadix: std({ color: C('#efe3ae'), roughness: .55 }),
    berry: phys({ color: C('#ff6a14'), roughness: .3, clearcoat: .9, clearcoatRoughness: .2, envMapIntensity: 1.1 }),
    tissue: std({ color: C('#f1b393'), roughness: .93, side: T.DoubleSide, bumpMap: bump, bumpScale: .5, envMapIntensity: .5 }),
    tissue2: std({ color: C('#f7c6aa'), roughness: .93, side: T.DoubleSide, bumpMap: bump, bumpScale: .5, envMapIntensity: .5 }),
    red: std({ color: C('#b32a1e'), roughness: .5, side: T.DoubleSide, bumpMap: bump, bumpScale: .5, envMapIntensity: .8 }),
    film: phys({ color: C('#5f1b2d'), roughness: .26, clearcoat: 1, clearcoatRoughness: .16, envMapIntensity: 1.2 }),
    filmIn: std({ color: C('#a82a22'), roughness: .5, side: T.BackSide }),
    rib: phys({ color: C('#ecdcb2'), roughness: .3, metalness: .2, clearcoat: .5, clearcoatRoughness: .3, side: T.DoubleSide, envMapIntensity: 1.2 }),
    grn: phys({ color: C('#5d8a2e'), roughness: .32, metalness: .15, clearcoat: .4, side: T.DoubleSide, envMapIntensity: 1.1 }),
    gld: phys({ color: C('#d4a24a'), roughness: .28, metalness: .8, side: T.DoubleSide, envMapIntensity: 1.3 })
  };
}

/* ---------- цветы ---------- */
function calyx(B, s) {
  const sg = petalGeo({ w: .1, h: .5, prof: spikeP, nu: 2, nv: 5, bend: .35, fold: .6, c0: '#2d5a30', c1: '#7aa65a', gp: 1 });
  for (let i = 0; i < 5; i++) B.add(sg, M(i / 5 * TAU + R(-.2, .2), .05, -.03, 2.15, 0, s || 1), null);
  sg.dispose();
  const rc = paint(new T.SphereGeometry(.16, 10, 8), C('#3f7138'), .2);
  B.add(rc, M(0, 0, -.06, 0, 0, 1), null); rc.dispose();
}

function rose(pal) {
  const B = new Builder(), N = 40;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), ang = i * GA + R(-.05, .05);
    const h = lerp(.3, 1.0, Math.pow(t, .85)), w = lerp(.16, .56, Math.pow(t, .8));
    const tilt = t < .2 ? lerp(.02, .22, t / .2) : t < .55 ? lerp(.22, .72, (t - .2) / .35) : lerp(.72, 1.3, (t - .55) / .45);
    const bend = t < .3 ? lerp(-.55, -.25, t / .3) : lerp(-.25, .6, (t - .3) / .7);
    const g = petalGeo({ w, h, prof: roundP, nu: 12, nv: 10, cup: lerp(1.6, .55, t), bend, curl: t > .5 ? (t - .5) * 1.4 : 0, ruf: t > .45 ? .7 : 0, ph: i, c0: pal[0], c1: pal[1], c2: pal[2], gp: 1.1, edge: .6 });
    B.add(g, M(ang, lerp(.015, .27, Math.pow(t, 1.1)), -.14 * t, tilt, 0, 1), tint(.92, 1.08));
    g.dispose();
  }
  calyx(B, 1);
  const grp = new T.Group(); grp.add(B.mesh(MAT.rose)); return grp;
}

function mum(pal) {
  const B = new Builder(), L = 12;
  for (let k = 0; k < L; k++) {
    const t = k / (L - 1), n = Math.round(9 + k * 3.3);
    const g = petalGeo({ w: lerp(.075, .11, t), h: lerp(.5, 1.0, Math.pow(t, .7)), prof: mumP, nu: 2, nv: 6, cup: 1.2, bend: lerp(-.25, -.9, Math.pow(t, .8)), c0: pal[0], c1: pal[1], c2: pal[2], gp: 1.4, edge: .35 });
    const tilt = lerp(.1, 1.45, Math.pow(t, 1.15)), r = lerp(.02, .3, t);
    for (let i = 0; i < n; i++) B.add(g, M(i / n * TAU + k * .5 + R(-.08, .08), r * R(.9, 1.1), -.18 * t, tilt + R(-.08, .08), 0, R(.9, 1.12)), tint(.85, 1.15));
    g.dispose();
  }
  calyx(B, 1.2);
  const grp = new T.Group(); grp.add(B.mesh(MAT.mum)); return grp;
}

function hydrangea() {
  const B = new Builder(), n = 230;
  const pg = petalGeo({ w: .14, h: .15, prof: roundP, nu: 3, nv: 3, cup: 1.6, bend: .4, c0: '#3f7a2a', c1: '#97c45c', c2: '#c9e29a', gp: 1, edge: .7 });
  const fm = new T.Matrix4(), mm = new T.Matrix4(), qq = new T.Quaternion(), nrm = new T.Vector3(), pp = new T.Vector3(), ss = new T.Vector3();
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + .5) / n * .95, rr = Math.sqrt(1 - y * y), ph = i * GA;
    nrm.set(rr * Math.cos(ph), y, rr * Math.sin(ph));
    pp.copy(nrm).multiplyScalar(.62); qq.setFromUnitVectors(UP, nrm);
    const sc = R(.85, 1.25); ss.set(sc, sc, sc); fm.compose(pp, qq, ss);
    const tn = tint(.82, 1.14), rj = rnd() * TAU;
    for (let k = 0; k < 4; k++) { mm.copy(fm).multiply(M(k * 1.5708 + rj, .02, 0, .55, 0, 1)); B.add(pg, mm, tn); }
  }
  pg.dispose();
  const grp = new T.Group(); grp.add(B.mesh(MAT.hydra)); return grp;
}

function anthurium() {
  const g = new T.Group(), nR = 10, nT = 60, Pv = [], Kv = [], I = [];
  const c0 = C('#8f1007'), c1 = C('#ea351a'), c = new T.Color();
  for (let a = 0; a <= nR; a++) {
    const rho = a / nR;
    for (let b = 0; b <= nT; b++) {
      const t = b / nT * TAU, hx = 16 * Math.pow(Math.sin(t), 3), hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      const x = rho * hx * .034, y = (5 - rho * hy) * .036;
      const z = .09 * Math.sin(Math.PI * Math.min(1, rho * 1.05)) - .1 * Math.pow(Math.max(0, y - .25), 2) + .014 * Math.sin(x * 38) * Math.sin(y * 38) * rho;
      Pv.push(x, y, z);
      c.copy(c0).lerp(c1, Math.pow(rho, .8) * (.75 + .25 * Math.sin(b / nT * TAU * 9))); Kv.push(c.r, c.g, c.b);
    }
  }
  for (let a = 0; a < nR; a++) for (let b = 0; b < nT; b++) {
    const v00 = a * (nT + 1) + b, v01 = v00 + 1, v10 = v00 + nT + 1, v11 = v10 + 1;
    I.push(v00, v10, v01, v01, v10, v11);
  }
  const sg = new T.BufferGeometry();
  sg.setAttribute('position', new T.Float32BufferAttribute(Pv, 3)); sg.setAttribute('color', new T.Float32BufferAttribute(Kv, 3));
  sg.setIndex(I); sg.computeVertexNormals();
  const sp = new T.Mesh(sg, MAT.anth); sp.castShadow = true; g.add(sp);
  const cu = new T.CatmullRomCurve3([V(0, .1, .04), V(0, .38, .2), V(0, .66, .3)]);
  const sx = new T.Mesh(new T.TubeGeometry(cu, 14, .05, 8), MAT.spadix); sx.castShadow = true; g.add(sx);
  const w = new T.Group(); w.add(g); w.rotation.x = -1.22;
  const out = new T.Group(); out.add(w); return out;
}

function eryngium() {
  const B = new Builder(), grp = new T.Group();
  const hg = new T.IcosahedronGeometry(.16, 2), p = hg.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .09 * (vnoise(x * 40 + 3, y * 40 + z * 40) - .5); p.setXYZ(i, x * k, y * k * 1.25, z * k); }
  paint(hg, C('#4d7186'), .35); hg.computeVertexNormals();
  const hm = hg.clone(); hg.dispose();
  B.add(hm, M(0, 0, .12, 0, 0, 1), null); hm.dispose();
  const blade = petalGeo({ w: .05, h: .6, prof: spikeP, nu: 2, nv: 6, bend: .35, fold: .8, c0: '#6f95a8', c1: '#c6dbe5', gp: 1, edge: 0 });
  for (let i = 0; i < 9; i++) B.add(blade, M(i / 9 * TAU + R(-.1, .1), .05, .02, 1.3 + R(-.1, .1), 0, R(.9, 1.1)), null);
  for (let i = 0; i < 7; i++) B.add(blade, M(i / 7 * TAU + .3, .04, .08, .8 + R(-.1, .1), 0, R(.65, .8)), null);
  blade.dispose();
  grp.add(B.mesh(MAT.eryn)); return grp;
}

/* ---------- ленты ---------- */
function ribbonGeo(pts, w, twist, seg, inPlane) {
  const cu = new T.CatmullRomCurve3(pts, false, 'catmullrom', .5), P = [], I = [], zAx = V(0, 0, 1), yAx = V(0, 1, 0), s = new T.Vector3();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, p = cu.getPoint(t), tg = cu.getTangent(t);
    s.crossVectors(tg, inPlane ? zAx : yAx); if (s.lengthSq() < 1e-6) s.set(1, 0, 0);
    s.normalize().applyAxisAngle(tg, twist * t);
    P.push(p.x - s.x * w / 2, p.y - s.y * w / 2, p.z - s.z * w / 2, p.x + s.x * w / 2, p.y + s.y * w / 2, p.z + s.z * w / 2);
    if (i < seg) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}

/* ---------- обёртка ---------- */
const wrapProf = y => .22 + 2.55 * Math.pow(cl((y + 3.72) / 3.0, 0, 1.2), 1.15);
function sheet(o) {
  const seg = o.seg || 128, hs = o.hs || 28;
  const g = new T.CylinderGeometry(1, 1, 1, seg, hs, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const th = Math.atan2(p.getZ(i), p.getX(i)), t = p.getY(i) + .5, ct = Math.cos(th), st = Math.sin(th);
    let y = lerp(o.y0, o.y1, t);
    y += (o.rim ? o.rim(th) : 0) * Math.pow(t, 2.5);
    const nz = (o.noise || 0) * (vnoise(ct * 2.2 + y * .7 + 9, st * 2.2 + y * 1.3 + 3) - .5);
    const r = (o.prof || wrapProf)(y) * o.k * (1 + (o.pleat ? o.pleat(th, t) : 0) + nz);
    p.setXYZ(i, ct * r, y, st * r);
  }
  g.rotateY(Math.PI);
  g.computeVertexNormals();
  const n = g.attributes.normal, row = seg + 1;   // сшиваем нормали шва
  for (let r = 0; r <= hs; r++) {
    const a = r * row, b = a + seg, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
}
const pleat = (a, b, c) => (th, t) => t * (a * Math.sin(5 * th + 1.3) + b * Math.sin(8 * th - 2.1) + c * Math.sin(13 * th + .4));
const sF = th => Math.max(0, -Math.sin(th)), sB = th => Math.max(0, Math.sin(th));

function addSheet(group, o, mat, shadow) {
  const m = new T.Mesh(sheet(o), mat); m.castShadow = shadow !== false; m.receiveShadow = true; group.add(m); return m;
}

/* ---------- сборка ---------- */
function build(opt) {
  opt = opt || {};
  _s = 20261217;
  MAT = materials(!!opt.small);
  const group = new T.Group(), heads = [];
  const DOME = V(0, -1.0, 0), RD = 3.0, POLMAX = 1.05, N = 24, BOT = -4.15;
  const SEQ = 'MRHRARMRHRAMRRHARMRHRARM';
  const stemB = new Builder(), brB = new Builder(), leafB = new Builder();
  const green = C('#4f7d3d'), brown = C('#5a3a26');

  const dirAt = (pol, az) => V(Math.sin(pol) * Math.sin(az), Math.cos(pol), Math.sin(pol) * Math.cos(az));
  function stem(P, dir, rad, col) {
    const A = V(R(-.13, .13), BOT, R(-.13, .13)), Cc = P.clone().addScaledVector(dir, -1.0);
    const Mi = A.clone().lerp(Cc, .5); Mi.x *= .55; Mi.z *= .55; Mi.x += R(-.1, .1); Mi.z += R(-.1, .1);
    const cu = new T.CatmullRomCurve3([A, A.clone().add(V(0, .7, 0)), Mi, Cc, P]);
    const g = paint(new T.TubeGeometry(cu, 26, rad, 6), col || green, .15);
    (col === brown ? brB : stemB).add(g, ID, null); g.dispose(); return cu;
  }
  function orient(obj, dir, tipLocal, want) {
    const q = new T.Quaternion().setFromUnitVectors(UP, dir);
    if (tipLocal) {
      const t0 = tipLocal.clone().applyQuaternion(q); t0.addScaledVector(dir, -t0.dot(dir));
      const w = want.clone(); w.addScaledVector(dir, -w.dot(dir));
      if (t0.lengthSq() > 1e-6 && w.lengthSq() > 1e-6) {
        t0.normalize(); w.normalize();
        const ang = Math.atan2(dir.dot(new T.Vector3().crossVectors(t0, w)), t0.dot(w));
        q.premultiply(new T.Quaternion().setFromAxisAngle(dir, ang));
      }
    } else q.multiply(new T.Quaternion().setFromAxisAngle(UP, rnd() * TAU));
    obj.quaternion.copy(q);
  }
  function addHead(obj, P, dir, type, pol, az, tip) {
    obj.position.copy(P);
    orient(obj, dir, tip ? V(0, .34, -.94) : null, V(Math.sin(az), 0, Math.cos(az)));
    group.add(obj);
    heads.push({ obj, type, pol, az, pos: P.clone(), s: obj.scale.x });
  }

  /* палитры */
  const ROSE = [['#c8601f', '#f0a56d', '#fbd2a8'], ['#d26b28', '#f4b07a', '#fcdab8'], ['#bf5a22', '#eea062', '#f9caa0'], ['#d97a3a', '#f6bb8a', '#fde0c4']];
  const MUM = ['#2a0610', '#7b1d31', '#b24459'];

  /* крупные цветы по куполу (спираль Фибоначчи) */
  for (let i = 0; i < N; i++) {
    const pol = POLMAX * Math.sqrt((i + .5) / N), az = i * GA, d = dirAt(pol, az), t = SEQ[i];
    const P = DOME.clone().addScaledVector(d, RD), dir = d.clone().lerp(UP, .22).normalize();
    stem(P, dir, t === 'H' ? .075 : .05);
    let o, s;
    if (t === 'R') { o = rose(ROSE[i % 4]); s = R(.41, .48); }
    else if (t === 'M') { o = mum(MUM); s = R(.5, .58); }
    else if (t === 'H') { o = hydrangea(); s = R(.8, .92); }
    else { o = anthurium(); s = R(.66, .76); }
    o.scale.setScalar(s);
    addHead(o, P, dir, t, pol, az, t === 'A');
  }

  /* эрингиум выше купола */
  for (let i = 0; i < 9; i++) {
    const pol = R(.2, 1.1), az = i * 2.2 + 1, d = dirAt(pol, az), P = DOME.clone().addScaledVector(d, RD + R(.5, .75));
    stem(P, d, .02, C('#5d8a86'));
    const o = eryngium(); o.scale.setScalar(R(.62, .78)); addHead(o, P, d, 'E', pol, az);
  }

  /* ветки илекса с ягодами */
  const berries = [];
  for (let i = 0; i < 8; i++) {
    const pol = R(.15, 1.05), az = i * 2.4 + .4, d = dirAt(pol, az), P = DOME.clone().addScaledVector(d, RD + R(.5, .85));
    const cu = stem(P, d, .016, brown);
    for (let k = 0; k < 24; k++) {
      const pt = cu.getPoint(R(.6, 1)).add(V(R(-.09, .09), R(-.07, .07), R(-.09, .09)));
      berries.push({ p: pt, s: R(.055, .085) });
    }
  }

  /* ветки руска (узкие листья) */
  const sprigG = petalGeo({ w: .09, h: .34, prof: leafP, nu: 2, nv: 5, fold: .7, bend: .15, c0: '#1f4a2a', c1: '#6aa04e', gp: 1 });
  for (let i = 0; i < 6; i++) {
    const pol = R(.85, 1.2), az = i * 1.05 + 2.2, d = dirAt(pol, az), P = DOME.clone().addScaledVector(d, RD + R(.2, .5));
    const cu = stem(P, d, .014, C('#3f6b3a'));
    for (let k = 0; k < 13; k++) {
      const t = .52 + k / 13 * .48, pt = cu.getPoint(t), tg = cu.getTangent(t), side = k % 2 ? 1 : -1;
      const qv = new T.Quaternion().setFromUnitVectors(UP, tg.clone().multiplyScalar(.5).add(V(side * .8, 0, side * .6)).normalize());
      leafB.add(sprigG, _m.compose(pt, qv, _sv.set(1, 1, 1)), tint(.85, 1.1));
    }
  }
  sprigG.dispose();

  /* широкие листья между цветами */
  const bigLeaf = petalGeo({ w: .34, h: .95, prof: leafP, nu: 4, nv: 8, fold: .9, bend: .25, ruf: .3, c0: '#1b472a', c1: '#74a95b', c2: '#9ec27d', gp: 1.1, edge: .4 });
  for (let i = 0; i < 18; i++) {
    const pol = R(.5, 1.18), az = i * 1.9 + .7, d = dirAt(pol, az), P = DOME.clone().addScaledVector(d, RD * .93);
    const dir = d.clone().lerp(UP, .35).normalize(), qv = new T.Quaternion().setFromUnitVectors(UP, dir);
    qv.multiply(new T.Quaternion().setFromAxisAngle(UP, rnd() * TAU));
    leafB.add(bigLeaf, _m.compose(P, qv, _sv.set(1, 1, 1).multiplyScalar(R(.75, 1.15))), tint(.85, 1.1));
  }
  bigLeaf.dispose();

  const stemsMesh = stemB.mesh(MAT.stem), brMesh = brB.mesh(MAT.stem), leafMesh = leafB.mesh(MAT.leaf);
  group.add(stemsMesh, brMesh, leafMesh);

  /* ягоды: один InstancedMesh */
  const im = new T.InstancedMesh(new T.IcosahedronGeometry(1, 2), MAT.berry, berries.length), mx = new T.Matrix4(), qI = new T.Quaternion(), col = new T.Color();
  berries.forEach((b, i) => {
    mx.compose(b.p, qI, _sv.set(b.s, b.s, b.s)); im.setMatrixAt(i, mx);
    col.setHSL(R(.04, .075), 1, R(.5, .58)); col.convertSRGBToLinear(); im.setColorAt(i, col);
  });
  im.castShadow = true; group.add(im);

  /* обёртка: красная подложка, бордовая плёнка, две мятые бумаги */
  const fR = pleat(.05, .03, .015), fF = pleat(.045, .02, 0), fT = pleat(.13, .08, .05);
  addSheet(group, { y0: -3.75, y1: -.3, k: .97, pleat: fR, noise: .03, rim: th => .9 * sB(th) - 2.3 * sF(th) * sF(th) }, MAT.red);
  const filmGeo = { y0: -3.72, y1: -.95, k: 1, pleat: fF, noise: .015, rim: th => -1.15 * sF(th) * sF(th) };
  addSheet(group, filmGeo, MAT.film);
  addSheet(group, Object.assign({}, filmGeo, { k: .985 }), MAT.filmIn, false);
  const flare = y => wrapProf(y) * (1 + .22 * sm(-2.2, .3, y));
  addSheet(group, { y0: -3.3, y1: .12, k: .93, prof: flare, pleat: fT, noise: .1, rim: th => .45 * sB(th) + .25 * Math.sin(3 * th + .5) + .15 * Math.sin(7 * th + 2) - .35 * sF(th) }, MAT.tissue);
  addSheet(group, { y0: -2.9, y1: .3, k: .89, prof: flare, pleat: pleat(.11, .09, .06), noise: .1, rim: th => .5 * sB(th) + .22 * Math.sin(4 * th + 1.7) + .18 * Math.sin(9 * th) - .45 * sF(th) }, MAT.tissue2);

  /* лента на горловине, бант, хвосты и завитки */
  const K = V(0, -3.1, .74), rg = new T.Group(); group.add(rg);
  const band = new T.Mesh(new T.TorusGeometry(.66, .05, 12, 80), MAT.rib); band.rotation.x = Math.PI / 2; band.position.y = -3.1; band.castShadow = true; rg.add(band);
  [[.5, .78, .26, .2, .18, MAT.rib], [2.64, .78, .26, .2, .18, MAT.rib], [-.4, .64, .2, .17, .14, MAT.rib], [-2.74, .64, .2, .17, .14, MAT.rib], [1.2, .46, .13, .13, .1, MAT.grn], [1.94, .46, .13, .13, .1, MAT.grn]].forEach(([ang, L, Wd, w, zA, mat]) => {
    const pts = [];
    for (let k = 0; k <= 26; k++) {
      const t = k / 26, al = L * (1 - Math.cos(TAU * t)) / 2, lt = Wd * Math.sin(TAU * t) * Math.pow(Math.sin(Math.PI * t), .6);
      pts.push(V(K.x + al * Math.cos(ang) - lt * Math.sin(ang), K.y + al * Math.sin(ang) + lt * Math.cos(ang), K.z + zA * Math.sin(Math.PI * t)));
    }
    const m = new T.Mesh(ribbonGeo(pts, w, 0, 70, true), mat); m.castShadow = true; rg.add(m);
  });
  [-1, .6].forEach((sg, i) => {
    const pts = [K.clone(), V(sg * .1, -3.35, .74), V(sg * .3, -3.75, .66), V(sg * .42, -4.15, .52), V(sg * .3, -4.55, .44)];
    const m = new T.Mesh(ribbonGeo(pts, .2, 1.4, 50, false), i ? MAT.grn : MAT.rib); m.castShadow = true; rg.add(m);
  });
  for (let i = 0; i < 9; i++) {
    const sg = i % 2 ? 1 : -1, pts = [];
    for (let k = 0; k <= 24; k++) { const t = k / 24; pts.push(V(K.x + sg * (.06 + .32 * t) * R(.8, 1.2) + .07 * Math.cos(t * 18 + i), K.y - .05 - 1.05 * t, K.z - .12 * t + .07 * Math.sin(t * 18 + i))); }
    const m = new T.Mesh(ribbonGeo(pts, .055, 6, 60, false), i % 4 === 3 ? MAT.gld : (i % 3 === 2 ? MAT.grn : MAT.rib)); rg.add(m);
  }
  const knot = new T.Mesh(new T.SphereGeometry(.13, 16, 12), MAT.gld); knot.scale.z = .8; knot.position.copy(K); knot.castShadow = true; rg.add(knot);

  return { group, heads, mats: MAT, focusTypes: 'RMHA' };
}

/* галерея для проверки отдельных цветов */
function gallery() {
  _s = 7; MAT = materials(false);
  return { rose: rose(['#dd8433', '#fbd0a2', '#fff0d6']), mum: mum(['#2a0610', '#7b1d31', '#b24459']), hydra: hydrangea(), anth: anthurium(), eryn: eryngium(), mats: MAT };
}

window.Bouquet = { build, gallery };
})();
