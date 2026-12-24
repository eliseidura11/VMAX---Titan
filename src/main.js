import * as THREE from 'three';
import { buildTrackSamples } from './trackgeom.js';
import { DECOR_LANES } from './trackdata.js';
import { KART_SPECS, FEELS, physSpread, physWorld, physReset, physStep, physLocate, physProfile, physDrive, steerLimit, flyingStart } from './physics.js';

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
const PW = physWorld(TR);              // lumea fizicii: linie de cursa, aderenta, compresii
// mod VMAX: boost permanent (doar offline; online toti au 6 s pe tur)
const vmaxMode = () => G.opts.boostMode === 'vmax' && !G.online;

// ============================================================ randare
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c0d0f);
scene.fog = new THREE.FogExp2(0x1a1c20, 0.0085);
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
  constructor() { this.p = []; this.uv = []; this.c = []; this.n = []; }
  // nr = [normala la a si d, normala la b si c]: suprafete curbe netede (altfel reflexiile se vad in trepte)
  quad(a, b, c, d, uv = [0, 0, 1, 0, 1, 1, 0, 1], col = null, nr = null) {
    if (nr) {
      const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], q = nr[0];
      const [na, nb] = nr, flip = (e[1] * f[2] - e[2] * f[1]) * q[0] + (e[2] * f[0] - e[0] * f[2]) * q[1] + (e[0] * f[1] - e[1] * f[0]) * q[2] < 0;
      if (flip) { [b, d] = [d, b]; uv = [uv[0], uv[1], uv[6], uv[7], uv[4], uv[5], uv[2], uv[3]]; this.n.push(...na, ...na, ...nb, ...na, ...nb, ...nb); }
      else this.n.push(...na, ...nb, ...nb, ...na, ...nb, ...na);
    }
    this.p.push(...a, ...b, ...c, ...a, ...c, ...d);
    const u = uv; this.uv.push(u[0], u[1], u[2], u[3], u[4], u[5], u[0], u[1], u[4], u[5], u[6], u[7]);
    if (col) for (let k = 0; k < 6; k++) this.c.push(col[0], col[1], col[2]);
  }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.n.length === this.p.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); else g.computeVertexNormals();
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

/*SURFACES*/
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

// arc elicoidal real (sarma rasucita), prins intre doua talere, ca arcurile din spatele parapetilor de la pista
function springGeo() {
  const low = matchMedia('(pointer: coarse)').matches, turns = 5.5, R = 0.115, L = 0.46, seg = low ? 44 : 72, rad = low ? 4 : 6, r = 0.019;
  const pos = [], nor = [], uv = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, e = Math.min(1, t / 0.09, (1 - t) / 0.09), a = t * turns * 2 * Math.PI, z = -L / 2 + r + (L - 2 * r) * (e < 1 ? (t < 0.5 ? t * t / 0.18 : 1 - (1 - t) ** 2 / 0.18) : t);
    const cx = Math.cos(a), cy = Math.sin(a);
    for (let j = 0; j <= rad; j++) {
      const b = j / rad * 2 * Math.PI, n = Math.cos(b), m = Math.sin(b);
      pos.push(cx * (R + r * n), cy * (R + r * n), z + r * m); nor.push(cx * n, cy * n, m); uv.push(0, 0);
      if (i < seg && j < rad) { const q = i * (rad + 1) + j; idx.push(q, q + 1, q + rad + 1, q + 1, q + rad + 2, q + rad + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

function buildLane(SS, closed) {
  const { n, get, P, ELEV } = laneHelpers(SS, closed);
  const segs = closed ? n : n - 1;
  const grp = new THREE.Group(); scene.add(grp);
  const up = i => { const q = get(i), l = 1 / Math.hypot(1, q.slope || 0); return [-q.tx * (q.slope || 0) * l, l, -q.tz * (q.slope || 0) * l]; };
  // asfalt
  {
    const qb = new QB();
    for (let i = 0; i < segs; i++) {
      const v0 = i * DS / 9, v1 = (i + 1) * DS / 9, nu = [up(i), up(i + 1)];
      qb.quad(P(i, -HW, 0.03), P(i + 1, -HW, 0.03), P(i + 1, HW, 0.03), P(i, HW, 0.03), [0, v0, 0, v1, 1, v1, 1, v0], null, nu);
    }
    grp.add(qb.mesh(MAT.road));
  }
  // linia alba de margine + bordurile: rosu/alb la interiorul virajului, rosu plin la exterior.
  // Bordura se ingusteaza la capete, iar linia alba ii urmeaza marginea (ca la pista reala)
  const cs = new Float32Array(n);
  for (let i = 0; i < n; i++) { let a = 0, w = 0; for (let o = -10; o <= 10; o++) { const q = 11 - Math.abs(o); a += get(i + o).curv * q; w += q; } cs[i] = a / w; }
  const C = i => cs[closed ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i))];
  {
    const qb = new QB(), RED = [0.52, 0.016, 0.013], WHITE = [0.6, 0.6, 0.59], sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const kerb = (i, side) => { const c = C(i) * side; return c > 0 ? sm(1 / 30, 1 / 13, c) : 0.62 * sm(1 / 24, 1 / 11, -c); };
    for (const side of [-1, 1]) for (let i = 0; i < segs; i++) {
      const k0 = kerb(i, side), k1 = kerb(i + 1, side), e0 = side * (HW - 0.3 - 0.78 * k0), e1 = side * (HW - 0.3 - 0.78 * k1), lw = side * 0.11, nu = [up(i), up(i + 1)], v0 = i * DS / 4, v1 = (i + 1) * DS / 4;
      qb.quad(P(i, e0 - lw, 0.042), P(i, e0, 0.042), P(i + 1, e1, 0.042), P(i + 1, e1 - lw, 0.042), [0, v0, 0.06, v0, 0.06, v1, 0, v1], WHITE, nu);
      if (k0 < 0.02 && k1 < 0.02) continue;
      const inner = C(i) * side > 0, col = inner ? (Math.floor(i * DS / 1.0) % 2 ? RED : WHITE) : RED, o = side * (HW - 0.06), g0 = e0 + side * 0.015, g1 = e1 + side * 0.015;
      if (Math.abs(o) > Math.abs(g0)) qb.quad(P(i, g0, 0.041), P(i, o, 0.041), P(i + 1, o, 0.041), P(i + 1, g1, 0.041), [0.1, v0, 0.5, v0, 0.5, v1, 0.1, v1], col, nu);
    }
    grp.add(qb.mesh(MAT.paint));
  }
  // parapete: panou subtire de plastic negru; la etaj, sticla deasupra
  const H = WALL_H, GH = 1.15, TH = 0.035;
  {
    const qs = MAT.walls.map(() => new QB()), qbTop = new QB(), qbGlass = new QB(), qbRail = new QB();
    for (const side of [-1, 1]) {
      const dIn = side * (HW + 0.05), dOut = side * (HW + 0.05 + TH), gl = side * (HW + 0.2);
      const nrm = (i, q) => { const s = get(i); return [s.rx * side * q, 0, s.rz * side * q]; };
      for (let i = 0; i < segs; i++) {
        const u0 = i * DS / WALL_U, u1 = (i + 1) * DS / WALL_U, tight = -C(i) * side > 0.062;
        const kind = tight ? 2 : Math.sin(Math.floor(i * DS / WALL_U / 4) * 12.9 + side * 4) > -0.25 ? 1 : 0;
        const inner = [P(i, dIn, 0), P(i + 1, dIn, 0), P(i + 1, dIn, H), P(i, dIn, H)];
        const outer = [P(i, dOut, 0), P(i + 1, dOut, 0), P(i + 1, dOut, H), P(i, dOut, H)];
        const fl = [-u0, 0, -u1, 0, -u1, 1, -u0, 1], nf = [u0, 0, u1, 0, u1, 1, u0, 1];
        qs[kind].quad(...inner, kind !== 2 && side > 0 ? fl : nf, null, [nrm(i, -1), nrm(i + 1, -1)]);   // ca textul sa nu apara in oglinda
        qs[0].quad(...outer, side < 0 ? fl : nf, null, [nrm(i, 1), nrm(i + 1, 1)]);
        qbTop.quad(P(i, dIn, H), P(i + 1, dIn, H), P(i + 1, dOut, H), P(i, dOut, H));
        if (ELEV(i)) {
          qbGlass.quad(P(i, gl, H - 0.1), P(i + 1, gl, H - 0.1), P(i + 1, gl, H + GH), P(i, gl, H + GH), nf, null, [nrm(i, -1), nrm(i + 1, -1)]);
          for (let a = 0; a < 8; a++) { const A = a * Math.PI / 4, B = A + Math.PI / 4, r = 0.026, c = H + GH + 0.02, R = i2 => [Math.cos(A) * side, Math.sin(A)].concat([Math.cos(B) * side, Math.sin(B)]), n0 = (i2, w) => { const s = get(i2), q = R(i2), d = w ? q[2] : q[0], y = w ? q[3] : q[1]; return [s.rx * d, y, s.rz * d]; };
            const q = R(i); qbRail.quad(P(i, gl + q[0] * r, c + q[1] * r), P(i + 1, gl + q[0] * r, c + q[1] * r), P(i + 1, gl + q[2] * r, c + q[3] * r), P(i, gl + q[2] * r, c + q[3] * r), [0, 0, 1, 0, 1, 1, 0, 1], null, [n0(i, 0), n0(i + 1, 0)]); }
        }
      }
    }
    qs.forEach((q, k) => { if (q.p.length) grp.add(q.mesh(MAT.walls[k])); }); grp.add(qbTop.mesh(MAT.wallTop)); if (qbRail.p.length) grp.add(qbRail.mesh(MAT.steel));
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
  // in spatele parapetului: arcuri rosii prinse in console negre, alternate cu blocuri hexagonale (ca in poze)
  {
    const bumpers = [], hexes = [], posts = [];
    const blocked = (x, y, z, r) => ROAD_PTS.some(p => Math.abs(p[1] - y) < 1.5 && (p[0] - x) ** 2 + (p[2] - z) ** 2 < (HW + r) ** 2);
    for (const side of [-1, 1]) {
      let q = 0;
      for (let i = 0; i < n; i += Math.round(1.5 / DS)) {
        const s = get(i);
        if (ELEV(i)) continue;
        const at = d => ({ x: s.x + s.rx * side * d, y: s.y, z: s.z + s.rz * side * d }), h = Math.atan2(s.tz, s.tx) + (side < 0 ? Math.PI : 0), hexRun = Math.floor(i * DS / 13) % 3 === 1;
        if (hexRun) { const a = at(HW + 0.42); if (q++ % 2 === 0 && !blocked(a.x, s.y, a.z, 0.36)) hexes.push({ ...a, h }); continue; }
        const a = at(HW + 0.62); if (blocked(a.x, s.y, a.z, 0.2)) continue;
        bumpers.push({ x: s.x + s.rx * side * (HW + 0.09), y: s.y, z: s.z + s.rz * side * (HW + 0.09), h });
      }
      for (let i = 0; i < n; i += Math.round(2.4 / DS)) {
        if (!ELEV(i)) continue; const s = get(i);
        posts.push({ x: s.x + s.rx * side * (HW + 0.24), y: s.y, z: s.z + s.rz * side * (HW + 0.24) });
      }
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    const inst = (geo, mat, list) => {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((b, k) => { q.setFromAxisAngle(up, -(b.h || 0)); m4.compose(new THREE.Vector3(b.x, b.y, b.z), q, sc); im.setMatrixAt(k, m4); });
      im.computeBoundingSphere(); grp.add(im); return im;
    };
    if (bumpers.length) {
      inst(springGeo().translate(0, 0.33, 0.23), MAT.bumper, bumpers);                             // z = in afara pistei
      for (const e of [0.008, 0.452]) { const pGeo = new THREE.CylinderGeometry(0.135, 0.135, 0.02, 16); pGeo.rotateX(Math.PI / 2); pGeo.translate(0, 0.33, e); inst(pGeo, MAT.post, bumpers); }
      // consola: placa verticala cu contrafisa oblica, prinsa in podea
      const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0, 0.5); sh.lineTo(0.05, 0.5); sh.lineTo(0.26, 0.02); sh.lineTo(0.26, 0); sh.closePath();
      const cGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: false }); cGeo.translate(0, 0, -0.1); cGeo.rotateY(-Math.PI / 2); cGeo.translate(0, 0, 0.465);
      inst(cGeo, MAT.post, bumpers);
    }
    if (hexes.length) {
      const pr = [[0, 0], [0.285, 0], [0.285, 0.36], [0.235, 0.42], [0, 0.42]].map(p => new THREE.Vector2(...p)), hg = new THREE.LatheGeometry(pr, 6).toNonIndexed(); hg.computeVertexNormals();
      inst(hg, MAT.hex, hexes);
    }
    if (posts.length) inst(new THREE.BoxGeometry(0.055, WALL_H + 1.25, 0.055).translate(0, (WALL_H + 1.25) / 2, 0), MAT.post, posts);
  }
  // structura etajului: placa, fata laterala, stalpi
  {
    const qbB = new QB(), qbF = new QB();
    const E = HW + 0.32, T = 0.5;
    for (let i = 0; i < segs; i++) {
      if (!ELEV(i) && !ELEV(i + 1)) continue;
      qbB.quad(P(i, -E, -T), P(i, E, -T), P(i + 1, E, -T), P(i + 1, -E, -T));
      for (const side of [-1, 1]) qbF.quad(P(i, side * E, -T), P(i + 1, side * E, -T), P(i + 1, side * E, 0.03), P(i, side * E, 0.03));
      for (const side of [-1, 1]) for (const y of [-T, -0.02]) { const e = side * (E + 0.09); qbF.quad(P(i, side * E, y), P(i + 1, side * E, y), P(i + 1, e, y), P(i, e, y)); qbF.quad(P(i, e, y), P(i + 1, e, y), P(i + 1, e, y + 0.025), P(i, e, y + 0.025)); qbF.quad(P(i, side * E, y + 0.025), P(i + 1, side * E, y + 0.025), P(i + 1, e, y + 0.025), P(i, e, y + 0.025)); if (i % 5 === 0) qbF.quad(P(i, side * E, -T), P(i, e, -T), P(i, e, 0), P(i, side * E, 0)); }
      for (const side of [-1, 1]) qbB.quad(P(i, side * HW, 0.02), P(i, side * E, 0.02), P(i + 1, side * E, 0.02), P(i + 1, side * HW, 0.02));
    }
    if (qbB.p.length) { grp.add(qbB.mesh(MAT.deck)); grp.add(qbF.mesh(MAT.fascia)); }
    // lampi sub pod, ca banda de dedesubt sa fie luminata
    const lamps = [];
    for (let i = 0; i < n; i += Math.round(5 / DS)) { const s = get(i); if (s.y > 2.5) lamps.push(s); }
    if (lamps.length) {
      const lg = new THREE.BoxGeometry(1.5, 0.05, 0.07);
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
        pillars.push({ x, z, h: s.y - T, a: -Math.atan2(s.tz, s.tx) });
      }
    }
    if (pillars.length) {
      // stalpii podului: profil H din otel, placa de baza cu suruburi, placa sus si o manta de protectie la nivelul kartului
      const bx = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), W = 0.3, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      const beam = mergeGeo([bx(W, 1, 0.024, 0, 0.5, W / 2 - 0.012), bx(W, 1, 0.024, 0, 0.5, -W / 2 + 0.012), bx(0.018, 1, W - 0.04, 0, 0.5, 0)]);
      const foot = mergeGeo([bx(0.5, 0.03, 0.5, 0, 0.015, 0), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => new THREE.CylinderGeometry(0.024, 0.024, 0.035, 6).translate(i * 0.2, 0.045, j * 0.2)), bx(0.016, 0.16, 0.1, 0, 0.11, W / 2 + 0.05), bx(0.016, 0.16, 0.1, 0, 0.11, -W / 2 - 0.05)]);
      const top = bx(0.46, 0.03, 0.46, 0, -0.015, 0), pad = new THREE.CylinderGeometry(0.245, 0.245, 0.95, 20).translate(0, 0.52, 0);
      for (const [geo, mat, f] of [[beam, MAT.pillar, p => [0, p.h]], [foot, MAT.steel, () => [0, 1]], [top, MAT.pillar, p => [p.h, 1]], [pad, MAT.hex, () => [0, 1]]]) {
        const pm = new THREE.InstancedMesh(geo, mat, pillars.length);
        pillars.forEach((p, k) => { const [y, sy] = f(p); m4.compose(new THREE.Vector3(p.x, y, p.z), q.setFromAxisAngle(up, p.a), new THREE.Vector3(1, sy, 1)); pm.setMatrixAt(k, m4); });
        grp.add(pm);
      }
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
  const white = worn(new THREE.MeshStandardMaterial({ color: 0xc4c4c1, roughness: 0.6 }), { k: 0.7 });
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
      new THREE.MeshStandardMaterial({ map: textTex(String(k + 1), { w: 128, h: 128, color: '#c4c4c1', font: 'bold 90px Arial' }), roughness: 0.6, transparent: true }));
    num.rotation.set(-Math.PI / 2, 0, -h - Math.PI / 2);
    num.position.set(s.x + s.tx * 0.4 + s.rx * (lat + Math.sign(lat) * 1.35), s.y + 0.05, s.z + s.tz * 0.4 + s.rz * (lat + Math.sign(lat) * 1.35));
    scene.add(num);
  }
  // text VMAX pictat pe linia dreapta
  const vt = textTex('VMAX', { w: 512, h: 160, color: 'rgba(235,235,235,0.85)', font: 'italic 900 140px Arial Black, Arial' });
  const vm = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.6), new THREE.MeshStandardMaterial({ map: vt, roughness: 0.6, transparent: true, depthWrite: false }));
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

/*HALL*/

// ---------------- lumini
const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x2a2826, 0.3); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.3); sun.position.set(15, 40, 10); scene.add(sun);

// ============================================================ kartul 3D
const shadowTex = canvasTex(256, 180, (g, w, h) => {               // umbra de contact: forma kartului, moale la margini
  g.clearRect(0, 0, w, h); g.shadowColor = 'rgba(0,0,0,.95)'; g.fillStyle = '#000';
  for (const [b, m] of [[34, 40], [16, 34]]) { g.shadowBlur = b; g.shadowOffsetX = 1000; g.beginPath(); g.roundRect(m - 1000, m, w - 2 * m, h - 2 * m, 22); g.fill(); }
}, false);
const BLOB_MAT = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
const KLED_W = new THREE.MeshBasicMaterial({ color: 0xffffff, name: 'hdr:4' });
const KLED_R = new THREE.MeshBasicMaterial({ color: 0xff0000, name: 'hdr:1.8' });
// farurile RSX2: siruri de LED-uri albe (puncte)
const KLED_DOT = new THREE.MeshBasicMaterial({ name: 'hdr:4', transparent: true, map: canvasTex(256, 32, (g, w, h) => {
  g.fillStyle = '#0a0a0c'; g.fillRect(0, 0, w, h);
  for (let k = 0; k < 9; k++) { const x = 18 + k * 27.5; const gr = g.createRadialGradient(x, h / 2, 1, x, h / 2, 11); gr.addColorStop(0, '#fff'); gr.addColorStop(0.55, '#e8f0ff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, h / 2, 11, 0, 7); g.fill(); }
}, false) });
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

// makeKart(...) e in src/kart.js (modelul Sodi RSX2)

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
    physReset(this); this.boost = this.spec.boost; this.boosting = false; this.sect = []; this.cpN = 0; this.lapsLog = [];
    this.lap = -1; this.lapTimes = []; this.best = Infinity; this.finished = false; this.finishTime = 0;
    this.lapStart = 0; this.steerVis = 0; this.wheelRot = 0; this.slip = 0; this.impact = 0;
    this.stuck = 0; this.avoid = 0; this.inp = { throttle: 0, brake: 0, steer: 0, boost: false };
    this.vF = 0;
  }
  place(idx, lat) {
    const s = S[idx];
    this.x = s.x + s.rx * lat; this.z = s.z + s.rz * lat; this.y = s.y;
    this.h = Math.atan2(s.tz, s.tx); this.idx = idx; this.d = lat; physReset(this);
    physLocate(PW, this); this.prevS = this.sPos;
  }
}

// punctele de cronometrare: 6 pe tur; la fiecare al doilea se inchide un sector (S1, S2, S3 = linia)
const CPS = [1, 2, 3, 4, 5].map(n => n * LEN / 6);
function stepKart(k, inp, dt) {
  if (k.isPlayer) k.feel = FEELS[G.opts.feel] || FEELS.agil;
  const racing = G.state === 'race' || G.state === 'finished';
  k.boosting = !!(inp.boost && k.spec.boost && (k.boost > 0 || vmaxMode()) && racing && !k.finished && inp.throttle > 0.2 && !(inp.brake > 0.02));
  physStep(PW, k, inp, dt, vmaxMode());
  if (k.wallT > 0) { k.wallT -= dt; k.hits = (k.hits || 0) + dt; }
  // trecerea prin puncte: interpolam in interiorul pasului, deci timpul e exact la miime, nu la pasul de simulare
  let delta = k.sPos - k.prevS;
  if (delta < -LEN / 2) {
    const f = (LEN - k.prevS) / Math.max(1e-6, delta + LEN);
    k.tCross = G.time - dt * (1 - clamp(f, 0, 1)); k.lap++; onCross(k); k.cpN = 0; k.sect = []; k.cpT = [];
  } else if (delta > LEN / 2) k.lap--;
  else if (k.lap >= 0 && k.cpN < 5 && delta > 0 && k.prevS < CPS[k.cpN] && k.sPos >= CPS[k.cpN]) {
    const t = G.time - dt * (1 - (CPS[k.cpN] - k.prevS) / delta) - k.lapStart;
    (k.cpT ||= [])[k.cpN++] = t; if (k.isPlayer) onCheckpoint(k, k.cpN, t);
  }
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
  let blocked = 0, want = 0, near = 9;                                       // depasire / evitare
  for (const o of G.karts) {
    if (o === k || Math.abs(o.y - k.y) > 1.6) continue;
    let ds = o.sPos - k.sPos; if (ds < -LEN / 2) ds += LEN; if (ds > LEN / 2) ds -= LEN;
    if (ds > 0 && ds < 7) {
      const lat = o.d - k.d;
      if (Math.abs(lat) < 1.5) { want = lat > 0 ? -1 : 1; if (o.d > HW - 2) want = -1; if (o.d < -HW + 2) want = 1; if (ds < 3.4 && (o.vF || 0) < v + 0.5) { blocked = 1; near = Math.min(near, ds); } }
    }
  }
  k.avoid += ((want ? want * 1.5 : 0) - k.avoid) * 0.015;
  // boost-ul se foloseste in aceleasi zone ca in turul de referinta
  const boost = !!k.spec.boost && k.lap >= 0 && !blocked && (vmaxMode() || (k.boost > 0 && k.drv.b.some(([a, l]) => k.sPos >= a && k.sPos < a + l)));
  // pneuri reci si trafic: putin mai prudent
  k.drv.pace = k.basePace * (0.955 + 0.045 * k.warm) * (want ? 0.97 : 1);
  const i = physDrive(PW, k, k.drv, boost, k.laneBias + k.avoid);
  if (blocked) { i.throttle *= 0.3; if (near < 2.3) i.brake = Math.max(i.brake, 0.25); }
  return i;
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
  AUD.sq.gain.setTargetAtTime(on ? clamp(((k.sq ?? k.slip) - 0.9) * 0.045, 0, 0.17) : 0, t, 0.05);
  AUD.wind.gain.setTargetAtTime(on ? sp * 0.009 : 0, t, 0.1);
  AUD.roll.f.frequency.setTargetAtTime(120 + sp * 22, t, 0.1);
  AUD.roll.g.gain.setTargetAtTime(on ? Math.min(0.12, sp * 0.007) : 0, t, 0.1);
}

// ============================================================ stare joc
const G = {
  remotes: [],
  opts: { mode: 'practice', cls: 'adult', kart: 'rsx2', laps: 5, opp: 7, diff: 1, players: 1, ghost: 1, cam: 0, boostMode: 'normal', assist: 1, line: 1, feel: 'agil' },
  state: 'menu', karts: [], humans: [], player: null, time: 0, raceStart: 0, cd: 0, goAt: 0,
  camModes: [0, 0], paused: false, finishOrder: [], resultsAt: 0, touch: false,
};
window.__vmax = G; G.S = S; G.camera = camera; G.renderer = renderer;
G.draw = () => render(); G.tick = t => frame(t);
try { Object.assign(G.opts, JSON.parse(LS.get('vmax.opts2') || '{}')); } catch (e) { /* ignore */ }
const gpuName = (() => { try { const g = renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); } catch (e) { return ''; } })();
if (!(G.opts.gfx >= 0 && G.opts.gfx <= 3) || G.opts.gfxV !== 3) {   // prima pornire cu grafica noua: alegem dupa placa video
  G.opts.gfxV = 3;
  G.opts.gfx = matchMedia('(pointer: coarse)').matches ? 1 : /RTX|Radeon (RX|Pro)|RX \d{4}|GTX (1[06]|[2-9])\d0|Arc|Apple M\d/i.test(gpuName) ? 3 : 2;
}
if (QS.has('gfx')) G.opts.gfx = clamp(+QS.get('gfx') || 0, 0, 3);
try { G.camModes = JSON.parse(LS.get('vmax.cams') || '[0,0]'); } catch (e) { /* ignore */ }
const saveOpts = () => LS.set('vmax.opts2', JSON.stringify(G.opts));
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

// ---------------- pornirea cursei
function clearKarts() { for (const k of G.karts) { scene.remove(k.vis.group); rsx2Forget(k.vis); } G.karts = []; G.humans = []; G.remotes = []; }
function setupDriver(k, pace, prof, profB, line, ref) {
  k.laneBias = (Math.random() - 0.5) * 0.4; k.useBoost = true;
  k.drv = { line, prof, profB, pace, look: ref.c[0], lk: ref.c[1], us: ref.c[2], yd: ref.c[3], b: ref.b }; k.basePace = pace;
}
function startRace() {
  heroClear(); clearKarts(); fxReset(); camera.clearViewOffset();
  const o = G.opts, spec = KART_SPECS[o.kart];
  const isPractice = o.mode === 'practice';
  const net = G.online ? NET : null;          // online: un singur om local + kartul prietenului
  const nH = net ? 1 : (o.players === 2 ? 2 : 1);
  const nOpp = (isPractice || net) ? 0 : o.opp;
  const total = nOpp + nH;
  const m = isPractice ? 0 : Math.min(Math.ceil(nOpp / 2), total - nH);
  const humanSlots = [m, m + 1].slice(0, nH);
  const freeSlots = [...Array(total).keys()].filter(sl => !humanSlots.includes(sl));
  // AI-ul conduce cu linia si ritmul turului de referinta, doar mai incet: 1 = perfect
  const pace = [[0.62, 0.66], [0.69, 0.735], [0.76, 0.81]][o.diff], ref = REF_LAPS[clsNow()];
  const line = physSpread(N, ref.e, -(HW - 0.95), HW - 0.95), pm = physSpread(N, ref.p, 0.5, 1.6);
  const mkProf = b => physProfile(PW, spec, line, b, 1).map((v, i) => Math.min(b ? spec.vboost + 1 : spec.vmax + 1, v * pm[i]));
  const prof = mkProf(false), profB = mkProf(true);

  for (let h = 0; h < nH; h++) {
    const lk = net ? { ...netLook(net.myPid), num: String(10 + net.myPid) } : HUMAN_LOOK[o.kart][h];
    const k = new Kart({ type: o.kart, isPlayer: true, hIdx: h, name: net ? net.myName : (nH > 1 ? 'J' + (h + 1) : 'Tu'), num: lk.num, main: lk.main, accent: lk.accent, helmet: lk.helmet, suit: 0x1a1a1c });
    setupDriver(k, 0.95, prof, profB, line, ref);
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
      helmet: look[2], suit: 0x202124,
    });
    setupDriver(k, pace[0] + Math.random() * (pace[1] - pace[0]), prof, profB, line, ref);
    k.useBoost = vmaxMode() || o.diff === 2 || (o.diff === 1 && Math.random() < 0.5);
    k.power = 0.94 + 0.06 * k.drv.pace;
    const gs = gridSlot(freeSlots[n]); k.place(gs.idx, gs.lat);
    G.karts.push(k);
  }
  G.remotes = [];
  if (net) netMakeRemotes(o.kart);   // karturile celorlalti jucatori
  G.player = G.humans[0].kart;
  if (QS.has('autopilot')) for (const h of G.humans) Object.assign(h.kart, { laneBias: 0, useBoost: true });
  loadGhost(); ghost.cur = []; ghost.nextT = 0;
  G.state = 'countdown'; G.cd = 0; G.goAt = net ? net.goAt : 5.4 + Math.random() * 0.9; G.lightsShown = 0;
  G.finishOrder = []; G.resultsAt = 0; G.paused = false; G.time = 0;
  $('lights').classList.remove('hide'); [...$('lights').children].forEach(l => l.classList.remove('on'));
  showMsg(''); setSub('');
  $('menu').classList.add('hide'); $('results').classList.add('hide'); $('pause').classList.add('hide'); $('hud').classList.remove('hide');
  $('hud').classList.toggle('split', split());
  $('hud').classList.toggle('ta', taMode()); TA.split = null; TA.bars = [];
  syncTouch();
  for (const h of G.humans) snapCamera(h);
  if (taMode()) taStart(0.7); else lineAid();
  resize();
}

function onCross(k) {
  const now = k.tCross;
  if (k.lap === 0) { k.lapStart = now; k.boost = k.spec.boost; k.hits = 0; if (k === G.player) { ghost.cur = []; ghost.nextT = 0; } return; }
  if (k.lap < 1 || k.finished) return;
  const lt = now - k.lapStart;
  k.lapTimes.push(lt); k.lapStart = now; k.boost = k.spec.boost;
  const pb = lt < k.best; if (pb) k.best = lt;
  if (k.isPlayer) {
    lapDone(k, lt);
    const who = split() ? k.name + ': ' : '';
    if (split() || !taMode()) setSub(who + 'Tur ' + k.lap + ': ' + fmt(lt), 2.5);
    if ((G.opts.mode === 'race' || G.online) && k.lap === G.opts.laps - 1) flash(who + 'Ultimul tur', '', 2);
    if (G.online) netLap(k);
  }
  if (k === G.player) { ghost.cur = []; ghost.nextT = 0; }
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
const TOUCH = { gas: false, brake: false, boost: false, steer: 0, joy: false };   // steer: -1..1 de la joystick
const KEYMAP = {
  solo: { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], boost: ['Space', 'ShiftLeft', 'ShiftRight'] },
  p1: { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'], boost: ['Space', 'ShiftLeft'] },
  p2: { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'], boost: ['Enter', 'NumpadEnter', 'ShiftRight', 'Numpad0'] },
};
const inGame = () => (G.state === 'race' || G.state === 'finished') && !G.paused;
addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash', 'Backspace'].includes(e.code)) e.preventDefault();
  if (keys[e.code]) return; keys[e.code] = true;
  const h0 = G.humans[0], h1 = G.humans[1];
  if (e.code === 'KeyC' && h0) cycleCam(h0);
  if (e.code === 'Slash' && h1) cycleCam(h1);
  const fk = { Digit1: 'agil', Digit2: 'greu', Digit3: 'clasic' }[e.code];
  if (fk && h0 && !split() && G.state !== 'menu') setFeel(fk);
  if (e.code === 'KeyM') { AUD.on = !AUD.on; setSub(AUD.on ? 'Sunet pornit' : 'Sunet oprit', 1.2); }
  if (e.code === 'KeyR' && h0 && inGame()) { if (taMode()) retry(); else respawn(h0.kart); }
  if ((e.code === 'Backspace' || e.code === 'KeyT') && h0 && inGame() && taMode()) respawn(h0.kart);
  if (e.code === 'Period' && h1 && inGame()) respawn(h1.kart);
  if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; for (const k in TOUCH) TOUCH[k] = typeof TOUCH[k] === 'number' ? 0 : false; });
const FEEL_NAMES = { agil: 'Agil', greu: 'Greu', clasic: 'Clasic' };
function setFeel(f) {
  if (G.opts.feel === f) return;
  G.opts.feel = f; saveOpts(); syncMenu(); flash('Control: ' + FEEL_NAMES[f], '', 1.2);
  if (taMode() && G.state === 'race') taStart(0.5);
}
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
  k.h = Math.atan2(s.tz, s.tx); physReset(k); k.stuck = 0; physLocate(PW, k); k.prevS = k.sPos;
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
    if (TOUCH.joy) { steer = TOUCH.steer; analog = true; }
    if (TOUCH.gas) thr = 1; if (TOUCH.brake) brk = 1; if (TOUCH.boost) boost = true;
  }
  const pads = readPads();
  const wh = h.i === 0 ? wheelRead(pads) : null;
  if (wh) return { throttle: wh.boost && wh.brk < 0.1 ? 1 : Math.max(thr, wh.thr), brake: Math.max(brk, wh.brk), steer: wh.steer, boost: boost || wh.boost, raw: true, assist: G.opts.assist === 1 };
  const gp = pads[h.i];
  if (gp) {
    const ax = gp.axes[0] || 0, DZ = 0.1;
    if (Math.abs(ax) > DZ) {
      const t = (Math.abs(ax) - DZ) / (1 - DZ);
      steer = Math.sign(ax) * Math.pow(t, 1.5);   // curba: miscarile mici dau putin volan, plin doar la capat
      analog = true;
    }
    thr = Math.max(thr, gp.buttons[7]?.value || 0); brk = Math.max(brk, gp.buttons[6]?.value || 0);
    if (gp.buttons[0]?.pressed || gp.buttons[5]?.pressed) boost = true;
    const y = gp.buttons[3]?.pressed, st = gp.buttons[9]?.pressed, b = gp.buttons[1]?.pressed;
    if (y && !h.padPrev.y) cycleCam(h);
    if (st && !h.padPrev.st) togglePause();
    if (b && !h.padPrev.b && inGame()) { if (taMode()) retry(); else respawn(h.kart); }
    rumble(h.kart, gp, dt);
    h.padPrev = { y, st, b };
  }
  if (boost && brk < 0.5) thr = 1;   // boost-ul accelereaza singur
  // tastatura: volanul se misca cu viteza constanta, deci o apasare scurta inseamna o corectie mica
  if (analog) h.steerSm += (steer - h.steerSm) * Math.min(1, dt * 30);
  else { const back = steer === 0 || steer * h.steerSm < 0, rate = (back ? 15 : 9) * dt; h.steerSm += clamp(steer - h.steerSm, -rate, rate); }
  h.brkSm = brk > (h.brkSm || 0) ? Math.min(brk, (h.brkSm || 0) + dt * 14) : brk;
  return { throttle: thr, brake: h.brkSm, steer: h.steerSm, boost, assist: G.opts.assist === 1 };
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
// meniul (.scroll) si ferestrele (.card) se pot derula cu degetul; restul ecranului nu
document.addEventListener('touchmove', e => { if (e.touches.length > 1 || !e.target.closest('.card, .scroll')) e.preventDefault(); }, { passive: false });
{
  let lastEnd = 0;
  document.addEventListener('touchend', e => { const now = Date.now(); if (now - lastEnd < 350) e.preventDefault(); lastEnd = now; }, { passive: false });
}
// pornit de pe ecranul principal (deja pe tot ecranul)?
const isStandalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
function syncFullButtons() {
  const standalone = isStandalone(), can = canFullscreen();
  $('btnFull').classList.toggle('hide', standalone);
  $('btnFull').textContent = can ? 'Ecran complet' : 'Cum joci pe tot ecranul pe iPhone';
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
      if (t === 'retry') { retry(); return; }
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
  // joystick plutitor: degetul pus oriunde in stanga devine centrul; distanta pe orizontala = cat virezi
  const zone = $('joyZone'), joy = $('joy'), knob = $('joyKnob');
  let jid = null, jx = 0, jy = 0;
  const jr = () => joy.offsetWidth * 0.5;                  // raza cercului
  const jmove = e => {
    if (e.pointerId !== jid) return; e.preventDefault();
    const R = jr(); let dx = e.clientX - jx, dy = e.clientY - jy;
    // daca degetul fuge prea departe, cercul il urmeaza (nu trebuie sa ridici degetul)
    const d = Math.hypot(dx, dy);
    if (d > R) { jx += dx * (1 - R / d); jy += dy * (1 - R / d); dx = e.clientX - jx; dy = e.clientY - jy; joy.style.left = jx + 'px'; joy.style.top = (jy - zone.getBoundingClientRect().top) + 'px'; }
    const v = clamp(dx / (R * 0.85), -1, 1), dz = 0.08;     // zona moarta mica in centru
    TOUCH.steer = Math.sign(v) * Math.max(0, Math.abs(v) - dz) / (1 - dz);
    TOUCH.steer = Math.sign(TOUCH.steer) * Math.pow(Math.abs(TOUCH.steer), 1.35);   // fin la mijloc, complet la margine
    knob.style.transform = `translate(${dx}px, ${dy * 0.35}px)`;
  };
  const jend = e => {
    if (e.pointerId !== jid) return; jid = null;
    TOUCH.joy = false; TOUCH.steer = 0; joy.classList.remove('on'); knob.style.transform = ''; joy.style.left = joy.style.top = '';
  };
  zone.addEventListener('pointerdown', e => {
    e.preventDefault(); if (jid !== null) return;
    jid = e.pointerId; try { zone.setPointerCapture(jid); } catch (err) { /* ignore */ }
    const zr = zone.getBoundingClientRect(), R = jr();
    jx = clamp(e.clientX, zr.left + R * 0.6, zr.right - R * 0.6); jy = e.clientY;
    joy.style.left = jx + 'px'; joy.style.top = (jy - zr.top) + 'px'; joy.classList.add('on');
    TOUCH.joy = true; $('joyHint').classList.add('gone'); jmove(e);
  });
  zone.addEventListener('pointermove', jmove);
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(ev, jend);
  zone.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  zone.addEventListener('contextmenu', e => e.preventDefault());
  const enableTouch = () => { if (G.touch) return; G.touch = true; document.body.classList.add('touch'); syncTouch(); resize(); };
  if (matchMedia('(pointer: coarse)').matches || QS.has('touch')) enableTouch();
  addEventListener('touchstart', enableTouch, { passive: true, once: true });
}
function syncTouch() {
  const show = G.touch && !split() && ['countdown', 'race', 'finished'].includes(G.state);
  $('touch').classList.toggle('hide', !show); $('touch').classList.toggle('ta', G.opts.mode === 'practice' && !G.online && !split());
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
  let dist = far ? 7.5 : 4.0, hgt = far ? 3.2 : 1.72;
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
// vederea din cockpit: ochii pilotului (metri, fata de kart), cat de jos priveste, unghiul camerei si unde stau umerii cand nu ne vedem trunchiul
const COCK = G.cock = { x: -0.44, y: 0.872, dip: 0.18, fov: 58, S: [-0.40, 0.60, 0.2], fill: 1.0 };
function updateCamera(h, dt) {
  const k = h.kart, cs = h.cs, cam = h.cam;
  const cock = h.camMode === 2;
  if (h.i === 0) { const on = cock && !split(); P_FILL.value = on ? COCK.fill : 0.6; P_AO.value = on ? 0.7 : 0; }           // bratele intinse nu mai ating trunchiul: umbra coapta nu se mai potriveste
  const sp = Math.hypot(k.vx, k.vz);
  let base = split() ? (cock ? 54 : 44) : (cock ? COCK.fov : 64);
  base = portraitFov(base, cam.aspect);
  cam.fov += (base + (k.boosting ? (cock ? 3 : 6) : 0) + sp * (split() || cock ? 0.1 : 0.25) - cam.fov) * Math.min(1, dt * 3); cam.updateProjectionMatrix();
  cs.shake = Math.max(cs.shake * Math.exp(-dt * 6), Math.min(0.35, k.impact * 0.05));
  if (k.impact > 2 && h.i === 0) thump(k.impact);
  k.impact = 0;
  const sx = (Math.random() - 0.5) * cs.shake, sy = (Math.random() - 0.5) * cs.shake;
  if (cock) {
    k.vis.group.updateMatrixWorld();
    const g = k.vis.group;
    const p = new THREE.Vector3(COCK.x, COCK.y, 0).applyMatrix4(g.matrixWorld);   // ochii pilotului
    const l = new THREE.Vector3(COCK.x + 7, COCK.y - 7 * COCK.dip, 0).applyMatrix4(g.matrixWorld);      // privire usor in jos: se vede volanul
    cam.position.copy(p); cam.position.y += sy * 0.3; cam.lookAt(l.x + sx, l.y, l.z);
    cs.h = k.h; cs.pos.copy(p); cs.look.copy(l);
    fxCamera(k, cam, true, dt);
    return;
  }
  let tgtH = k.h;
  if (sp > 3) { const vh = Math.atan2(k.vz, k.vx); tgtH = k.h + wrapA(vh - k.h) * 0.3; }
  tgtH += clamp((k.yawVel || 0) * 0.07, -0.16, 0.16);               // priveste putin in viraj, inaintea kartului
  cs.h += wrapA(tgtH - cs.h) * (1 - Math.exp(-dt * 11));
  const t = camTarget(h);
  cs.pos.lerp(t.pos, 1 - Math.exp(-dt * 24));
  cs.look.lerp(t.look, 1 - Math.exp(-dt * 30));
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
  const pad = 26, w = mm.width - pad * 2, h = mm.height - pad * 2;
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
    g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 9; g.stroke();
  }
  for (const up of [false, true]) { path(s => (s.y > 2.5) === up); g.strokeStyle = 'rgba(6,7,9,.92)'; g.lineWidth = 24; g.stroke(); g.strokeStyle = up ? '#f4f5f3' : '#aab1b6'; g.lineWidth = 12; g.stroke(); }
  const tick = (s, w, c, lw) => { const [x, y] = MM.f(s.x, s.z), r = Math.hypot(s.rx, s.rz); g.strokeStyle = c; g.lineWidth = lw; g.lineCap = 'butt'; g.beginPath(); g.moveTo(x - s.rx / r * w, y - s.rz / r * w); g.lineTo(x + s.rx / r * w, y + s.rz / r * w); g.stroke(); };
  tick(S[0], 19, '#e10600', 7);
  mmBase = c;
}
// zonele de boost se deseneaza peste harta, dupa clasa
function mmZones() {
  const key = clsNow(); if (MM.key === key) return; MM.key = key; const c = MM.top = document.createElement('canvas'); c.width = mm.width; c.height = mm.height; const g = c.getContext('2d'); g.drawImage(mmBase, 0, 0);
  if (vmaxMode()) return;
  g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#6fd6ff'; g.lineWidth = 12;
  for (const [a, l] of boostZones()) { g.beginPath(); for (let d = 0; d <= l; d += 1) { const s = S[Math.floor(((a + d) % LEN) / DS) % N], [x, y] = MM.f(s.x, s.z); d ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
}
const hexCol = c => '#' + c.toString(16).padStart(6, '0');
function drawMinimap() {
  if ($('mapWrap').offsetParent === null && !split()) return;
  mmZones(); mctx.clearRect(0, 0, mm.width, mm.height); mctx.drawImage(MM.top, 0, 0);
  if (ghost.vis.group.visible) {
    const [x, y] = MM.f(ghost.vis.group.position.x, ghost.vis.group.position.z);
    mctx.fillStyle = 'rgba(102,217,255,.8)'; mctx.beginPath(); mctx.arc(x, y, 10, 0, 7); mctx.fill();
  }
  for (const k of G.karts) {
    if (k.isPlayer || k.remote) continue;
    const [x, y] = MM.f(k.x, k.z); mctx.fillStyle = hexCol(k.helmet ?? 0xffffff);
    mctx.beginPath(); mctx.arc(x, y, 9, 0, 7); mctx.fill(); mctx.strokeStyle = '#08090b'; mctx.lineWidth = 3.5; mctx.stroke();
  }
  const arrows = G.humans.map(h => [h.kart, h.i === 0 ? '#ff2020' : '#3b82ff']);
  for (const r of G.remotes) arrows.unshift([r, hexCol(r.helmet ?? 0x3b82ff)]);
  for (const [p, col] of arrows) {
    const [x, y] = MM.f(p.x, p.z);
    mctx.save(); mctx.translate(x, y); mctx.rotate(p.h);
    mctx.fillStyle = col; mctx.strokeStyle = '#fff'; mctx.lineWidth = 4; mctx.lineJoin = 'round';
    mctx.beginPath(); mctx.moveTo(19, 0); mctx.lineTo(-13, 13); mctx.lineTo(-7, 0); mctx.lineTo(-13, -13); mctx.closePath(); mctx.fill(); mctx.stroke();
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
function showResults() {
  G.state = 'results'; syncTouch();
  const st = standings();
  const practice = G.opts.mode === 'practice';
  const fastest = Math.min(...st.map(k => k.best));   // cel mai rapid tur al cursei: mov, ca la cronometraj
  const rows = st.map((k, i) => {
    const t = practice ? k.lapTimes.length + ' tururi' + (k.gone ? ' (ieșit)' : '') : k.gone && !k.finished ? 'IEȘIT' : k.finished ? fmt(k.finishTime) : (k.progress > 0 ? '+' + Math.max(1, Math.ceil((G.opts.laps * LEN - k.progress) / LEN)) + ' tur' : 'DNF');
    const cls = [k.isPlayer ? 'me' : '', i === 0 ? 'p1' : ''].join(' ');
    return `<tr class="${cls}"><td>${i + 1}</td><td>#${k.num} ${k.name}</td><td class="mono">${t}</td><td class="mono${k.best === fastest && isFinite(fastest) ? ' fast' : ''}">${fmt(k.best)}</td></tr>`;
  }).join('');
  const laps = G.humans.map(h => {
    const p = h.kart;
    return `<div class="laps">${split() ? '<div class="who">' + p.name + '</div>' : ''}` + p.lapTimes.map((t, i) => `<span class="${t === p.best ? 'pb' : ''}">Tur ${i + 1}<b class="mono">${fmt(t)}</b></span>`).join('') + '</div>';
  }).join('');
  const places = G.humans.map(h => st.indexOf(h.kart) + 1);
  $('resTitle').textContent = split() ? G.humans.map((h, i) => h.kart.name + ': locul ' + places[i]).join(', ')
    : practice && !G.online ? 'Cel mai bun tur: ' + fmt(G.humans[0].kart.best) : (places[0] === 1 ? 'Ai câștigat!' : 'Locul ' + places[0]);
  $('resSub').textContent = (practice ? 'Contra cronometru' : 'Cursă de ' + G.opts.laps + ' tururi') + ' pe ' + KART_SPECS[G.opts.kart].name + '. Mov = cel mai rapid tur, verde = cel mai bun tur al tău.';
  $('resBody').innerHTML = `<table><tr><th>Poz</th><th>Pilot</th><th>Timp</th><th>Cel mai bun tur</th></tr>${rows}</table>${laps}`;
  $('results').classList.remove('hide'); $('hud').classList.add('hide');
  netResults();
}

// ============================================================ meniu
function syncMenu() {
  document.querySelectorAll('.seg').forEach(seg => {
    const k = seg.dataset.k;
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('sel', String(G.opts[k]) === b.dataset.v));
  });
  const pr = G.opts.mode === 'practice', c = G.opts.cls;
  for (const id of ['optLaps', 'optOpp', 'optDiff']) $(id).classList.toggle('hide', pr);
  $('optGhost').classList.toggle('hide', !pr || G.opts.players === 2);
  document.querySelector('#optGhost [data-v="3"]').classList.toggle('hide', !(CHALLENGE && CHALLENGE.cls === c));
  $('keys2').classList.toggle('hide', G.opts.players !== 2);
  $('clsNote').textContent = CLS[c].info + (c === 'adult' && !vmaxOpen() ? '. Sub 51 s deblochezi VMAX.' : '.'); setT($('specN'), KART_SPECS[CLS[c].kart].name); setT($('specT'), CLS[c].spec);
  { const b = bestOf(c), nx = nextMedal(c, b); $('recLine').classList.toggle('hide', !pr); setT($('recTxt'), !isFinite(b) ? 'Prima țintă: ' + nx.name : nx ? `Recordul tău. Până la ${nx.name}: ${(b - nx.t).toFixed(2)} s` : 'Recordul tău. Ai toate medaliile.'); setT($('recT'), isFinite(b) ? t2(b) : t2(nx.t)); }
  document.querySelector('[data-k=cls] [data-v=vmax]').classList.toggle('lock', !vmaxOpen());
  $('chalBar').classList.toggle('hide', !(CHALLENGE && CHALLENGE.cls === c));
  if (CHALLENGE) $('chalBar').textContent = `${CHALLENGE.name} te-a provocat: ${t2(CHALLENGE.t)}. Fantoma lui e pe pistă.`;
  renderBoard(); wheelUI();
  goText($('btnStart'), pr ? 'Pe pistă' : (G.opts.players === 2 ? 'Pornește cursa în doi' : 'Pornește cursa'));
}
// textul unui buton mare (fara sa stearga luminile de start din el)
function goText(el, t) { const sp = el.querySelector('span:not(.lamps)'); if (sp) sp.textContent = t; else el.textContent = t; }
// taburile meniului: Joaca / Setari / Comenzi
document.querySelectorAll('#menu .tab').forEach(t => t.addEventListener('click', () => {
  document.querySelectorAll('#menu .tab').forEach(x => x.classList.toggle('on', x === t));
  document.querySelectorAll('#menu [data-pane]').forEach(p => { p.hidden = p.dataset.pane !== t.dataset.tab; });
  document.querySelector('#menu .scroll').scrollTop = 0;
}));
document.querySelectorAll('.seg').forEach(seg => seg.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const k = seg.dataset.k, v = b.dataset.v;
  if (k === 'cls' && v === 'vmax' && !vmaxOpen()) { $('clsNote').textContent = 'VMAX se deblochează cu un tur sub 51 de secunde la Adult, ca la pista reală.'; return; }
  G.opts[k] = isNaN(+v) ? v : +v; if (k === 'cls') applyCls(true); saveOpts(); syncMenu();
  if (k === 'gfx') { fxApply(); resize(); }
  if (k === 'feel' && taMode() && G.player && G.state === 'race') taStart(0.5);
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
  k.steerVis += ((k.delta !== undefined && !k.remote ? k.delta / 0.36 : (k.inp.steer || 0)) - k.steerVis) * Math.min(1, dt * 25);
  k.wheelRot += (k.w && !k.remote ? k.w : (k.vF || 0) / 0.137) * dt;
  for (const w of k.vis.wheels) { w.spin.rotation.z = -k.wheelRot; if (w.front) w.piv.rotation.y = -clamp(k.steerVis, -1.3, 1.3) * 0.36; }
  k.steerW = (k.steerW || 0) + (clamp(k.steerVis, -1.3, 1.3) * 0.64 - (k.steerW || 0)) * (1 - Math.exp(-dt * 15));       // volanul de kart e direct: maini linistite, umeri ficsi
  k.vis.steerSpin.rotation.x = k.steerW;
  k.vis.drv.fp = k.isPlayer && !split() && G.humans[0] && G.humans[0].kart === k && G.humans[0].camMode === 2 ? COCK : null;
  kartArms(k.vis); { const d2 = camera.position.distanceToSquared(g.position), hi = FX.q >= 2; drvLod(k.vis.drv, hi && d2 < (k.isPlayer ? 120 : 16) ? 0 : d2 < (hi ? 200 : k.isPlayer ? 90 : 0) ? 1 : 2); }
  // flacara albastra de boost
  const on = !!k.boosting;
  k.vis.flame.visible = k.vis.flameCore.visible = on;
  if (on) { const f = 0.8 + Math.random() * 0.45; k.vis.flame.scale.set(1, f, 1); k.vis.flameCore.scale.set(1, f, 1); }
}

const FIXED = 1 / 120;
function simStep(hInps) {
  if (TA.hold > 0) { TA.hold -= FIXED; return; }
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
  if (G.karts.length > 1) { collideKarts(G.karts); for (const k of G.karts) physLocate(PW, k); }
  if (G.player && racing) ghostRecord(G.player);
  if (G.state === 'finished' && ((!G.online && G.karts.every(k => k.finished)) || G.time > G.resultsAt)) showResults();
}
G.start = startRace;
G.sim = (sec) => { for (let t = 0; t < sec && G.state !== 'results'; t += FIXED) simStep(null); return G.state; };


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
  if (G.state === 'race' && !G.paused) fxPerf(now - last);
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (QS.has('fast')) dt = 0.05; // doar pentru teste automate
  if (G.state === 'debug') { render(); return; }
  if (G.state === 'menu') { menuCamera(dt); fxUpdate(dt); lookUpdate(dt); render(); return; }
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
  { const p = G.humans[0].kart; dashDraw(Math.round(Math.abs(p.vF || 0) * 3.6), p.spec.boost ? (vmaxMode() ? 1 : p.boost / p.spec.boost) : 0, !!p.boosting); }
  updateHUD(dt); lookUpdate(dt);
  drawMinimap();
  render();
}

function resize() {
  if (!G.booted) return;   // inainte de boot.js (ex. ecran tactil detectat la incarcare)
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, fxBaseRatio()) * PERF.s);
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  fxResize(w, h);
}
