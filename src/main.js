import * as THREE from 'three';
import { buildTrackSamples } from './trackgeom.js';
import { DECOR_LANES } from './trackdata.js';

// ============================================================ utilitare
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrapA = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const fmt = t => {
  if (!isFinite(t) || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(3);
};
const QS = new URLSearchParams(location.search);
// memorie locala sigura: in ferestre protejate localStorage e interzis, atunci tinem datele doar in memorie
const LS = (() => {
  const mem = {};
  let ok = false;
  try { const k = '__vmax_t'; window.localStorage.setItem(k, '1'); window.localStorage.removeItem(k); ok = true; } catch (e) { /* interzis */ }
  return {
    get: k => { if (ok) { try { return window.localStorage.getItem(k); } catch (e) { /* ignore */ } } return k in mem ? mem[k] : null; },
    set: (k, v) => { mem[k] = String(v); if (ok) { try { window.localStorage.setItem(k, String(v)); } catch (e) { /* plin */ } } },
  };
})();


// ============================================================ pista
const TR = buildTrackSamples(THREE);
const S = TR.samples, N = S.length, DS = TR.ds, LEN = TR.length, W = TR.width, HW = W / 2;

function smoothArr(arr, rad) {
  const out = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let sum = 0, ws = 0;
    for (let o = -rad; o <= rad; o++) { const w = rad + 1 - Math.abs(o); sum += arr[(i + o + N) % N] * w; ws += w; }
    out[i] = sum / ws;
  }
  return out;
}
const curvRaw = Float32Array.from(S, s => s.curv);
const curvSm = smoothArr(curvRaw, 8);
// linia ideala: spre interiorul virajului (curv > 0 => interior pe partea +d)
let racing = new Float32Array(N);
{
  const c2 = smoothArr(curvRaw, 18);
  for (let i = 0; i < N; i++) racing[i] = clamp(c2[i] * 60, -(HW - 1.6), HW - 1.6);
  racing = smoothArr(racing, 10);
}
// zone de boost pentru AI: urmatorii ~45 m aproape drepti
const straightAhead = new Uint8Array(N);
for (let i = 0; i < N; i++) {
  let m = 0; for (let o = 0; o < 45 / DS; o += 2) m = Math.max(m, Math.abs(curvSm[(i + o) % N]));
  straightAhead[i] = m < 0.025 ? 1 : 0;
}
function speedProfile(vmax, grip, brake) {
  const v = new Float32Array(N);
  for (let i = 0; i < N; i++) { const c = Math.abs(curvSm[i]); v[i] = Math.min(vmax, c > 1e-4 ? Math.sqrt(grip / c) : vmax); }
  for (let pass = 0; pass < 2; pass++)
    for (let i = N - 1; i >= 0; i--) { const nx = v[(i + 1) % N]; v[i] = Math.min(v[i], Math.sqrt(nx * nx + 2 * brake * DS)); }
  return v;
}

const KART_SPECS = {
  rsx2: { name: 'Sodi RSX2', vmax: 16.0, vboost: 19.4, accel: 5.4, grip: 14.5, main: 0xd40d12, accent: 0xffffff, num: '10' },
  lrx: { name: 'Sodi LRX', vmax: 12.5, vboost: 15.2, accel: 4.8, grip: 13.5, main: 0xd7e400, accent: 0x111111, num: '96' },
};
const BOOST_PER_LAP = 6;

// ============================================================ randare
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050506);
scene.fog = new THREE.Fog(0x050506, 70, 230);
const camera = new THREE.PerspectiveCamera(66, 1, 0.05, 400);
const MAX_ANISO = renderer.capabilities.getMaxAnisotropy();

function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MAX_ANISO;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
function textTex(text, opts = {}) {
  const { w = 256, h = 128, color = '#fff', bg = null, font = 'italic 900 80px Arial Black, Arial', stroke = null } = opts;
  return canvasTex(w, h, (g, W2, H2) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, W2, H2); }
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (stroke) { g.lineWidth = 8; g.strokeStyle = stroke; g.strokeText(text, W2 / 2, H2 / 2 + 4); }
    g.fillStyle = color; g.fillText(text, W2 / 2, H2 / 2 + 4);
  }, false);
}

// constructor de quad-uri (geometrie non-indexata)
class QB {
  constructor() { this.p = []; this.uv = []; this.c = []; }
  quad(a, b, c, d, uv = [0, 0, 1, 0, 1, 1, 0, 1], col = null) {
    this.p.push(...a, ...b, ...c, ...a, ...c, ...d);
    const u = uv; this.uv.push(u[0], u[1], u[2], u[3], u[4], u[5], u[0], u[1], u[4], u[5], u[6], u[7]);
    if (col) for (let k = 0; k < 6; k++) this.c.push(col[0], col[1], col[2]);
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    return new THREE.Mesh(g, mat);
  }
}
// ---------------- constructia unei benzi (folosita pentru tur si pentru benzile inchise din harta)
function laneHelpers(SS, closed) {
  const n = SS.length;
  const get = i => closed ? SS[((i % n) + n) % n] : SS[Math.max(0, Math.min(n - 1, i))];
  const P = (i, d, dy = 0) => { const s = get(i); return [s.x + s.rx * d, s.y + dy, s.z + s.rz * d]; };
  const ELEV = i => get(i).y > 0.35;
  return { n, get, P, ELEV };
}
const { P, ELEV } = laneHelpers(S, true);

const asphaltTex = canvasTex(512, 1024, (g, w, h) => {
  // asfalt de hala: agregat fin, pete mari, linia ideala cauciucata, linii albe uzate
  g.fillStyle = '#2c2c2f'; g.fillRect(0, 0, w, h);
  const R = Math.random, wrapDot = (x, y, r, col) => { g.fillStyle = col; for (const oy of [-h, 0, h]) { g.beginPath(); g.arc(x, y + oy, r, 0, 7); g.fill(); } };
  for (let k = 0; k < 40; k++) { const v = R() < 0.5 ? '0,0,0' : '70,70,75'; const r = 30 + R() * 90; wrapDot(R() * w, R() * h, r, `rgba(${v},${0.05 + R() * 0.05})`); }
  for (let k = 0; k < 70000; k++) {
    const v = 32 + R() * 30 | 0; g.fillStyle = `rgb(${v},${v},${v + 2})`;
    g.fillRect(R() * w, R() * h, 1 + R() * 1.4, 1 + R() * 1.4);
  }
  for (let k = 0; k < 1500; k++) { const v = 66 + R() * 30 | 0; g.fillStyle = `rgba(${v},${v},${v + 4},0.8)`; g.fillRect(R() * w, R() * h, 1.6 + R() * 1.6, 1.4 + R() * 1.6); }
  // linia ideala: dungi de cauciuc, mai dese spre mijloc
  for (let k = 0; k < 220; k++) {
    const c = 0.5 + ((R() + R() + R()) / 3 - 0.5) * 0.75, ww = 2 + R() * 14;
    g.fillStyle = `rgba(8,8,9,${0.025 + R() * 0.05})`; g.fillRect(w * c - ww / 2, 0, ww, h);
  }
  // fisuri sigilate
  g.strokeStyle = 'rgba(10,10,10,0.55)'; g.lineWidth = 1.5;
  for (let k = 0; k < 5; k++) { let x = R() * w, y = R() * h; g.beginPath(); g.moveTo(x, y); for (let q = 0; q < 14; q++) { x += (R() - 0.5) * 26; y += 6 + R() * 10; g.lineTo(x, y); } g.stroke(); }
  // linii albe de margine, usor uzate
  g.fillStyle = '#e6e6e6'; g.fillRect(w * 0.035, 0, w * 0.014, h); g.fillRect(w * 0.951, 0, w * 0.014, h);
  for (let k = 0; k < 1800; k++) {
    const x = (R() < 0.5 ? w * 0.035 : w * 0.951) + R() * w * 0.014, v = 40 + R() * 60 | 0;
    g.fillStyle = `rgba(${v},${v},${v},${0.3 + R() * 0.5})`; g.fillRect(x, R() * h, 1 + R() * 2, 1 + R() * 2);
  }
});
const wallTex = canvasTex(1024, 128, (g, w, h) => {
  g.fillStyle = '#0c0c0d'; g.fillRect(0, 0, w, h);
  const top = h * 0.3, bh = h * 0.36, cs = bh / 3;
  for (let x = 0; x < w / cs; x++) for (let y = 0; y < 3; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#eee'; g.fillRect(x * cs, top + y * cs, cs, cs); }
  for (const cx of [w * 0.25, w * 0.75]) {
    g.fillStyle = '#0c0c0d'; g.fillRect(cx - 120, top - 4, 240, bh + 8);
    g.font = 'italic 900 40px Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#e10600'; g.fillText('VMAX', cx - 10, top + bh / 2 + 2);
    g.fillStyle = '#fff'; g.font = 'italic 900 22px Arial'; g.fillText('⚡', cx + 78, top + bh / 2);
  }
  g.fillStyle = '#c40000'; g.fillRect(0, h - 10, w, 10);
});
const gateTex = canvasTex(256, 64, (g, w, h) => {
  for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#e10600' : '#f2f2f2'; g.beginPath(); g.moveTo(k * 40 - 20, h); g.lineTo(k * 40 + 20, 0); g.lineTo(k * 40 + 60, 0); g.lineTo(k * 40 + 20, h); g.fill(); }
});
const MAT = {
  road: new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.86, metalness: 0.0, side: THREE.DoubleSide }),
  paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }),
  wall: new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.55, side: THREE.DoubleSide }),
  wallTop: new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.6, side: THREE.DoubleSide }),
  glass: new THREE.MeshStandardMaterial({ color: 0xaac4dd, transparent: true, opacity: 0.13, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false }),
  bumper: new THREE.MeshStandardMaterial({ color: 0xd00a0a, roughness: 0.4, emissive: 0x220000 }),
  post: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, metalness: 0.5, roughness: 0.4 }),
  deck: new THREE.MeshStandardMaterial({ color: 0x1d1d22, roughness: 0.8, side: THREE.DoubleSide }),
  underLight: new THREE.MeshBasicMaterial({ color: 0xf4f6ff }),
  fascia: new THREE.MeshStandardMaterial({ color: 0x1b1b1e, roughness: 0.5, side: THREE.DoubleSide }),
  pillar: new THREE.MeshStandardMaterial({ color: 0x0e0e10, roughness: 0.6, metalness: 0.3 }),
  gate: new THREE.MeshStandardMaterial({ map: gateTex, roughness: 0.5, side: THREE.DoubleSide }),
};
// toate punctele de drum (tur + benzi inchise), ca stalpii sa nu cada pe asfalt
const ROAD_PTS = S.map(s => [s.x, s.y, s.z]);
function nearLowerRoad(x, z, r, maxY = 1.0) {
  for (const p of ROAD_PTS) { if (p[1] > maxY) continue; if ((p[0] - x) ** 2 + (p[2] - z) ** 2 < r * r) return true; }
  return false;
}
function nearAnyRoad(x, z, r) {
  for (const p of ROAD_PTS) if ((p[0] - x) ** 2 + (p[2] - z) ** 2 < r * r) return true;
  return false;
}

function buildLane(SS, closed) {
  const { n, get, P, ELEV } = laneHelpers(SS, closed);
  const segs = closed ? n : n - 1;
  const grp = new THREE.Group(); scene.add(grp);
  // asfalt
  {
    const qb = new QB();
    for (let i = 0; i < segs; i++) {
      const v0 = i * DS / 8, v1 = (i + 1) * DS / 8;
      qb.quad(P(i, -HW, 0.03), P(i, HW, 0.03), P(i + 1, HW, 0.03), P(i + 1, -HW, 0.03), [0, v0, 1, v0, 1, v1, 0, v1]);
    }
    grp.add(qb.mesh(MAT.road));
  }
  // borduri rosu/alb si zone rosii (dupa curbura netezita)
  {
    const cs = new Float32Array(n);
    for (let i = 0; i < n; i++) { let a = 0, w = 0; for (let o = -8; o <= 8; o++) { const q = 9 - Math.abs(o); a += get(i + o).curv * q; w += q; } cs[i] = a / w; }
    const qb = new QB();
    const RED = [0.78, 0.04, 0.06], WHITE = [0.92, 0.92, 0.92];
    for (let i = 0; i < segs; i++) {
      const c = cs[i];
      if (Math.abs(c) < 1 / 22) continue;
      const side = Math.sign(c);
      const stripe = Math.floor(i * DS / 1.2) % 2 ? RED : WHITE;
      const a = side * (HW - 0.95), b = side * (HW - 0.05);
      const pts = side > 0 ? [P(i, a, 0.045), P(i, b, 0.045), P(i + 1, b, 0.045), P(i + 1, a, 0.045)] : [P(i, b, 0.045), P(i, a, 0.045), P(i + 1, a, 0.045), P(i + 1, b, 0.045)];
      qb.quad(...pts, undefined, stripe);
      const o1 = -side * (HW - 1.35), o2 = -side * (HW - 0.05);
      const q = -side > 0 ? [P(i, o1, 0.04), P(i, o2, 0.04), P(i + 1, o2, 0.04), P(i + 1, o1, 0.04)] : [P(i, o2, 0.04), P(i, o1, 0.04), P(i + 1, o1, 0.04), P(i + 1, o2, 0.04)];
      qb.quad(...q, undefined, RED);
    }
    if (qb.p.length) grp.add(qb.mesh(MAT.paint));
  }
  // parapete, sticla pe etaj
  const H = 0.75, GH = 1.05;
  {
    const qb = new QB(), qbTop = new QB(), qbGlass = new QB();
    for (const side of [-1, 1]) {
      const dIn = side * (HW + 0.06), dOut = side * (HW + 0.36);
      for (let i = 0; i < segs; i++) {
        const u0 = i * DS / 12, u1 = (i + 1) * DS / 12;
        const inner = [P(i, dIn, 0), P(i + 1, dIn, 0), P(i + 1, dIn, H), P(i, dIn, H)];
        const outer = [P(i, dOut, 0), P(i + 1, dOut, 0), P(i + 1, dOut, H), P(i, dOut, H)];
        const fl = [-u0, 0, -u1, 0, -u1, 1, -u0, 1], nf = [u0, 0, u1, 0, u1, 1, u0, 1];
        qb.quad(...inner, side > 0 ? fl : nf);   // ca textul VMAX sa nu apara in oglinda
        qb.quad(...outer, side < 0 ? fl : nf);
        qbTop.quad(P(i, dIn, H), P(i + 1, dIn, H), P(i + 1, dOut, H), P(i, dOut, H));
        if (ELEV(i)) qbGlass.quad(P(i, dOut - side * 0.1, H), P(i + 1, dOut - side * 0.1, H), P(i + 1, dOut - side * 0.1, H + GH), P(i, dOut - side * 0.1, H + GH));
      }
    }
    grp.add(qb.mesh(MAT.wall)); grp.add(qbTop.mesh(MAT.wallTop));
    if (qbGlass.p.length) { const gl = qbGlass.mesh(MAT.glass); gl.renderOrder = 2; grp.add(gl); }
  }
  // capete inchise (bariera rosu/alb) pentru benzile care nu fac parte din tur
  if (!closed) {
    const qb = new QB();
    for (const [i, dir] of [[0, 1], [n - 1, -1]]) {
      const s = get(i), back = 0.3 * dir;
      const pt = (d, h) => [s.x + s.rx * d + s.tx * back, s.y + h, s.z + s.rz * d + s.tz * back];
      qb.quad(pt(-HW - 0.36, 0), pt(HW + 0.36, 0), pt(HW + 0.36, 1.0), pt(-HW - 0.36, 1.0), [0, 0, 3, 0, 3, 1, 0, 1]);
    }
    grp.add(qb.mesh(MAT.gate));
  }
  // arcuri rosii IN SPATELE parapetului (ca la pistele reale: parapetul se impinge in ele la impact)
  // + stalp de prindere in spatele fiecarui arc; + stalpi la balustrada de sus
  {
    const bumpers = [], anchors = [], posts = [];
    // nu punem arcuri acolo unde in spatele parapetului e alta banda de pista (la acelasi nivel)
    const blocked = (x, y, z) => ROAD_PTS.some(p => Math.abs(p[1] - y) < 1.5 && (p[0] - x) ** 2 + (p[2] - z) ** 2 < (HW + 0.3) ** 2);
    for (const side of [-1, 1]) {
      for (let i = 0; i < n; i += Math.round(2.2 / DS)) {
        const s = get(i);
        if (ELEV(i)) continue;
        const at = d => ({ x: s.x + s.rx * side * d, y: s.y, z: s.z + s.rz * side * d });
        const a = at(HW + 0.9);
        if (blocked(a.x, s.y, a.z)) continue;
        const m = at(HW + 0.58);
        bumpers.push({ x: m.x, y: s.y + 0.36, z: m.z, h: Math.atan2(s.tz, s.tx) });
        anchors.push({ x: a.x, y: s.y + 0.45, z: a.z, h: Math.atan2(s.tz, s.tx) });
      }
      for (let i = 0; i < n; i += Math.round(2.5 / DS)) {
        if (!ELEV(i)) continue; const s = get(i);
        posts.push({ x: s.x + s.rx * side * (HW + 0.26), y: s.y + 0.75 + 0.55, z: s.z + s.rz * side * (HW + 0.26) });
      }
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    if (bumpers.length) {
      const bGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.44, 12); bGeo.rotateX(Math.PI / 2);   // axa perpendiculara pe pista
      const bm = new THREE.InstancedMesh(bGeo, MAT.bumper, bumpers.length);
      bumpers.forEach((b, k) => { q.setFromAxisAngle(up, -b.h); m4.compose(new THREE.Vector3(b.x, b.y, b.z), q, sc); bm.setMatrixAt(k, m4); });
      grp.add(bm);
      const aGeo = new THREE.BoxGeometry(0.14, 0.9, 0.14);
      const am = new THREE.InstancedMesh(aGeo, MAT.post, anchors.length);
      anchors.forEach((b, k) => { q.setFromAxisAngle(up, -b.h); m4.compose(new THREE.Vector3(b.x, b.y, b.z), q, sc); am.setMatrixAt(k, m4); });
      grp.add(am);
    }
    if (posts.length) {
      const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 1.1, 0.06), MAT.post, posts.length);
      posts.forEach((p, k) => { m4.makeTranslation(p.x, p.y, p.z); pm.setMatrixAt(k, m4); });
      grp.add(pm);
    }
  }
  // structura etajului: placa, fata laterala, stalpi
  {
    const qbB = new QB(), qbF = new QB();
    const E = HW + 0.5, T = 0.55;
    for (let i = 0; i < segs; i++) {
      if (!ELEV(i) && !ELEV(i + 1)) continue;
      qbB.quad(P(i, -E, -T), P(i, E, -T), P(i + 1, E, -T), P(i + 1, -E, -T));
      for (const side of [-1, 1]) qbF.quad(P(i, side * E, -T), P(i + 1, side * E, -T), P(i + 1, side * E, 0.03), P(i, side * E, 0.03));
      for (const side of [-1, 1]) qbB.quad(P(i, side * HW, 0.02), P(i, side * E, 0.02), P(i + 1, side * E, 0.02), P(i + 1, side * HW, 0.02));
    }
    if (qbB.p.length) { grp.add(qbB.mesh(MAT.deck)); grp.add(qbF.mesh(MAT.fascia)); }
    // lampi sub pod, ca banda de dedesubt sa fie luminata
    const lamps = [];
    for (let i = 0; i < n; i += Math.round(5 / DS)) { const s = get(i); if (s.y > 2.5) lamps.push(s); }
    if (lamps.length) {
      const lg = new THREE.BoxGeometry(1.8, 0.05, 0.16);
      const lm = new THREE.InstancedMesh(lg, MAT.underLight, lamps.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
      lamps.forEach((s, k) => { q.setFromAxisAngle(up, -Math.atan2(s.tz, s.tx) + Math.PI / 2); m4.compose(new THREE.Vector3(s.x, s.y - T - 0.04, s.z), q, one); lm.setMatrixAt(k, m4); });
      grp.add(lm);
    }
    const pillars = [];
    for (let i = 0; i < n; i += Math.round(7 / DS)) {
      const s = get(i); if (s.y < 1.4) continue;
      for (const side of [-1, 1]) {
        const x = s.x + s.rx * side * (HW + 0.62), z = s.z + s.rz * side * (HW + 0.62);
        if (nearLowerRoad(x, z, HW + 0.45)) continue;
        pillars.push({ x, z, h: s.y - T });
      }
    }
    if (pillars.length) {
      const pg = new THREE.BoxGeometry(0.32, 1, 0.32); pg.translate(0, 0.5, 0);
      const pm = new THREE.InstancedMesh(pg, MAT.pillar, pillars.length);
      const m4 = new THREE.Matrix4();
      pillars.forEach((p, k) => { m4.makeScale(1, p.h, 1); m4.setPosition(p.x, 0, p.z); pm.setMatrixAt(k, m4); });
      grp.add(pm);
    }
  }
  return grp;
}

// benzile din harta care nu fac parte din configuratia de cursa: esantionate, taiate acolo unde ating turul
const DECOR = [];
for (const lane of DECOR_LANES) {
  const curve = new THREE.CatmullRomCurve3(lane.pts.map(p => new THREE.Vector3(p[0], p[2], p[1])), false, 'centripetal');
  const L = curve.getLength(), n = Math.max(2, Math.round(L / DS));
  const V = curve.getSpacedPoints(n);
  const raw = V.map((v, i) => {
    const a = V[Math.max(0, i - 1)], b = V[Math.min(n, i + 1)];
    let tx = b.x - a.x, tz = b.z - a.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    return { x: v.x, y: v.y, z: v.z, tx, tz, rx: -tz, rz: tx, slope: 0, curv: 0 };
  });
  for (let i = 0; i < raw.length; i++) {
    const a = raw[Math.max(0, i - 4)], b = raw[Math.min(raw.length - 1, i + 4)];
    let da = Math.atan2(b.tz, b.tx) - Math.atan2(a.tz, a.tx);
    while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    raw[i].curv = da / (8 * DS);
  }
  // pastram doar ce nu se suprapune cu turul la acelasi nivel
  const keep = raw.map(p => !S.some(s => Math.abs(s.y - p.y) < 2 && (s.x - p.x) ** 2 + (s.z - p.z) ** 2 < (W + 0.5) ** 2));
  let run = [];
  const flush = () => { if (run.length > 40) { DECOR.push(run); for (const p of run) ROAD_PTS.push([p.x, p.y, p.z]); } run = []; };
  raw.forEach((p, i) => { if (keep[i]) run.push(p); else flush(); });
  flush();
}
buildLane(S, true);
for (const d of DECOR) buildLane(d, false);

// ---------------- linie de start, grila, marcaje
{
  const chk = canvasTex(256, 64, (g, w, h) => {
    const n = 16, m = 4, cw = w / n, ch = h / m;
    for (let x = 0; x < n; x++) for (let y = 0; y < m; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#f2f2f2'; g.fillRect(x * cw, y * ch, cw, ch); }
  }, false);
  const qb = new QB();
  const i0 = 0, i1 = Math.round(1.0 / DS);
  qb.quad(P(i0, -HW, 0.05), P(i0, HW, 0.05), P(i1, HW, 0.05), P(i1, -HW, 0.05), [0, 0, 1, 0, 1, 1, 0, 1]);
  scene.add(qb.mesh(new THREE.MeshStandardMaterial({ map: chk, roughness: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 })));

  // pozitii de start: "[" alb + numar
  const white = new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.6 });
  const lineGeo = new THREE.BoxGeometry(1, 0.01, 1);
  for (let k = 0; k < 16; k++) {
    const { idx, lat } = gridSlot(k);
    const s = S[idx];
    const h = Math.atan2(s.tz, s.tx);
    const mk = (along, lateral, lx, lz) => {
      const m = new THREE.Mesh(lineGeo, white);
      m.scale.set(lx, 1, lz);
      m.position.set(s.x + s.tx * along + s.rx * lateral, s.y + 0.05, s.z + s.tz * along + s.rz * lateral);
      m.rotation.y = -h; scene.add(m);
    };
    mk(1.0, lat, 0.09, 1.3);                       // linia din fata
    mk(0.55, lat + Math.sign(lat) * 0.65, 0.95, 0.09); // latura exterioara
    const num = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8),
      new THREE.MeshBasicMaterial({ map: textTex(String(k + 1), { w: 128, h: 128, font: 'bold 90px Arial' }), transparent: true }));
    num.rotation.set(-Math.PI / 2, 0, -h - Math.PI / 2);
    num.position.set(s.x + s.tx * 0.4 + s.rx * (lat + Math.sign(lat) * 1.35), s.y + 0.05, s.z + s.tz * 0.4 + s.rz * (lat + Math.sign(lat) * 1.35));
    scene.add(num);
  }
  // text VMAX pictat pe linia dreapta
  const vt = textTex('VMAX', { w: 512, h: 160, color: 'rgba(235,235,235,0.85)', font: 'italic 900 140px Arial Black, Arial' });
  const vm = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.6), new THREE.MeshBasicMaterial({ map: vt, transparent: true, depthWrite: false }));
  const si = Math.round(LEN * 0.5 / DS) % N; // zona dupa linie
  const at = (idx) => { const s = S[idx]; return s; };
  const s = at(Math.round(7 / DS));
  vm.rotation.set(-Math.PI / 2, 0, -Math.atan2(s.tz, s.tx));
  vm.position.set(s.x, s.y + 0.05, s.z);
  scene.add(vm);
  void si;
}
function gridSlot(k) {
  const back = 2.2 + k * 2.15;   // ca pe harta: 16 pozitii pe linia dreapta
  return { idx: (N - Math.round(back / DS)) % N, lat: k % 2 === 0 ? -1.75 : 1.75 };
}

// ---------------- hala
let BOUNDS;
{
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const s of S) { x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); z0 = Math.min(z0, s.z); z1 = Math.max(z1, s.z); }
  BOUNDS = { x0, x1, z0, z1 };
  const hx0 = x0 - 14, hx1 = x1 + 14, hz0 = z0 - 14, hz1 = z1 + 28, HH = 15;
  const cx = (hx0 + hx1) / 2, cz = (hz0 + hz1) / 2, wx = hx1 - hx0, wz = hz1 - hz0;

  const floorTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#19191b'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 6000; k++) { const v = 18 + Math.random() * 16; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  });
  floorTex.repeat.set(wx / 10, wz / 10);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(wx, wz), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.6, metalness: 0.0 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0, cz); scene.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: 0.9, side: THREE.DoubleSide });
  const addWall = (w, x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, HH), wallMat); m.position.set(x, HH / 2, z); m.rotation.y = ry; scene.add(m); };
  addWall(wx, cx, hz0, 0); addWall(wx, cx, hz1, Math.PI); addWall(wz, hx0, cz, Math.PI / 2); addWall(wz, hx1, cz, -Math.PI / 2);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(wx, wz), new THREE.MeshStandardMaterial({ color: 0x070708, roughness: 1 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, HH, cz); scene.add(ceil);

  // banda LED rosie pe pereti
  const led = new THREE.MeshBasicMaterial({ color: 0xff1a1a, name: 'hdr:3' });
  const addLed = (w, x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.18), led); m.position.set(x, 3.2, z); m.rotation.y = ry; scene.add(m); };
  addLed(wx, cx, hz0 + 0.05, 0); addLed(wx, cx, hz1 - 0.05, Math.PI); addLed(wz, hx0 + 0.05, cz, Math.PI / 2); addLed(wz, hx1 - 0.05, cz, -Math.PI / 2);

  // bannere
  const banner = canvasTex(1024, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#0a0a0a'); gr.addColorStop(0.55, '#1a0000'); gr.addColorStop(1, '#a00000');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,40,40,0.8)'; g.lineWidth = 10;
    for (let k = 0; k < 8; k++) { g.beginPath(); g.moveTo(w * 0.55 + k * 60, h); g.lineTo(w * 0.7 + k * 60, 0); g.stroke(); }
    g.font = 'italic 900 130px Arial Black, Arial'; g.textBaseline = 'middle';
    g.fillStyle = '#e10600'; g.fillText('V', 40, h * 0.42);
    g.fillStyle = '#fff'; g.fillText('MAX', 140, h * 0.42);
    g.font = 'bold 34px Arial'; g.fillStyle = '#ddd'; g.fillText('ELECTRIC INDOOR KARTING', 46, h * 0.8);
  }, false);
  const bMat = new THREE.MeshBasicMaterial({ map: banner });
  const addBanner = (x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), bMat); m.position.set(x, 7.5, z); m.rotation.y = ry; scene.add(m); };
  for (let k = 0; k < 4; k++) addBanner(hx0 + wx * (0.15 + k * 0.23), hz0 + 0.1, 0);
  for (let k = 0; k < 4; k++) addBanner(hx0 + wx * (0.15 + k * 0.23), hz1 - 0.1, Math.PI);
  addBanner(hx0 + 0.1, cz, Math.PI / 2); addBanner(hx1 - 0.1, cz, -Math.PI / 2);

  // grinzi si corpuri de iluminat
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x151517, roughness: 0.6, metalness: 0.4 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffffff, name: 'hdr:5' });
  for (let z = hz0 + 8; z < hz1 - 4; z += 14) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(wx, 0.7, 0.5), beamMat); b.position.set(cx, HH - 1.2, z); scene.add(b);
    for (let x = hx0 + 10; x < hx1 - 6; x += 15) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(6, 0.12, 0.35), lampMat); l.position.set(x, HH - 1.65, z + 2.5); scene.add(l);
    }
  }
  // stalpii halei (doar unde nu e pista)
  const colMat = new THREE.MeshStandardMaterial({ color: 0x101012, roughness: 0.7 });
  const chkTex = canvasTex(64, 256, (g, w, h) => { const c = w / 4; for (let y = 0; y < h / c; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#111' : '#eee'; g.fillRect(x * c, y * c, c, c); } }, false);
  const chkMat = new THREE.MeshBasicMaterial({ map: chkTex });
  for (let x = hx0 + 12; x < hx1 - 6; x += 22) for (let z = hz0 + 10; z < hz1 - 6; z += 20) {
    if (nearAnyRoad(x, z, HW + 3)) continue;
    const c = new THREE.Mesh(new THREE.BoxGeometry(1.1, HH, 1.1), colMat); c.position.set(x, HH / 2, z); scene.add(c);
    const f = new THREE.Mesh(new THREE.BoxGeometry(1.14, 3, 1.14), chkMat); f.position.set(x, 4.5, z); scene.add(f);
  }

  // parcarea de karturi (zona cu patrate de langa start)
  const pz = z1 + 9, px0 = -14;
  const pmat = new THREE.MeshBasicMaterial({ color: 0xdddddd });
  const redm = new THREE.MeshBasicMaterial({ color: 0xc00000 });
  for (let r = 0; r < 3; r++) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(12 * 2.6, 0.01, 0.12), redm); strip.position.set(px0 + 6 * 2.6, 0.02, pz - 1.6 + r * 3.4); scene.add(strip);
    for (let c = 0; c <= 12; c++) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.01, 2.9), pmat); l.position.set(px0 + c * 2.6, 0.02, pz + r * 3.4); scene.add(l);
    }
  }
  BOUNDS.park = { px0, pz };
}

// ---------------- lumini
const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x1a1a1a, 1.15); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.3); sun.position.set(15, 40, 10); scene.add(sun);
const fill = new THREE.DirectionalLight(0xffe0e0, 0.35); fill.position.set(-30, 20, -40); scene.add(fill);

// ============================================================ kartul 3D
const shadowTex = canvasTex(128, 128, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 5, w / 2, h / 2, w / 2);
  gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}, false);
const BLOB_MAT = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
const KLED_W = new THREE.MeshBasicMaterial({ color: 0xffffff, name: 'hdr:4' });
const KLED_R = new THREE.MeshBasicMaterial({ color: 0xff2020, name: 'hdr:3' });
// pneu slick cu umeri rotunjiti (profil rotit in jurul axei)
const tireGeoCache = {};
function tireGeo(r, w) {
  const key = r + '_' + w; if (tireGeoCache[key]) return tireGeoCache[key];
  const pts = [], rr = Math.min(0.045, w * 0.3), ri = r * 0.6;
  pts.push(new THREE.Vector2(ri, -w / 2));
  for (let k = 0; k <= 6; k++) { const a = -Math.PI / 2 + k / 6 * Math.PI / 2; pts.push(new THREE.Vector2(r - rr + Math.cos(a) * rr, -w / 2 + rr + Math.sin(a) * rr)); }
  for (let k = 0; k <= 6; k++) { const a = k / 6 * Math.PI / 2; pts.push(new THREE.Vector2(r - rr + Math.cos(a) * rr, w / 2 - rr + Math.sin(a) * rr)); }
  pts.push(new THREE.Vector2(ri, w / 2));
  const g = new THREE.LatheGeometry(pts, 28); g.rotateX(Math.PI / 2);
  return (tireGeoCache[key] = g);
}
// cutie cu muchii rotunjite (caroseria de plastic a kartului nu are muchii taioase)
const rbCache = {};
function roundBox(w, h, d) {
  const key = w + '_' + h + '_' + d; if (rbCache[key]) return rbCache[key];
  const r = Math.min(0.04, Math.min(w, h, d) * 0.3);
  if (r < 0.012) return (rbCache[key] = new THREE.BoxGeometry(w, h, d));
  const sh = new THREE.Shape(), x0 = -w / 2 + r, x1 = w / 2 - r, y0 = -h / 2 + r, y1 = h / 2 - r;
  sh.moveTo(x0, -h / 2); sh.lineTo(x1, -h / 2); sh.quadraticCurveTo(w / 2, -h / 2, w / 2, y0); sh.lineTo(w / 2, y1);
  sh.quadraticCurveTo(w / 2, h / 2, x1, h / 2); sh.lineTo(x0, h / 2); sh.quadraticCurveTo(-w / 2, h / 2, -w / 2, y1);
  sh.lineTo(-w / 2, y0); sh.quadraticCurveTo(-w / 2, -h / 2, x0, -h / 2);
  const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.001, d - 2 * r), bevelEnabled: true, bevelThickness: r, bevelSize: r * 0.999, bevelSegments: 3, curveSegments: 3 });
  // bevelSize micsoreaza forma: o marim la loc, apoi centram pe adancime
  g.translate(0, 0, -(d - 2 * r) / 2);
  g.computeBoundingBox(); const bb = g.boundingBox; g.scale(w / (bb.max.x - bb.min.x), h / (bb.max.y - bb.min.y), d / (bb.max.z - bb.min.z));
  g.computeVertexNormals();
  return (rbCache[key] = g);
}
const numTexCache = {};
function numberTex(num, bg, fg) {
  const key = num + bg + fg;
  return numTexCache[key] ||= canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.font = 'italic 900 84px Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 6; g.strokeStyle = '#000'; g.strokeText(num, w / 2, h / 2 + 4);
    g.fillStyle = fg; g.fillText(num, w / 2, h / 2 + 4);
  }, false);
}

function makeKart(main, accent, num, helmetColor, suit = 0x23262d) {
  const g = new THREE.Group();
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.1, ...o });
  const black = M(0x0f0f10, { roughness: 0.65 }), mainM = M(main, { roughness: 0.3 }), accM = M(accent, { roughness: 0.3 });
  const grey = M(0x8a8a8a, { metalness: 0.7, roughness: 0.3 });
  const add = (geo, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const box = (w, h, d, mat, x, y, z, parent) => add(roundBox(w, h, d), mat, x, y, z, parent);

  box(1.62, 0.04, 0.82, M(0x2c2c2e), 0, 0.07, 0);           // sasiu
  box(0.24, 0.2, 1.32, black, 0.93, 0.17, 0);                // bara fata
  box(0.24, 0.24, 1.42, black, -0.94, 0.18, 0);              // bara spate
  const nose = box(0.6, 0.1, 0.56, mainM, 0.56, 0.25, 0); nose.rotation.z = -0.22;
  for (const z of [-0.2, 0.2]) { const st = box(0.6, 0.104, 0.06, accM, 0.56, 0.252, z); st.rotation.z = -0.22; }
  const plateGeo = new THREE.PlaneGeometry(0.34, 0.3); plateGeo.rotateZ(Math.PI / 2); plateGeo.rotateX(-Math.PI / 2);
  const plate = add(plateGeo, new THREE.MeshStandardMaterial({ map: numberTex(num, '#' + main.toString(16).padStart(6, '0'), '#fff'), roughness: 0.4 }), 0.56, 0.308, 0);
  plate.rotation.z = -0.22;
  // flancuri laterale
  for (const z of [-0.62, 0.62]) {
    box(0.74, 0.2, 0.2, mainM, -0.02, 0.17, z);
    box(0.74, 0.05, 0.205, accM, -0.02, 0.26, z);
    const sn = add(new THREE.PlaneGeometry(0.28, 0.17), new THREE.MeshStandardMaterial({ map: numberTex(num, '#' + main.toString(16).padStart(6, '0'), '#fff'), roughness: 0.4 }), -0.02, 0.17, z + Math.sign(z) * 0.102);
    sn.rotation.y = z > 0 ? 0 : Math.PI;
  }
  // scaun + rollbar
  const seatM = M(0x121214, { roughness: 0.35, metalness: 0.05 });
  box(0.44, 0.08, 0.44, seatM, -0.28, 0.2, 0);
  const back = box(0.08, 0.52, 0.44, seatM, -0.52, 0.45, 0); back.rotation.z = 0.32;
  for (const z of [-0.23, 0.23]) { const sw = box(0.5, 0.3, 0.04, seatM, -0.36, 0.34, z); sw.rotation.z = 0.25; }
  const rb = add(new THREE.TorusGeometry(0.27, 0.028, 8, 20, Math.PI), black, -0.66, 0.62, 0); rb.rotation.y = Math.PI / 2; rb.scale.set(1, 1.25, 1);
  for (const z of [-0.27, 0.27]) add(new THREE.CylinderGeometry(0.028, 0.028, 0.5, 8), black, -0.66, 0.38, z);
  // volan
  const steerG = new THREE.Group(); steerG.position.set(0.16, 0.56, 0); steerG.rotation.z = 0.55; g.add(steerG);
  const steerSpin = new THREE.Group(); steerG.add(steerSpin);
  const wheelRing = add(new THREE.TorusGeometry(0.13, 0.02, 8, 24), black, 0, 0, 0, steerSpin); wheelRing.rotation.y = Math.PI / 2;
  box(0.02, 0.03, 0.24, grey, 0, 0, 0, steerSpin);
  box(0.03, 0.05, 0.08, M(0x222222, { emissive: 0x00ff66, emissiveIntensity: 0.6 }), 0.01, 0.05, 0, steerSpin); // display
  const col = add(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 6), grey, 0.33, 0.38, 0); col.rotation.z = 0.9;
  // pilot
  const driver = new THREE.Group(); g.add(driver);
  const suitM = M(suit, { roughness: 0.8 });
  const torso = add(new THREE.CylinderGeometry(0.17, 0.2, 0.55, 12), suitM, -0.33, 0.58, 0, driver); torso.rotation.z = 0.38;
  const limb = (a, b, r, mat) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), len = va.distanceTo(vb);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
    m.position.copy(va).add(vb).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
    driver.add(m); return m;
  };
  const glove = M(0x151515, { roughness: 0.9 });
  for (const z of [-1, 1]) {
    limb([-0.25, 0.75, z * 0.2], [0.1, 0.6, z * 0.13], 0.05, suitM);
    add(new THREE.SphereGeometry(0.045, 10, 8), glove, 0.12, 0.6, z * 0.125, driver);
    limb([-0.15, 0.3, z * 0.11], [0.62, 0.24, z * 0.13], 0.07, suitM);
  }
  const head = new THREE.Group(); driver.add(head);
  add(new THREE.SphereGeometry(0.16, 20, 14), M(helmetColor, { roughness: 0.25, metalness: 0.2 }), -0.4, 1.0, 0, head);
  const visor = add(new THREE.SphereGeometry(0.163, 20, 10, Math.PI - 0.95, 1.9, 1.15, 0.6), M(0x080810, { roughness: 0.05, metalness: 0.8 }), -0.4, 1.0, 0, head);
  void visor;
  // roti
  const rubber = M(0x161617, { roughness: 0.78 }), alloy = M(0x9a9ca2, { metalness: 0.85, roughness: 0.28 });
  const wheel = (r, w) => {
    const piv = new THREE.Group(); const spin = new THREE.Group(); piv.add(spin);
    spin.add(new THREE.Mesh(tireGeo(r, w), rubber));
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.6, w * 0.92, 18), alloy); rim.rotation.x = Math.PI / 2; spin.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.22, r * 0.22, w + 0.03, 10), M(0x2a2a2c, { metalness: 0.6, roughness: 0.4 })); hub.rotation.x = Math.PI / 2; spin.add(hub);
    for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(r * 1.05, 0.022, w + 0.012), alloy); sp.rotation.z = k * Math.PI / 3; spin.add(sp); }
    return { piv, spin };
  };
  const wheels = [];
  for (const [x, z, r, w, front] of [[0.62, 0.6, 0.13, 0.13, 1], [0.62, -0.6, 0.13, 0.13, 1], [-0.6, 0.62, 0.14, 0.2, 0], [-0.6, -0.62, 0.14, 0.2, 0]]) {
    const wh = wheel(r, w); wh.piv.position.set(x, r, z); g.add(wh.piv); wh.front = front; wheels.push(wh);
  }
  // sasiu tubular, punte spate, disc de frana, motor electric si baterie
  const tube = M(0x1c1c1e, { metalness: 0.6, roughness: 0.35 }), steel = M(0xb8bcc4, { metalness: 0.9, roughness: 0.22 });
  const cyl = (r, len, mat, x, y, z, axis, seg = 10) => {
    const m = add(new THREE.CylinderGeometry(r, r, len, seg), mat, x, y, z);
    if (axis === 'x') m.rotation.z = Math.PI / 2; else if (axis === 'z') m.rotation.x = Math.PI / 2; return m;
  };
  for (const z of [-0.33, 0.33]) cyl(0.016, 1.5, tube, -0.02, 0.1, z, 'x');
  for (const x of [0.5, -0.45]) cyl(0.014, 0.66, tube, x, 0.1, 0, 'z');
  cyl(0.02, 1.5, steel, -0.6, 0.14, 0, 'z');                                  // punte spate
  cyl(0.085, 0.012, steel, -0.6, 0.14, 0.2, 'z', 22);                          // disc frana
  box(0.08, 0.09, 0.06, M(0xc01010, { roughness: 0.4 }), -0.6, 0.2, 0.2);      // etrier
  cyl(0.1, 0.012, M(0x2a2a2a, { metalness: 0.8, roughness: 0.3 }), -0.6, 0.14, -0.36, 'z', 24); // pinion
  cyl(0.075, 0.22, M(0x3a3c40, { metalness: 0.7, roughness: 0.35 }), -0.72, 0.21, -0.3, 'z', 16); // motor
  box(0.42, 0.1, 0.26, M(0x232326, { roughness: 0.5 }), -0.1, 0.14, 0.37);   // baterie
  box(0.2, 0.004, 0.1, M(0xf0c000, { roughness: 0.5 }), -0.1, 0.192, 0.37);  // eticheta HV
  for (const z of [-0.09, 0.09]) { const pd = box(0.03, 0.13, 0.07, steel, 0.66, 0.17, z); pd.rotation.z = -0.4; } // pedale
  // lumini LED
  for (const z of [-0.38, 0.38]) box(0.03, 0.045, 0.14, KLED_W, 1.06, 0.2, z);
  for (const z of [-0.5, 0.5]) box(0.03, 0.04, 0.12, KLED_R, -1.07, 0.24, z);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  // umbra de contact (moale, sub kart)
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.7), BLOB_MAT);
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.055; g.add(sh);
  return { group: g, wheels, steerSpin, driver, head, torso };
}

// karturi parcate in zona de asteptare
{
  const { px0, pz } = BOUNDS.park;
  const looks = [[0xd40d12, 0xffffff, '1'], [0xd40d12, 0xffffff, '2'], [0xd7e400, 0x111111, '96'], [0xd40d12, 0xffffff, '4'], [0xd40d12, 0xffffff, '5'], [0xd7e400, 0x111111, '97'], [0xd40d12, 0xffffff, '7']];
  looks.forEach(([m, a, n], k) => {
    const v = makeKart(m, a, n, 0xffffff);
    v.driver.visible = false;
    v.group.position.set(px0 + 1.3 + (k * 2 + 1) * 2.6, 0, pz + 3.4);
    v.group.rotation.y = Math.PI / 2;
    scene.add(v.group);
  });
}

// inaltimea placii de deasupra fiecarui punct (sub poduri); Infinity daca e liber
const CEIL = new Float32Array(N).fill(Infinity);
for (let i = 0; i < N; i++) {
  const a = S[i];
  for (let j = 0; j < N; j++) {
    const b = S[j]; if (b.y < a.y + 1.5) continue;
    if ((b.x - a.x) ** 2 + (b.z - a.z) ** 2 < (HW + 1.2) ** 2) CEIL[i] = Math.min(CEIL[i], b.y - 0.6);
  }
}

// ============================================================ fizica
class Kart {
  constructor(o) {
    Object.assign(this, o);
    this.spec = KART_SPECS[o.type];
    const vis = makeKart(o.main ?? this.spec.main, o.accent ?? this.spec.accent, o.num, o.helmet ?? 0xffffff, o.suit);
    this.vis = vis; scene.add(vis.group);
    this.reset();
  }
  reset() {
    this.vx = this.vz = 0; this.yawVel = 0; this.boost = BOOST_PER_LAP; this.boosting = false;
    this.lap = -1; this.lapTimes = []; this.best = Infinity; this.finished = false; this.finishTime = 0;
    this.lapStart = 0; this.steerVis = 0; this.wheelRot = 0; this.slip = 0; this.impact = 0;
    this.stuck = 0; this.avoid = 0; this.inp = { throttle: 0, brake: 0, steer: 0, boost: false };
    this.vF = 0;
  }
  place(idx, lat) {
    const s = S[idx];
    this.x = s.x + s.rx * lat; this.z = s.z + s.rz * lat; this.y = s.y;
    this.h = Math.atan2(s.tz, s.tx); this.idx = idx; this.vx = this.vz = 0; this.yawVel = 0;
    locate(this); this.prevS = this.sPos;
  }
}

function locate(k) {
  let best = k.idx, bd = 1e18;
  for (let o = -50; o <= 50; o++) {
    const i = (k.idx + o + N) % N, s = S[i];
    const dy = s.y - k.y;
    const d = (s.x - k.x) ** 2 + (s.z - k.z) ** 2 + dy * dy * 6;
    if (d < bd) { bd = d; best = i; }
  }
  k.idx = best;
  const s = S[best];
  const along = (k.x - s.x) * s.tx + (k.z - s.z) * s.tz;
  const nb = along >= 0 ? S[(best + 1) % N] : S[(best - 1 + N) % N];
  const t = Math.min(1, Math.abs(along) / DS);
  k.y = s.y + (nb.y - s.y) * t;
  k.d = (k.x - s.x) * s.rx + (k.z - s.z) * s.rz;
  k.sPos = ((s.s + along) % LEN + LEN) % LEN;
}

function stepKart(k, inp, dt) {
  const spec = k.spec;
  const ch = Math.cos(k.h), sh = Math.sin(k.h);
  let vF = k.vx * ch + k.vz * sh, vL = -k.vx * sh + k.vz * ch;
  const racing = G.state === 'race' || G.state === 'finished';
  k.boosting = !!(inp.boost && k.boost > 0 && racing && !k.finished && inp.throttle > 0.2);
  if (k.boosting) k.boost = Math.max(0, k.boost - dt);
  const vmax = (k.boosting ? spec.vboost : spec.vmax) * (k.power || 1);
  let a = 0;
  if (inp.throttle > 0 && vF < vmax) a += inp.throttle * spec.accel * (k.boosting ? 1.35 : 1) * Math.max(0.08, 1 - Math.max(0, vF) / vmax);
  if (vF > vmax) a -= (vF - vmax) * 1.2;
  if (inp.brake > 0) {
    if (vF > 0.4) a -= inp.brake * 12;
    else if (vF > -4) a -= inp.brake * 3;
  }
  a -= vF * 0.06 + (Math.abs(vF) > 0.05 ? Math.sign(vF) * 0.35 : 0);
  const s = S[k.idx];
  a -= 9.81 * s.slope * (ch * s.tx + sh * s.tz);
  const oldF = vF;
  vF += a * dt;
  if (oldF > 0 && vF < 0 && inp.brake < 0.5) vF = 0;
  if (Math.abs(vF) < 0.05 && inp.throttle === 0 && inp.brake === 0) vF = 0;

  // virare (model bicicleta limitat de aderenta)
  const steerAng = inp.steer * 0.52 / (1 + Math.abs(vF) / 10);
  let yawT = vF / 1.05 * Math.tan(steerAng);
  const maxYaw = spec.grip * 1.3 / Math.max(Math.abs(vF), 2.5);
  yawT = clamp(yawT, -maxYaw, maxYaw);
  k.yawVel += (yawT - k.yawVel) * Math.min(1, dt * 11);
  // viteza in sistemul vechi -> lume -> sistemul nou
  const wx = ch * vF - sh * vL, wz = sh * vF + ch * vL;
  k.h += k.yawVel * dt;
  const c2 = Math.cos(k.h), s2 = Math.sin(k.h);
  let nF = wx * c2 + wz * s2, nL = -wx * s2 + wz * c2;
  const grip = spec.grip * (inp.brake > 0.5 && nF > 4 ? 0.82 : 1);
  const dv = Math.min(Math.abs(nL), grip * dt); nL -= Math.sign(nL) * dv;
  k.slip = Math.abs(nL);
  nF *= 1 - Math.min(1, k.slip / 4) * 0.25 * dt;
  k.vx = c2 * nF - s2 * nL; k.vz = s2 * nF + c2 * nL;
  k.vF = nF;
  k.x += k.vx * dt; k.z += k.vz * dt;

  // parapete
  locate(k);
  const lim = HW - 0.72;
  if (Math.abs(k.d) > lim) {
    const sg = Math.sign(k.d), t = S[k.idx], pen = Math.abs(k.d) - lim;
    k.x -= t.rx * sg * pen; k.z -= t.rz * sg * pen; k.d = sg * lim;
    const vn = (k.vx * t.rx + k.vz * t.rz) * sg;
    if (vn > 0) {
      k.vx -= t.rx * sg * vn * 1.3; k.vz -= t.rz * sg * vn * 1.3;
      const f = 1 - Math.min(0.45, vn * 0.05); k.vx *= f; k.vz *= f;
      k.impact = Math.max(k.impact, vn); k._fxImpact = Math.max(k._fxImpact || 0, vn);
      // aliniere usoara cu parapetul
      const th = Math.atan2(t.tz, t.tx), fw = Math.cos(wrapA(k.h - th)) >= 0 ? th : th + Math.PI;
      k.h += wrapA(fw - k.h) * Math.min(1, vn * 0.04);
    }
    k.vx *= 1 - 0.8 * dt; k.vz *= 1 - 0.8 * dt;
  }

  // ture
  let delta = k.sPos - k.prevS;
  if (delta < -LEN / 2) { k.lap++; onCross(k); } else if (delta > LEN / 2) k.lap--;
  k.prevS = k.sPos;
  k.progress = k.lap * LEN + k.sPos;
}

function collideKarts(list) {
  const R2 = 1.55;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    if (Math.abs(a.y - b.y) > 1.6) continue;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d > R2 || d < 1e-4) continue;
    const nx = dx / d, nz = dz / d, pen = R2 - d;
    a.x -= nx * pen / 2; a.z -= nz * pen / 2; b.x += nx * pen / 2; b.z += nz * pen / 2;
    const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
    if (rel < 0) {
      const j2 = rel * 0.65;
      a.vx += nx * j2; a.vz += nz * j2; b.vx -= nx * j2; b.vz -= nz * j2;
      a.impact = Math.max(a.impact, -rel * 0.7); b.impact = Math.max(b.impact, -rel * 0.7);
    }
  }
}

// ============================================================ AI
function aiInput(k) {
  const v = k.vF || 0;
  const look = Math.round((3.2 + Math.abs(v) * 0.32) / DS);
  const ti = (k.idx + look) % N, t = S[ti];
  // depasire / evitare
  let blocked = 0, want = 0;
  for (const o of G.karts) {
    if (o === k || Math.abs(o.y - k.y) > 1.6) continue;
    let ds = o.sPos - k.sPos; if (ds < -LEN / 2) ds += LEN; if (ds > LEN / 2) ds -= LEN;
    if (ds > 0 && ds < 9) {
      const lat = o.d - k.d;
      if (Math.abs(lat) < 1.7) { want = lat > 0 ? -1 : 1; if (o.d > HW - 2) want = -1; if (o.d < -HW + 2) want = 1; if (ds < 3.2 && (o.vF || 0) < v) blocked = 1; }
    }
  }
  k.avoid += ((want ? want * 2.0 : 0) - k.avoid) * 0.04;
  const lane = clamp(racing[ti] * k.lineSkill + k.laneBias + k.avoid, -(HW - 1.05), HW - 1.05);
  const tx = t.x + t.rx * lane, tz = t.z + t.rz * lane;
  const da = wrapA(Math.atan2(tz - k.z, tx - k.x) - k.h);
  const ld = Math.max(2, Math.hypot(tx - k.x, tz - k.z));
  const need = Math.atan(1.05 * 2 * Math.sin(da) / ld);           // pure pursuit
  const steer = clamp(need / (0.52 / (1 + Math.abs(v) / 10)), -1, 1);
  const vt = k.prof[(k.idx + 3) % N] * k.pace;
  let throttle = v < vt ? 1 : (v < vt + 0.4 ? 0.3 : 0);
  let brake = v > vt + 1.0 ? clamp((v - vt) / 3, 0.2, 1) : 0;
  if (blocked) { throttle *= 0.4; }
  const boost = k.boost > 0 && straightAhead[k.idx] === 1 && k.useBoost && (k.lap >= 0);
  return { throttle, brake, steer, boost };
}

// ============================================================ audio
const AUD = { ctx: null, on: true };
function initAudio() {
  if (AUD.ctx) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)(); AUD.ctx = ctx;
    const master = ctx.createGain(); master.gain.value = 0.6; master.connect(ctx.destination); AUD.master = master;
    // motor electric: fluieratul motorului + al invertorului + al transmisiei (cresc cu viteza)
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; lp.Q.value = 0.7;
    const eg = ctx.createGain(); eg.gain.value = 0; lp.connect(eg); eg.connect(master);
    const osc = (type, vol) => { const o = ctx.createOscillator(); o.type = type; const g = ctx.createGain(); g.gain.value = vol; o.connect(g); g.connect(lp); o.start(); return { o, g }; };
    const m1 = osc('triangle', 0.55), m2 = osc('sine', 0.35), gear = osc('sine', 0.18), inv = osc('sawtooth', 0.05);
    // usoara modulatie (cogging) ca sa nu sune ca un ton pur
    const lfo = ctx.createOscillator(); lfo.frequency.value = 23; const lg = ctx.createGain(); lg.gain.value = 6; lfo.connect(lg); lg.connect(m1.o.frequency); lfo.start();
    AUD.eng = { m1, m2, gear, inv, eg, lp, lfo };
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), dat = buf.getChannelData(0);
    for (let i = 0; i < dat.length; i++) dat[i] = Math.random() * 2 - 1;
    AUD.noise = buf;
    const ns = ctx.createBufferSource(); ns.buffer = buf; ns.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2100; bp.Q.value = 6;
    const sg = ctx.createGain(); sg.gain.value = 0; ns.connect(bp); bp.connect(sg); sg.connect(master); ns.start();
    AUD.sq = sg;
    const ws = ctx.createBufferSource(); ws.buffer = buf; ws.loop = true;
    const wlp = ctx.createBiquadFilter(); wlp.type = 'lowpass'; wlp.frequency.value = 500;
    const wg = ctx.createGain(); wg.gain.value = 0; ws.connect(wlp); wlp.connect(wg); wg.connect(master); ws.start();
    AUD.wind = wg;
    // zgomotul de rulare al pneurilor pe asfalt
    const rs = ctx.createBufferSource(); rs.buffer = buf; rs.loop = true; rs.playbackRate.value = 0.7;
    const rf = ctx.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 200; rf.Q.value = 1.5;
    const rg = ctx.createGain(); rg.gain.value = 0; rs.connect(rf); rf.connect(rg); rg.connect(master); rs.start();
    AUD.roll = { f: rf, g: rg };
  } catch (e) { AUD.ctx = null; }
}
function beep(freq, dur = 0.18, vol = 0.25) {
  if (!AUD.ctx || !AUD.on) return;
  const c = AUD.ctx, o = c.createOscillator(), g = c.createGain();
  o.type = 'square'; o.frequency.value = freq; g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
  o.connect(g); g.connect(AUD.master); o.start(); o.stop(c.currentTime + dur);
}
function thump(strength) {
  if (!AUD.ctx || !AUD.on) return;
  const c = AUD.ctx, s = c.createBufferSource(); s.buffer = AUD.noise;
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380;
  const g = c.createGain(); const v = Math.min(0.9, strength * 0.12);
  g.gain.setValueAtTime(v, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.25);
  s.connect(f); f.connect(g); g.connect(AUD.master); s.start(); s.stop(c.currentTime + 0.3);
}
function updateAudio(k) {
  if (!AUD.ctx) return;
  const t = AUD.ctx.currentTime, on = AUD.on && (G.state === 'race' || G.state === 'countdown' || G.state === 'finished') && !G.paused;
  const sp = Math.abs(k.vF || 0), thr = k.inp.throttle || 0, brk = k.inp.brake || 0, E = AUD.eng;
  const f = 38 + sp * 21 + (k.boosting ? 14 : 0);                 // frecventa de baza a motorului
  E.m1.o.frequency.setTargetAtTime(f, t, 0.04); E.m2.o.frequency.setTargetAtTime(f * 2, t, 0.04);
  E.gear.o.frequency.setTargetAtTime(f * 4.7, t, 0.04); E.inv.o.frequency.setTargetAtTime(1800 + sp * 70, t, 0.06);
  E.lfo.frequency.setTargetAtTime(8 + sp * 2.2, t, 0.1);
  const load = clamp(thr + brk * 0.5, 0, 1);                      // sub sarcina (si la franare regenerativa) suna mai tare
  E.inv.g.gain.setTargetAtTime(0.015 + load * 0.05 * Math.min(1, sp / 3), t, 0.05);
  E.gear.g.gain.setTargetAtTime(0.05 + Math.min(0.2, sp * 0.012), t, 0.08);
  E.lp.frequency.setTargetAtTime(900 + sp * 120 + load * 1400, t, 0.05);
  E.eg.gain.setTargetAtTime(on ? (0.02 + load * 0.05) * Math.min(1, 0.25 + sp / 6) : 0, t, 0.08);
  AUD.sq.gain.setTargetAtTime(on ? clamp((k.slip - 1.6) * 0.05, 0, 0.16) : 0, t, 0.05);
  AUD.wind.gain.setTargetAtTime(on ? sp * 0.009 : 0, t, 0.1);
  AUD.roll.f.frequency.setTargetAtTime(120 + sp * 22, t, 0.1);
  AUD.roll.g.gain.setTargetAtTime(on ? Math.min(0.12, sp * 0.007) : 0, t, 0.1);
}

// ============================================================ stare joc
const G = {
  remotes: [],
  opts: { mode: 'race', kart: 'rsx2', laps: 5, opp: 7, diff: 1, players: 1, ghost: 1, cam: 0 },
  state: 'menu', karts: [], humans: [], player: null, time: 0, raceStart: 0, cd: 0, goAt: 0,
  camModes: [0, 0], paused: false, finishOrder: [], resultsAt: 0, touch: false,
};
window.__vmax = G;
G.camera = camera;
try { Object.assign(G.opts, JSON.parse(LS.get('vmax.opts') || '{}')); } catch (e) { /* ignore */ }
if (!(G.opts.gfx >= 0 && G.opts.gfx <= 3)) G.opts.gfx = matchMedia('(pointer: coarse)').matches ? 1 : 2;
if (QS.has('gfx')) G.opts.gfx = clamp(+QS.get('gfx') || 0, 0, 3);
try { G.camModes = JSON.parse(LS.get('vmax.cams') || '[0,0]'); } catch (e) { /* ignore */ }
const recKey = () => 'vmax.rec3.' + G.opts.kart;   // traseu nou -> recorduri noi
const getRecord = () => parseFloat(LS.get(recKey()) || 'Infinity');
const split = () => G.humans.length > 1;

const AI_NAMES = ['Andrei', 'Ioana', 'Mihai', 'Radu', 'Elena', 'Vlad', 'Bianca', 'Sorin', 'Cristi', 'Alex', 'Dana'];
const AI_LOOK = [
  [0xd40d12, 0xffffff, 0x1d6fff], [0xd40d12, 0xffffff, 0xffcc00], [0xd40d12, 0xffffff, 0x22aa55], [0xd40d12, 0xffffff, 0x111111],
  [0xd40d12, 0xffffff, 0xff7a00], [0xd40d12, 0xffffff, 0xaa33cc], [0xd40d12, 0xffffff, 0xeeeeee], [0xd40d12, 0xffffff, 0x00b5c8],
  [0xd40d12, 0xffffff, 0x888888], [0xd40d12, 0xffffff, 0xff3b6b], [0xd40d12, 0xffffff, 0x2b2bff],
];
const HUMAN_LOOK = {
  rsx2: [{ num: '10', main: 0xd40d12, accent: 0xffffff, helmet: 0xffffff }, { num: '11', main: 0xf0f0f0, accent: 0x1d6fff, helmet: 0x1d6fff }],
  lrx: [{ num: '96', main: 0xd7e400, accent: 0x111111, helmet: 0xffffff }, { num: '97', main: 0x2bc24a, accent: 0x111111, helmet: 0x1d6fff }],
};

// ---------------- fantoma (cel mai bun tur, salvat local)
const GHOST_DT = 0.05;
const ghost = { data: null, cur: [], nextT: 0, vis: null };
const ghostKey = () => 'vmax.ghost3.' + G.opts.kart;
function loadGhost() {
  ghost.data = null;
  try { const g = JSON.parse(LS.get(ghostKey()) || 'null'); if (g && g.d && g.d.length > 60) ghost.data = g; } catch (e) { /* ignore */ }
}
function ghostOn() { return G.opts.mode === 'practice' && !split() && !G.online && G.opts.ghost === 1; }
{
  const v = makeKart(0x66d9ff, 0xffffff, 'G', 0x66d9ff, 0x66d9ff);
  v.group.traverse(o => {
    if (!o.material) return;
    o.material = o.material.clone();
    o.material.transparent = true; o.material.opacity = 0.32; o.material.depthWrite = false;
  });
  v.group.visible = false; scene.add(v.group); ghost.vis = v;
}
function ghostRecord(k) {
  if (!ghostOn() || k.lap < 0) return;
  const t = G.time - k.lapStart;
  if (t + 1e-6 < ghost.nextT) return;
  ghost.nextT += GHOST_DT;
  ghost.cur.push(+k.sPos.toFixed(2), +k.x.toFixed(2), +k.y.toFixed(2), +k.z.toFixed(2), +k.h.toFixed(3), +(k.inp.steer || 0).toFixed(2));
}
function ghostLapDone(k, lt) {
  if (ghostOn() && k.lap >= 1 && ghost.cur.length > 60 && (!ghost.data || lt < ghost.data.t)) {
    ghost.data = { t: lt, d: ghost.cur };
    try { LS.set(ghostKey(), JSON.stringify(ghost.data)); } catch (e) { /* plin */ }
  }
  ghost.cur = []; ghost.nextT = 0;
}
// timpul fantomei in punctul s de pe pista (pentru diferenta live)
function ghostTimeAt(s) {
  const d = ghost.data.d, n = d.length / 6;
  let lo = 0, hi = n - 1;
  if (s <= d[0]) return 0;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (d[m * 6] < s) lo = m; else hi = m; }
  const s0 = d[lo * 6], s1 = d[hi * 6];
  return (lo + clamp((s - s0) / Math.max(1e-3, s1 - s0), 0, 1)) * GHOST_DT;
}
function updateGhost(dt) {
  const v = ghost.vis;
  const p = G.player;
  if (!ghostOn() || !ghost.data || !p || p.lap < 0 || !(G.state === 'race' || G.state === 'finished')) { v.group.visible = false; return; }
  const t = G.time - p.lapStart, d = ghost.data.d, n = d.length / 6;
  const f = t / GHOST_DT, i = Math.floor(f);
  if (i >= n - 1) { v.group.visible = false; return; }
  const a = i * 6, b = a + 6, u = f - i;
  const L = (o) => d[a + o] + (d[b + o] - d[a + o]) * u;
  const x = L(1), y = L(2), z = L(3), h = d[a + 4] + wrapA(d[b + 4] - d[a + 4]) * u;
  v.group.visible = true;
  v.group.position.set(x, y + 0.03, z);
  v.group.rotation.order = 'YZX'; v.group.rotation.set(0, -h, 0);
  for (const w of v.wheels) { w.spin.rotation.z -= dt * 20; if (w.front) w.piv.rotation.y = -d[a + 5] * 0.45; }
  // ascundem fantoma cand e chiar peste kartul nostru
  const near = Math.hypot(x - p.x, z - p.z) < 2.2 && G.humans[0].camMode !== 2;
  v.group.traverse(o => { if (o.material) o.material.opacity = near ? 0.12 : 0.32; });
}

// ---------------- pornirea cursei
function clearKarts() { for (const k of G.karts) scene.remove(k.vis.group); G.karts = []; G.humans = []; G.remotes = []; }
function setupDriver(k, pace, prof, profB) {
  k.pace = pace; k.lineSkill = 0.75 + Math.random() * 0.3; k.laneBias = (Math.random() - 0.5) * 0.8;
  k.useBoost = Math.random() < 0.85; k.prof = prof; k.profB = profB;
}
function startRace() {
  clearKarts(); fxReset();
  const o = G.opts, spec = KART_SPECS[o.kart];
  const isPractice = o.mode === 'practice';
  const net = G.online ? NET : null;          // online: un singur om local + kartul prietenului
  const nH = net ? 1 : (o.players === 2 ? 2 : 1);
  const nOpp = (isPractice || net) ? 0 : o.opp;
  const total = nOpp + nH;
  const m = isPractice ? 0 : Math.min(Math.ceil(nOpp / 2), total - nH);
  const humanSlots = [m, m + 1].slice(0, nH);
  const freeSlots = [...Array(total).keys()].filter(sl => !humanSlots.includes(sl));
  const pace = [[0.82, 0.88], [0.9, 0.955], [0.97, 1.02]][o.diff];
  const prof = speedProfile(spec.vmax, 12.2, 8.0), profB = speedProfile(spec.vboost, 12.2, 8.0);

  for (let h = 0; h < nH; h++) {
    const lk = net ? { ...netLook(net.myPid), num: String(10 + net.myPid) } : HUMAN_LOOK[o.kart][h];
    const k = new Kart({ type: o.kart, isPlayer: true, hIdx: h, name: net ? net.myName : (nH > 1 ? 'J' + (h + 1) : 'Tu'), num: lk.num, main: lk.main, accent: lk.accent, helmet: lk.helmet, suit: 0x1b1d22 });
    setupDriver(k, 0.95, prof, profB);
    if (net) { const gs = gridSlot(netGrid()); k.place(gs.idx, gs.lat); }   // online: locul primit de la gazda
    else { const gs = gridSlot(humanSlots[h]); k.place(gs.idx, gs.lat); }
    G.karts.push(k);
    G.humans.push({
      i: h, kart: k, cam: h === 0 ? camera : new THREE.PerspectiveCamera(60, 1, 0.05, 400),
      cs: { h: 0, pos: new THREE.Vector3(), look: new THREE.Vector3(), shake: 0 },
      camMode: G.opts.cam === 2 ? 2 : (G.camModes[h] || 0), steerSm: 0, padPrev: {},
    });
  }
  for (let n = 0; n < nOpp; n++) {
    const look = AI_LOOK[n % AI_LOOK.length];
    const k = new Kart({
      type: o.kart, isPlayer: false, name: AI_NAMES[n % AI_NAMES.length],
      num: String([7, 23, 3, 44, 15, 88, 5, 31, 12, 66, 21][n % 11]),
      main: o.kart === 'lrx' ? spec.main : look[0], accent: o.kart === 'lrx' ? spec.accent : look[1],
      helmet: look[2], suit: 0x2a2d33,
    });
    setupDriver(k, pace[0] + Math.random() * (pace[1] - pace[0]), prof, profB);
    k.power = k.pace;
    const gs = gridSlot(freeSlots[n]); k.place(gs.idx, gs.lat);
    G.karts.push(k);
  }
  G.remotes = [];
  if (net) netMakeRemotes(o.kart);   // karturile celorlalti jucatori
  G.player = G.humans[0].kart;
  if (QS.has('autopilot')) for (const h of G.humans) Object.assign(h.kart, { pace: 1.0, lineSkill: 1, laneBias: 0, useBoost: true });
  loadGhost(); ghost.cur = []; ghost.nextT = 0;
  G.state = 'countdown'; G.cd = 0; G.goAt = net ? net.goAt : 5.4 + Math.random() * 0.9; G.lightsShown = 0;
  G.finishOrder = []; G.resultsAt = 0; G.paused = false; G.time = 0;
  $('lights').classList.remove('hide'); [...$('lights').children].forEach(l => l.classList.remove('on'));
  showMsg(''); setSub('');
  $('menu').classList.add('hide'); $('results').classList.add('hide'); $('pause').classList.add('hide'); $('hud').classList.remove('hide');
  $('hud').classList.toggle('split', split());
  $('rowDelta').classList.toggle('hide', !ghostOn());
  syncTouch();
  for (const h of G.humans) snapCamera(h);
  resize();
}

function onCross(k) {
  const now = G.time;
  if (k.lap === 0) { k.lapStart = now; k.boost = BOOST_PER_LAP; if (k === G.player) { ghost.cur = []; ghost.nextT = 0; } return; }
  if (k.lap < 1 || k.finished) return;
  const lt = now - k.lapStart;
  k.lapTimes.push(lt); k.lapStart = now; k.boost = BOOST_PER_LAP;
  const pb = lt < k.best; if (pb) k.best = lt;
  if (k === G.player) ghostLapDone(k, lt);
  if (k.isPlayer) {
    const who = split() ? k.name + ': ' : '';
    const rec = getRecord();
    if (lt < rec) { LS.set(recKey(), String(lt)); flash(who + 'RECORD PISTĂ!', fmt(lt)); beep(1200, 0.15); setTimeout(() => beep(1500, 0.25), 160); }
    else if (pb && k.lapTimes.length > 1) flash(who + 'TUR PERSONAL RECORD', fmt(lt));
    else setSub(who + 'Tur ' + k.lap + ': ' + fmt(lt), 2.5);
    if ((G.opts.mode === 'race' || G.online) && k.lap === G.opts.laps - 1) flash(who + 'ULTIMUL TUR!', '', 2);
    if (G.online) netLap(k);
  }
  if ((G.opts.mode === 'race' || G.online) && k.lap >= G.opts.laps) {
    k.finished = true; k.finishTime = now - G.raceStart; G.finishOrder.push(k);
    if (k.isPlayer) {
      const pos = G.finishOrder.length;
      const who = split() ? k.name + ' — ' : '';
      if (G.online && G.opts.mode === 'practice') flash('SESIUNE TERMINATĂ', 'Cel mai bun tur ' + fmt(k.best), 5);
      else flash(who + (pos === 1 ? 'AI CÂȘTIGAT! 🏆' : 'LOCUL ' + pos), 'Timp total ' + fmt(k.finishTime), 5);
      if (G.online) netFinish(k);
      if (G.humans.every(h => h.kart.finished)) {
        G.state = 'finished';
        // online: asteptam si prietenul (cel mult 45 s), apoi rezultatele
        G.resultsAt = now + (!G.online ? 6 : (G.remotes.every(r => r.finished || r.gone) ? 4 : 60));
      }
    }
  }
}

// ============================================================ intrari
const keys = {};
const TOUCH = { left: false, right: false, gas: false, brake: false, boost: false };
const KEYMAP = {
  solo: { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], boost: ['Space', 'ShiftLeft', 'ShiftRight'] },
  p1: { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'], boost: ['Space', 'ShiftLeft'] },
  p2: { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'], boost: ['Enter', 'NumpadEnter', 'ShiftRight', 'Numpad0'] },
};
const inGame = () => (G.state === 'race' || G.state === 'finished') && !G.paused;
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash'].includes(e.code)) e.preventDefault();
  if (keys[e.code]) return; keys[e.code] = true;
  const h0 = G.humans[0], h1 = G.humans[1];
  if (e.code === 'KeyC' && h0) cycleCam(h0);
  if (e.code === 'Slash' && h1) cycleCam(h1);
  if (e.code === 'KeyM') { AUD.on = !AUD.on; setSub(AUD.on ? 'Sunet pornit' : 'Sunet oprit', 1.2); }
  if (e.code === 'KeyR' && h0 && inGame()) respawn(h0.kart);
  if (e.code === 'Period' && h1 && inGame()) respawn(h1.kart);
  if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; for (const k in TOUCH) TOUCH[k] = false; });
function cycleCam(h) {
  h.camMode = (h.camMode + 1) % 3; G.camModes[h.i] = h.camMode; LS.set('vmax.cams', JSON.stringify(G.camModes));
  snapCamera(h);
  setSub((split() ? 'J' + (h.i + 1) + ' ' : '') + ['Cameră: din spate', 'Cameră: din spate (departe)', 'Cameră: first person'][h.camMode], 1.2);
}
function togglePause() {
  if (!(G.state === 'race' || G.state === 'countdown' || G.state === 'finished')) return;
  // online cursa nu se poate opri (prietenul merge mai departe): doar aratam meniul
  if (G.online) { const show = $('pause').classList.contains('hide'); $('pause').classList.toggle('hide', !show); $('btnRestart').classList.add('hide'); return; }
  $('btnRestart').classList.remove('hide');
  G.paused = !G.paused; $('pause').classList.toggle('hide', !G.paused);
}
function respawn(k) {
  const s = S[k.idx];
  k.x = s.x + s.rx * clamp(k.d, -1.5, 1.5); k.z = s.z + s.rz * clamp(k.d, -1.5, 1.5); k.y = s.y;
  k.h = Math.atan2(s.tz, s.tx); k.vx = k.vz = 0; k.yawVel = 0; k.vF = 0; k.stuck = 0;
}
// unele ferestre (previzualizari, iframe-uri) interzic controllerele: atunci mergem fara ele
let padsBlocked = false;
function readPads() {
  if (padsBlocked || !navigator.getGamepads) return [];
  try { return [...navigator.getGamepads()].filter(p => p && p.connected !== false); }
  catch (e) { padsBlocked = true; console.warn('Controllere indisponibile aici:', e.message); return []; }
}
function humanInput(h, dt) {
  const map = split() ? (h.i === 0 ? KEYMAP.p1 : KEYMAP.p2) : KEYMAP.solo;
  const any = a => a.some(c => keys[c]);
  let steer = 0, thr = 0, brk = 0, boost = false, analog = false;
  if (any(map.left)) steer -= 1;
  if (any(map.right)) steer += 1;
  if (any(map.up)) thr = 1;
  if (any(map.down)) brk = 1;
  if (any(map.boost)) boost = true;
  if (h.i === 0) {
    if (TOUCH.left) steer -= 1; if (TOUCH.right) steer += 1;
    if (TOUCH.gas) thr = 1; if (TOUCH.brake) brk = 1; if (TOUCH.boost) boost = true;
  }
  const pads = readPads();
  const gp = pads[h.i];
  if (gp) {
    const ax = gp.axes[0] || 0;
    if (Math.abs(ax) > 0.12) { steer = Math.sign(ax) * (Math.abs(ax) - 0.12) / 0.88; analog = true; }
    thr = Math.max(thr, gp.buttons[7]?.value || 0); brk = Math.max(brk, gp.buttons[6]?.value || 0);
    if (gp.buttons[0]?.pressed || gp.buttons[5]?.pressed) boost = true;
    const y = gp.buttons[3]?.pressed, st = gp.buttons[9]?.pressed, b = gp.buttons[1]?.pressed;
    if (y && !h.padPrev.y) cycleCam(h);
    if (st && !h.padPrev.st) togglePause();
    if (b && !h.padPrev.b && inGame()) respawn(h.kart);
    h.padPrev = { y, st, b };
  }
  if (boost && brk < 0.5) thr = 1;   // boost-ul accelereaza singur
  if (analog) h.steerSm = steer;
  else h.steerSm += (steer - h.steerSm) * Math.min(1, dt * (steer === 0 ? 10 : 6));
  return { throttle: thr, brake: brk, steer: h.steerSm, boost };
}

// ---------------- ecran complet + fara zoom pe mobil
function isFull() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
function goFullscreen(on = true) {
  const el = document.documentElement;
  try {
    if (on && !isFull()) {
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (req) { const p = req.call(el, { navigationUI: 'hide' }); if (p && p.catch) p.catch(() => {}); return true; }
      return false;
    }
    if (!on && isFull()) { const ex = document.exitFullscreen || document.webkitExitFullscreen; if (ex) { const p = ex.call(document); if (p && p.catch) p.catch(() => {}); } }
  } catch (e) { /* refuzat de browser */ }
  return true;
}
const canFullscreen = () => !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
document.addEventListener('gesturestart', e => e.preventDefault(), { passive: false });
document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1 || !e.target.closest('.card')) e.preventDefault(); }, { passive: false });
{
  let lastEnd = 0;
  document.addEventListener('touchend', e => { const now = Date.now(); if (now - lastEnd < 350) e.preventDefault(); lastEnd = now; }, { passive: false });
}
// pornit de pe ecranul principal (deja pe tot ecranul)?
const isStandalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
function syncFullButtons() {
  const standalone = isStandalone(), can = canFullscreen();
  $('btnFull').classList.toggle('hide', standalone);
  $('btnFull').textContent = can ? '⛶ Ecran complet' : '📲 Joacă pe tot ecranul (iPhone)';
  const tf = document.querySelector('#touch [data-t=full]');
  if (tf) tf.classList.toggle('hide', standalone || !can);
}
$('btnFull').onclick = () => {
  if (!canFullscreen()) { $('iosHelp').classList.remove('hide'); return; }
  goFullscreen(!isFull());
};
$('btnIosOk').onclick = () => $('iosHelp').classList.add('hide');
syncFullButtons();

// ---------------- comenzi tactile
{
  const tEl = $('touch');
  for (const b of tEl.querySelectorAll('button')) {
    const t = b.dataset.t;
    const down = e => {
      e.preventDefault(); b.classList.add('down');
      try { b.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (t === 'cam') { if (G.humans[0]) cycleCam(G.humans[0]); return; }
      if (t === 'pause') { togglePause(); return; }
      if (t === 'full') { goFullscreen(!isFull()); return; }
      TOUCH[t] = true;
    };
    const up = e => { e.preventDefault(); b.classList.remove('down'); if (t in TOUCH) TOUCH[t] = false; };
    b.addEventListener('pointerdown', down);
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    b.addEventListener('contextmenu', e => e.preventDefault());
    b.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  }
  const enableTouch = () => { if (G.touch) return; G.touch = true; document.body.classList.add('touch'); syncTouch(); resize(); };
  if (matchMedia('(pointer: coarse)').matches || QS.has('touch')) enableTouch();
  addEventListener('touchstart', enableTouch, { passive: true, once: true });
}
function syncTouch() {
  const show = G.touch && !split() && ['countdown', 'race', 'finished'].includes(G.state);
  $('touch').classList.toggle('hide', !show);
}

// ============================================================ camera
// in portret ecranul e ingust: marim FOV-ul vertical ca sa se vada destul in laterale
function portraitFov(vfov, aspect) {
  if (!(aspect < 1)) return vfov;
  const d = Math.PI / 180, h = 2 * Math.atan(Math.tan(vfov * d / 2) * 1.2);
  return Math.min(100, 2 * Math.atan(Math.tan(h / 2) / aspect) / d);
}
function camTarget(h) {
  const k = h.kart, cs = h.cs;
  const fx = Math.cos(cs.h), fz = Math.sin(cs.h);
  const far = h.camMode === 1;
  let dist = far ? 8.5 : 4.6, hgt = far ? 3.6 : 2.0;
  const room = CEIL[k.idx] - k.y - 0.35;          // sub pod: camera coboara
  if (room < hgt) { hgt = Math.max(1.1, room); dist = Math.min(dist, 4.2); }
  return {
    pos: new THREE.Vector3(k.x - fx * dist, k.y + hgt, k.z - fz * dist),
    look: new THREE.Vector3(k.x + fx * 4, k.y + (far ? 0.6 : 0.85), k.z + fz * 4),
  };
}
function snapCamera(h) {
  const k = h.kart;
  h.cs.h = k.h; const t = camTarget(h); h.cs.pos.copy(t.pos); h.cs.look.copy(t.look);
}
function updateCamera(h, dt) {
  const k = h.kart, cs = h.cs, cam = h.cam;
  const cock = h.camMode === 2;
  const sp = Math.hypot(k.vx, k.vz);
  let base = split() ? (cock ? 62 : 44) : (cock ? 82 : 64);
  base = portraitFov(base, cam.aspect);
  cam.fov += (base + (k.boosting ? 6 : 0) + sp * (split() ? 0.15 : 0.25) - cam.fov) * Math.min(1, dt * 3); cam.updateProjectionMatrix();
  cs.shake = Math.max(cs.shake * Math.exp(-dt * 6), Math.min(0.35, k.impact * 0.05));
  if (k.impact > 2 && h.i === 0) thump(k.impact);
  k.impact = 0;
  const sx = (Math.random() - 0.5) * cs.shake, sy = (Math.random() - 0.5) * cs.shake;
  if (cock) {
    k.vis.group.updateMatrixWorld();
    const g = k.vis.group;
    const p = new THREE.Vector3(-0.47, 1.03, 0).applyMatrix4(g.matrixWorld);   // ochii pilotului
    const l = new THREE.Vector3(7, 0.25, 0).applyMatrix4(g.matrixWorld);
    cam.position.copy(p); cam.position.y += sy * 0.3; cam.lookAt(l.x + sx, l.y, l.z);
    cs.h = k.h; cs.pos.copy(p); cs.look.copy(l);
    fxCamera(k, cam, true, dt);
    return;
  }
  let tgtH = k.h;
  if (sp > 3) { const vh = Math.atan2(k.vz, k.vx); tgtH = k.h + wrapA(vh - k.h) * 0.5; }
  cs.h += wrapA(tgtH - cs.h) * Math.min(1, dt * 5);
  const t = camTarget(h);
  cs.pos.lerp(t.pos, 1 - Math.exp(-dt * 10));
  cs.look.lerp(t.look, 1 - Math.exp(-dt * 14));
  cam.position.copy(cs.pos); cam.position.x += sx; cam.position.y += sy;
  cam.lookAt(cs.look);
  fxCamera(k, cam, false, dt);
}

// ============================================================ HUD
let msgTimer = 0, subTimer = 0;
function showMsg(t, cls = '') { $('msg').textContent = t; $('msg').className = cls; }
function setSub(t, dur = 0) { $('sub').textContent = t; subTimer = dur; }
function flash(t, sub = '', dur = 2.2) { showMsg(t); msgTimer = dur; setSub(sub, dur); }

const mm = $('minimap'), mctx = mm.getContext('2d');
let mmBase;
const MM = (() => {
  const pad = 10, w = mm.width - pad * 2, h = mm.height - pad * 2;
  const sx = w / (BOUNDS.x1 - BOUNDS.x0), sz = h / (BOUNDS.z1 - BOUNDS.z0), sc = Math.min(sx, sz);
  const ox = pad + (w - (BOUNDS.x1 - BOUNDS.x0) * sc) / 2, oz = pad + (h - (BOUNDS.z1 - BOUNDS.z0) * sc) / 2;
  return { f: (x, z) => [ox + (x - BOUNDS.x0) * sc, oz + (z - BOUNDS.z0) * sc], sc };
})();
{
  const c = document.createElement('canvas'); c.width = mm.width; c.height = mm.height; const g = c.getContext('2d');
  const path = (cond) => {
    g.beginPath(); let started = false;
    for (let i = 0; i <= N; i++) {
      const s = S[i % N]; if (!cond(s)) { started = false; continue; }
      const [x, y] = MM.f(s.x, s.z); if (!started) { g.moveTo(x, y); started = true; } else g.lineTo(x, y);
    }
  };
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const d of DECOR) {
    g.beginPath(); d.forEach((s, i) => { const [x, y] = MM.f(s.x, s.z); i ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.strokeStyle = '#2c2c30'; g.lineWidth = 6; g.stroke();
  }
  path(s => s.y <= 2.5); g.strokeStyle = '#000'; g.lineWidth = 9; g.stroke(); g.strokeStyle = '#5a5a5e'; g.lineWidth = 6; g.stroke();
  path(s => s.y > 2.5); g.strokeStyle = '#000'; g.lineWidth = 10; g.stroke(); g.strokeStyle = '#9a9aa0'; g.lineWidth = 6; g.stroke();
  const s0 = S[0]; const [fx, fy] = MM.f(s0.x, s0.z);
  g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(fx - s0.rx * 6, fy - s0.rz * 6); g.lineTo(fx + s0.rx * 6, fy + s0.rz * 6); g.stroke();
  mmBase = c;
}
const hexCol = c => '#' + c.toString(16).padStart(6, '0');
function drawMinimap() {
  mctx.clearRect(0, 0, mm.width, mm.height); mctx.drawImage(mmBase, 0, 0);
  if (ghost.vis.group.visible) {
    const [x, y] = MM.f(ghost.vis.group.position.x, ghost.vis.group.position.z);
    mctx.fillStyle = 'rgba(102,217,255,.8)'; mctx.beginPath(); mctx.arc(x, y, 3.5, 0, 7); mctx.fill();
  }
  for (const k of G.karts) {
    if (k.isPlayer || k.remote) continue;
    const [x, y] = MM.f(k.x, k.z); mctx.fillStyle = hexCol(k.helmet ?? 0xffffff);
    mctx.beginPath(); mctx.arc(x, y, 3.2, 0, 7); mctx.fill(); mctx.strokeStyle = '#000'; mctx.lineWidth = 1; mctx.stroke();
  }
  const arrows = G.humans.map(h => [h.kart, h.i === 0 ? '#ff2020' : '#3b82ff']);
  for (const r of G.remotes) arrows.unshift([r, hexCol(r.helmet ?? 0x3b82ff)]);
  for (const [p, col] of arrows) {
    const [x, y] = MM.f(p.x, p.z);
    mctx.save(); mctx.translate(x, y); mctx.rotate(p.h);
    mctx.fillStyle = col; mctx.strokeStyle = '#fff'; mctx.lineWidth = 1.5;
    mctx.beginPath(); mctx.moveTo(7, 0); mctx.lineTo(-5, 4.5); mctx.lineTo(-3, 0); mctx.lineTo(-5, -4.5); mctx.closePath(); mctx.fill(); mctx.stroke();
    mctx.restore();
  }
}

function standings() {
  if (G.online && G.opts.mode === 'practice') {
    // egalitate la cel mai bun tur: castiga cine a terminat primul; ordinea e aceeasi pe ambele telefoane
    // la milisecunda, ca pe toate telefoanele (timpii celorlalti vin rotunjiti)
    const ms = t => Math.round(t * 1000), ft = k => (k.finished ? ms(k.finishTime) : Infinity);
    return G.karts.slice().sort((a, b) => (ms(a.best) - ms(b.best)) || (ft(a) - ft(b)) || (b.progress - a.progress) || (a.num < b.num ? -1 : 1));
  }
  const fin = G.finishOrder.slice();
  if (G.online) fin.sort((a, b) => (Math.round(a.finishTime * 1000) - Math.round(b.finishTime * 1000)) || (a.num < b.num ? -1 : 1));   // timpii se masoara pe fiecare telefon, de la START
  const rest = G.karts.filter(k => !k.finished).sort((a, b) => b.progress - a.progress);
  return fin.concat(rest);
}
const wrongWay = p => {
  const s = S[p.idx];
  return G.state === 'race' && Math.cos(p.h) * s.tx + Math.sin(p.h) * s.tz < -0.4 && Math.abs(p.vF) > 1.5;
};
const curLap = p => ((G.state === 'race' || G.state === 'finished') && p.lap >= 0 && !p.finished ? G.time - p.lapStart : 0);
let hudT = 0;
function updateHUD(dt) {
  const p = G.player; if (!p) return;
  const st = standings();
  const practice = G.opts.mode === 'practice' && !G.online;   // online are mereu un numar fix de tururi
  const bestDuel = G.online && G.opts.mode === 'practice';
  const lapTxt = k => { const n = Math.max(1, k.lap + 1); return practice ? String(n) : Math.min(n, G.opts.laps) + '/' + G.opts.laps; };
  if (split()) {
    hudT -= dt; if (hudT > 0) return; hudT = 0.06;
    for (const h of G.humans) {
      const k = h.kart, el = $('ph' + h.i);
      el.querySelector('.pp').textContent = practice ? '' : (k.finished ? 'GATA ' : '') + (st.indexOf(k) + 1) + '/' + G.karts.length;
      el.querySelector('.pl').textContent = 'TUR ' + lapTxt(k);
      el.querySelector('.ps').innerHTML = Math.round(Math.abs(k.vF || 0) * 3.6) + ' <small>km/h</small>';
      el.querySelector('.pt').textContent = k.finished ? fmt(k.finishTime) : fmt(curLap(k)).replace('--:--.---', '0:00.000') + '  (best ' + fmt(k.best) + ')';
      el.querySelector('.pb div').style.width = (k.boost / BOOST_PER_LAP * 100) + '%';
      el.classList.toggle('on', k.boosting);
      el.querySelector('.pw').textContent = wrongWay(k) ? '⚠ SENS GREȘIT' : '';
    }
    return;
  }
  $('hSpd').textContent = Math.round(Math.abs(p.vF || 0) * 3.6);
  $('hBoost').textContent = p.boost.toFixed(1) + ' s';
  $('boostFill').style.width = (p.boost / BOOST_PER_LAP * 100) + '%';
  $('boostWrap').classList.toggle('on', p.boosting);
  hudT -= dt; if (hudT > 0) return; hudT = 0.1;
  $('hPos').textContent = practice ? '—' : (st.indexOf(p) + 1) + '/' + G.karts.length;
  $('hLap').textContent = lapTxt(p);
  const cur = curLap(p);
  $('hCur').textContent = cur > 0 ? fmt(cur) : '0:00.000';
  $('hLast').textContent = fmt(p.lapTimes[p.lapTimes.length - 1]);
  $('hBest').textContent = fmt(p.best);
  $('hRec').textContent = fmt(getRecord());
  if (ghostOn()) {
    const el = $('hDelta');
    if (ghost.data && cur > 1) {
      const dlt = cur - ghostTimeAt(p.sPos);
      el.textContent = (dlt >= 0 ? '+' : '−') + Math.abs(dlt).toFixed(2) + ' s';
      el.className = 'delta mono ' + (dlt < 0 ? 'neg' : 'pos');
    } else { el.textContent = ghost.data ? '—' : 'fă un tur complet'; el.className = 'delta'; }
  }
  const board = $('board');
  if (practice) { board.classList.add('hide'); }
  else {
    board.classList.remove('hide');
    const lead = st[0];
    board.innerHTML = st.map((k, i) => {
      let gap = '';
      if (bestDuel) gap = fmt(k.best);
      else if (i > 0) {
        if (k.finished) gap = fmt(k.finishTime).replace(/^0:/, '');
        else { const dl = (lead.progress - k.progress) / LEN; gap = dl >= 1 ? '+' + Math.floor(dl) + ' tur' : '+' + ((lead.progress - k.progress) / Math.max(8, Math.abs(k.vF || 8))).toFixed(1); }
      }
      return `<div class="r${k.isPlayer ? ' me' : ''}"><span class="p">${i + 1}</span><span class="n">#${k.num} ${k.name}</span><span class="g mono">${gap}</span></div>`;
    }).join('');
  }
  if (wrongWay(p) && msgTimer <= 0) showMsg('⚠ SENS GREȘIT', 'warn');
  else if (msgTimer <= 0 && $('msg').className === 'warn') showMsg('');
}

function showResults() {
  G.state = 'results'; syncTouch();
  const st = standings();
  const practice = G.opts.mode === 'practice';
  const rows = st.map((k, i) => {
    const t = practice ? k.lapTimes.length + ' tururi' + (k.gone ? ' (ieșit)' : '') : k.gone && !k.finished ? 'IEȘIT' : k.finished ? fmt(k.finishTime) : (k.progress > 0 ? '+' + Math.max(1, Math.ceil((G.opts.laps * LEN - k.progress) / LEN)) + ' tur' : 'DNF');
    return `<tr class="${k.isPlayer ? 'me' : ''}"><td>${i + 1}</td><td>#${k.num} ${k.name}</td><td class="mono">${t}</td><td class="mono">${fmt(k.best)}</td></tr>`;
  }).join('');
  const laps = G.humans.map(h => {
    const p = h.kart;
    return `<div style="margin-top:6px">${split() ? '<b>' + p.name + ':</b> ' : ''}` + p.lapTimes.map((t, i) => `<span style="margin-right:12px">T${i + 1}: <b class="mono" style="color:${t === p.best ? '#7f7' : '#ddd'}">${fmt(t)}</b></span>`).join('') + '</div>';
  }).join('');
  $('resTitle').textContent = 'REZULTATE · ' + G.humans.map(h => (split() ? h.kart.name + ' ' : '') + 'LOCUL ' + (st.indexOf(h.kart) + 1)).join(' · ');
  $('resBody').innerHTML = `<table><tr><th>POZ</th><th>PILOT</th><th>TIMP</th><th>CEL MAI BUN TUR</th></tr>${rows}</table><div class="rec" style="margin-top:12px">${laps}</div>`;
  $('results').classList.remove('hide'); $('hud').classList.add('hide');
  netResults();
}

// ============================================================ meniu
function syncMenu() {
  document.querySelectorAll('.seg').forEach(seg => {
    const k = seg.dataset.k;
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('sel', String(G.opts[k]) === b.dataset.v));
  });
  const pr = G.opts.mode === 'practice';
  $('optLaps').classList.toggle('hide', pr); $('optOpp').classList.toggle('hide', pr); $('optDiff').classList.toggle('hide', pr);
  $('optGhost').classList.toggle('hide', !pr || G.opts.players === 2);
  $('keys2').classList.toggle('hide', G.opts.players !== 2);
  $('recLine').textContent = 'Recordul tău pe ' + KART_SPECS[G.opts.kart].name + ': ' + fmt(getRecord());
}
document.querySelectorAll('.seg').forEach(seg => seg.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const k = seg.dataset.k, v = b.dataset.v;
  G.opts[k] = isNaN(+v) ? v : +v; LS.set('vmax.opts', JSON.stringify(G.opts)); syncMenu();
  if (k === 'gfx') { fxApply(); resize(); }
}));
function toMenu() {
  if (G.online || NET.peer || NET.mq || NET.conn) netLeave();
  clearKarts(); G.player = null; G.state = 'menu'; G.paused = false; ghost.vis.group.visible = false;
  ['hud', 'pause', 'results'].forEach(id => $(id).classList.add('hide'));
  $('menu').classList.remove('hide'); syncMenu(); syncTouch(); resize();
}
// in practica "Termina" duce la rezultate; in cursa, restart
function endPractice() { if (G.opts.mode === 'practice') { G.paused = false; $('pause').classList.add('hide'); showResults(); } }
$('btnStart').onclick = () => { if (G.touch) goFullscreen(true); initAudio(); AUD.ctx?.resume(); startRace(); };
$('btnResume').onclick = () => togglePause();
$('btnRestart').onclick = () => { if (!G.online) startRace(); };
$('btnMenu').onclick = () => { if (G.online) toMenu(); else if (G.opts.mode === 'practice' && G.player && G.player.lapTimes.length) endPractice(); else toMenu(); };
$('btnMenu2').onclick = toMenu;
$('btnAgain').onclick = () => { if (G.online) netRematch(); else startRace(); };

// ============================================================ bucla principala
function updateKartVisual(k, dt) {
  const g = k.vis.group;
  g.position.set(k.x, k.y + 0.03, k.z);
  const s = S[k.idx];
  const pitch = Math.atan(s.slope * (Math.cos(k.h) * s.tx + Math.sin(k.h) * s.tz));
  g.rotation.order = 'YZX'; g.rotation.set(0, -k.h, pitch);
  k.steerVis += ((k.inp.steer || 0) - k.steerVis) * Math.min(1, dt * 12);
  k.wheelRot += (k.vF || 0) * dt / 0.135;
  for (const w of k.vis.wheels) { w.spin.rotation.z = -k.wheelRot; if (w.front) w.piv.rotation.y = -k.steerVis * 0.45; }
  k.vis.steerSpin.rotation.x = k.steerVis * 1.6;
}

let menuAng = 0;
function menuCamera(dt) {
  menuAng += dt * 0.06;
  const cx = (BOUNDS.x0 + BOUNDS.x1) / 2, cz = (BOUNDS.z0 + BOUNDS.z1) / 2;
  camera.position.set(cx + Math.cos(menuAng) * 75, 42, cz + Math.sin(menuAng) * 60);
  camera.aspect = innerWidth / innerHeight; camera.fov = portraitFov(55, camera.aspect); camera.updateProjectionMatrix();
  camera.lookAt(cx, 0, cz);
}

const FIXED = 1 / 120;
function simStep(hInps) {
  G.time += FIXED;
  if (G.state === 'countdown') {
    G.cd += FIXED;
    const n = Math.min(5, Math.floor(G.cd));
    if (n > G.lightsShown) { G.lightsShown = n; [...$('lights').children].forEach((l, i) => l.classList.toggle('on', i < n)); beep(520, 0.2); }
    if (G.cd >= G.goAt) {
      G.state = 'race'; G.raceStart = G.time;
      [...$('lights').children].forEach(l => l.classList.remove('on'));
      setTimeout(() => $('lights').classList.add('hide'), 900);
      flash('START!', '', 1.1); beep(980, 0.45, 0.3);
    }
  }
  const racing = G.state === 'race' || G.state === 'finished';
  for (const k of G.karts) {
    if (k.remote) continue;   // kartul prietenului vine prin retea (netTick)
    const hin = k.isPlayer && hInps ? hInps[k.hIdx] : null;
    let inp = (hin && !k.finished) ? { ...hin } : aiInput(k);
    if (!racing) inp = { throttle: 0, brake: 0, steer: inp.steer, boost: false };
    if (!k.isPlayer && k.finished) { inp.throttle = Math.min(inp.throttle, 0.4); inp.boost = false; }
    k.inp = inp;
    stepKart(k, inp, FIXED);
    if (!racing) { k.vx = k.vz = 0; k.vF = 0; }
    if (!hin) {
      if (racing && Math.abs(k.vF) < 1) { k.stuck += FIXED; if (k.stuck > 2.5) respawn(k); } else k.stuck = 0;
    }
  }
  collideKarts(G.karts);
  for (const k of G.karts) locate(k);
  if (G.player && racing) ghostRecord(G.player);
  if (G.state === 'finished' && ((!G.online && G.karts.every(k => k.finished)) || G.time > G.resultsAt)) showResults();
}
G.start = startRace;
G.sim = (sec) => { for (let t = 0; t < sec && G.state !== 'results'; t += FIXED) simStep(null); return G.state; };
G.ghost = ghost;

function render() {
  const w = innerWidth, h = innerHeight;
  if (!split() || G.state === 'menu' || G.state === 'results' || G.state === 'debug') {
    renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h);
    const cock = G.humans[0] && G.humans[0].camMode === 2 && G.state !== 'debug';
    if (G.humans[0]) { const v = G.humans[0].kart.vis; v.head.visible = v.torso.visible = !cock; }
    fxRender(camera); return;
  }
  renderer.setScissorTest(true);
  for (const hm of G.humans) {
    const y = hm.i === 0 ? Math.floor(h / 2) : 0, hh = hm.i === 0 ? h - Math.floor(h / 2) : Math.floor(h / 2);
    renderer.setViewport(0, y, w, hh); renderer.setScissor(0, y, w, hh);
    hm.cam.aspect = w / hh; hm.cam.updateProjectionMatrix();
    for (const o of G.humans) { const v = o.kart.vis; v.head.visible = v.torso.visible = !(o === hm && o.camMode === 2); }
    fxPoints(hm.cam, hh); renderer.render(scene, hm.cam);
  }
}

let acc = 0, last = performance.now();
let frameErr = false;
function frame(now) {
  requestAnimationFrame(frame);
  try { frameBody(now); } catch (e) {
    if (!frameErr) { frameErr = true; console.error(e); setSub('Eroare: ' + e.message, 8); }
  }
}
function frameBody(now) {
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (QS.has('fast')) dt = 0.05; // doar pentru teste automate
  if (G.state === 'debug') { render(); return; }
  if (G.state === 'menu') { menuCamera(dt); fxUpdate(dt); render(); return; }
  if (G.paused || G.state === 'results') { render(); return; }

  if (msgTimer > 0) { msgTimer -= dt; if (msgTimer <= 0) showMsg(''); }
  if (subTimer > 0) { subTimer -= dt; if (subTimer <= 0) setSub(''); }

  acc += dt;
  const hInps = QS.has('autopilot') ? null : G.humans.map(h => humanInput(h, dt));
  while (acc >= FIXED) { acc -= FIXED; simStep(hInps); }
  if (G.online) netTick(dt);
  for (const k of G.karts) updateKartVisual(k, dt);
  fxUpdate(dt);
  updateGhost(dt);
  for (const h of G.humans) updateCamera(h, dt);
  if (G.humans.length) updateAudio(G.humans.reduce((a, b) => Math.abs(b.kart.vF) > Math.abs(a.kart.vF) ? b : a).kart);
  updateHUD(dt);
  drawMinimap();
  render();
}

function resize() {
  if (!G.booted) return;   // inainte de boot.js (ex. ecran tactil detectat la incarcare)
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, fxPixelRatio()));
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  fxResize(w, h);
}
