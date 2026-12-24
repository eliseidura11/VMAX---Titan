// ============================================================ FIZICA KARTULUI
// Model pe 4 roti, 480 de pasi pe secunda, fara nimic aleator: aceleasi comenzi dau mereu acelasi timp.
//  - puntea din spate e rigida (fara diferential): rotile din spate se invart la fel, deci kartul nu vrea sa vireze
//    pana nu se ridica roata din interior; caster-ul (volanul) o ridica
//  - franare doar pe spate, ca la karturile de inchiriat: franezi drept, altfel pleaca spatele
//  - transfer de greutate pe lungime si pe latime, aderenta care scade cu sarcina, alunecare combinata
//  - pe linia cauciucata aderenta e mai mare decat pe marginea prafuita
// Nu depinde de three.js, ca sa poata rula si in node (tools/reflap.mjs calculeaza tururile de referinta).
import { LINE_OFFS } from './linedata.js';

const PHYS_SUB = 4;                    // pasi de fizica la fiecare 1/120 s
const PG = 9.81;
// Vitezele sunt cele anuntate de VMAX Titan: adult 60, VMAX 70, junior 40 km/h; boost 6 s pe tur.
// Masele si puterile sunt estimari pentru karturi electrice de inchiriat, reglate dupa pragul real de 51 s.
export const KART_SPECS = {
  rsx2: { name: 'Sodi RSX2', vmax: 60 / 3.6, vboost: 70 / 3.6, boost: 6, main: 0xd40d12, accent: 0xffffff, num: '10',
    m: 238, h: 0.27, L: 1.05, wf: 0.42, tf: 1.02, tr: 1.12, Iz: 27, Fmax: 1650, P: 8500, FmaxB: 2150, PB: 20000, brake: 2600, mu: 2.0 },
  lrx: { name: 'Sodi LRX', vmax: 40 / 3.6, vboost: 40 / 3.6, boost: 0, main: 0xd7e400, accent: 0x111111, num: '96',
    m: 178, h: 0.25, L: 0.98, wf: 0.42, tf: 0.95, tr: 1.05, Iz: 18, Fmax: 980, P: 7600, FmaxB: 980, PB: 7600, brake: 1900, mu: 2.15 },
};
const WHEEL_R = 0.137, AXLE_I = 0.62;
const AST_G = 0.97, AST_K = 20, AST_BRK = 8.5, BRK_CAP = 0.64;
const TYRE_C = 1.4, TYRE_PEAK = 0.105, TYRE_B = Math.tan(Math.PI / 2 / TYRE_C) / TYRE_PEAK;
const LOAD_SENS = 0.16;                // cat scade aderenta cand o roata e supraincarcata
const ROLL_FRONT = 0.56;               // cat din transferul lateral il duce puntea din fata
const JACK = 280;                      // N mutati de caster pe diagonala la 1 rad de volan
export const STEER_MAX = 0.5;
// caracterul kartului, ales de jucator: inmultitori fata de reglajul de baza (viraj, aderenta, acceleratie, frana)
export const FEELS = {
  agil: { t: 1, g: 1, a: 1, b: 1 },
  greu: { t: 0.9, g: 0.85, a: 0.68, b: 0.7 },
  clasic: { t: 1, g: 1, a: 1, b: 1, old: true },
};

// curba pneului: urca pana la 6 grade de alunecare, apoi pierde treptat din aderenta
const tyreMu = s => Math.sin(TYRE_C * Math.atan(TYRE_B * s));

// intinde K valori de control pe cele N esantioane ale pistei (Catmull-Rom inchis)
export function physSpread(N, A, lo, hi) {
  const K = A.length, o = new Float32Array(N);
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < N; i++) { const u = i / N * K, k = Math.floor(u), g = j => A[(k + j + K) % K]; o[i] = Math.max(lo, Math.min(hi, cr(g(-1), g(0), g(1), g(2), u - k))); }
  return o;
}

// lumea vazuta de fizica: esantioanele pistei + linia de cursa + aderenta
export function physWorld(TR) {
  const S = TR.samples, N = S.length, DS = TR.ds, HW = TR.width / 2;
  const line = physSpread(N, LINE_OFFS, -(HW - 0.8), HW - 0.8);
  const vcurv = new Float32Array(N), r = Math.round(1.5 / DS);     // curbura verticala (compresie la baza rampei, usurare in varf)
  for (let i = 0; i < N; i++) vcurv[i] = (S[(i + r) % N].slope - S[(i - r + N) % N].slope) / (2 * r * DS);
  return { S, N, DS, HW, LEN: TR.length, line, vcurv };
}

export function physReset(k) {
  k.vx = k.vz = 0; k.yawVel = 0; k.w = 0; k.ax = k.ay = 0; k.vF = 0; k.slip = 0; k.warm = 0; k.kerb = 0;
  k.sl = [0, 0, 0, 0]; k.fz = [1, 1, 1, 1]; k.delta = 0; k.sq = 0; k.d = k.d || 0;
}

export function physLocate(W, k) {
  const { S, N, DS, LEN } = W;
  let best = k.idx, bd = 1e18;
  for (let o = -14; o <= 14; o++) {
    const i = (k.idx + o + N) % N, s = S[i], dy = s.y - k.y;
    const d = (s.x - k.x) ** 2 + (s.z - k.z) ** 2 + dy * dy * 6;
    if (d < bd) { bd = d; best = i; }
  }
  k.idx = best;
  const s = S[best], al = (k.x - s.x) * s.tx + (k.z - s.z) * s.tz;
  k.d = (k.x - s.x) * s.rx + (k.z - s.z) * s.rz;
  const ds = al / Math.max(0.35, 1 - k.d * s.curv);                // pe exteriorul virajului drumul e mai lung
  const nb = al >= 0 ? S[(best + 1) % N] : S[(best - 1 + N) % N], t = Math.min(1, Math.abs(al) / DS);
  k.y = s.y + (nb.y - s.y) * t;
  k.sPos = ((s.s + ds) % LEN + LEN) % LEN;
}

// aderenta suprafetei in punctul d (lateral): cauciuc pe linie, praf la margine, vopsea pe borduri
function surfMu(W, i, d) {
  const e = (d - W.line[i]) / 1.25;
  return 0.93 + 0.07 * Math.exp(-e * e) - (Math.abs(d) > W.HW - 0.95 ? 0.035 : 0);
}

// cat volan are sens la viteza asta (pentru tastatura, telefon si controller; volanul adevarat merge direct)
export function steerLimit(spec, v, g = 1) {
  return Math.min(STEER_MAX, spec.L * spec.mu * g * PG / Math.max(9, v * v) + TYRE_PEAK * 1.12);
}

// inp: { throttle, brake, steer (-1..1), boost, raw (volan adevarat), assist }
export function physStep(W, k, inp, dt, unlimited) {
  const fe = k.feel || FEELS.agil;
  if (fe.old) { physClassic(W, k, inp, dt, unlimited); return; }
  const sp = k.spec, h = dt / PHYS_SUB, grip = sp.mu * fe.g * (k.grip || 1);
  for (let n = 0; n < PHYS_SUB; n++) {
    const ch = Math.cos(k.h), sh = Math.sin(k.h);
    const u = k.vx * ch + k.vz * sh, v = -k.vx * sh + k.vz * ch, r = k.yawVel;
    const s = W.S[k.idx], spd = Math.hypot(u, v), brk = inp.brake > 0.02 ? inp.brake : 0;
    // ---- volan
    let dt0 = inp.steer * (inp.raw ? STEER_MAX : steerLimit(sp, spd, fe.g * fe.t));
    k.delta += Math.max(-16 * h, Math.min(16 * h, dt0 - k.delta));    // mainile nu se misca instantaneu
    const dl = k.delta, cd = Math.cos(dl), sd = Math.sin(dl);
    // ---- sarcina pe roti: 0 fata-stanga, 1 fata-dreapta, 2 spate-stanga, 3 spate-dreapta (dreapta = +lateral)
    const gz = Math.max(2.5, PG + W.vcurv[k.idx] * u * u), Wt = sp.m * gz;
    const lon = sp.m * k.ax * sp.h / sp.L, lat = sp.m * k.ay * sp.h;
    const F = Wt * sp.wf - lon, R = Wt * (1 - sp.wf) + lon;
    const lf = lat * ROLL_FRONT / sp.tf, lr = lat * (1 - ROLL_FRONT) / sp.tr, jk = JACK * dl;
    const fz = k.fz;
    // la viraj spre dreapta (ay>0) se incarca stanga; caster-ul apasa roata din fata din interior si o ridica pe cea din spate
    fz[0] = F / 2 + lf - jk * 0.5; fz[1] = F / 2 - lf + jk * 0.5; fz[2] = R / 2 + lr + jk; fz[3] = R / 2 - lr - jk;
    for (let a = 0; a < 4; a += 2) {                                // o roata ridicata nu poate trage in jos: preia perechea ei
      if (fz[a] < 0) { fz[a + 1] += fz[a]; fz[a] = 0; } if (fz[a + 1] < 0) { fz[a] += fz[a + 1]; fz[a + 1] = 0; }
      fz[a] = Math.max(0, fz[a]); fz[a + 1] = Math.max(0, fz[a + 1]);
    }
    const Lf = sp.L * (1 - sp.wf), Lr = sp.L * sp.wf, warm = 0.955 + 0.045 * k.warm;
    let Fx = 0, Fy = 0, Mz = 0, axleT = 0, sq = 0, kerb = 0, rearCap = 0;
    const cosT = ch * s.rx + sh * s.rz, sinT = -sh * s.rx + ch * s.rz;   // laterala pistei in axele kartului
    for (let w = 0; w < 4; w++) {
      const front = w < 2, sd1 = w % 2 ? 1 : -1, px = front ? Lf : -Lr, py = sd1 * (front ? sp.tf : sp.tr) / 2;
      const vx = u - r * py, vy = v + r * px, N0 = fz[w];
      if (N0 <= 0) { k.sl[w] = 0; continue; }
      const dw = k.d + px * cosT + py * sinT;
      const mu = grip * warm * surfMu(W, k.idx, dw) * (1 - LOAD_SENS * (N0 / (sp.m * PG / 4) - 1));
      if (Math.abs(dw) > W.HW - 0.95) kerb++;
      let lx = vx, ly = vy;                                         // viteza in axele rotii
      if (front) { lx = vx * cd + vy * sd; ly = -vx * sd + vy * cd; }
      const vr = Math.max(3, Math.abs(lx));
      const sx = front ? 0 : (k.w * WHEEL_R - lx) / vr, sy = -ly / vr, sg = Math.hypot(sx, sy);
      k.sl[w] = sg * vr;                                            // viteza de alunecare, pentru urme si sunet
      const f = sg > 1e-6 ? mu * N0 * tyreMu(sg) / sg : 0;
      let fx = f * sx, fy = f * sy;
      if (!front) { axleT -= fx * WHEEL_R; rearCap += Math.sqrt(Math.max(0, (mu * N0) ** 2 - fy * fy)); }
      if (front) { fx -= N0 * 0.012 * Math.sign(lx) * Math.min(1, Math.abs(lx)); const a = fx * cd - fy * sd; fy = fx * sd + fy * cd; fx = a; }
      Fx += fx; Fy += fy; Mz += px * fy - py * fx; sq = Math.max(sq, sg * vr * Math.min(1, N0 / 400));
    }
    // ---- motor electric: cuplu constant jos, putere constanta sus, limitator de viteza, recuperare cand ridici piciorul
    const bo = k.boosting, vlim = (bo ? sp.vboost : sp.vmax) * (k.power || 1), wv = k.w * WHEEL_R;
    let drive = 0;
    if (!brk && inp.throttle > 0) drive = fe.a * inp.throttle * Math.min(bo ? sp.FmaxB : sp.Fmax, (bo ? sp.PB : sp.P) / Math.max(1, wv)) * Math.max(0, Math.min(1, (vlim - wv) / 0.5));
    if (wv > 0.5 && !brk && (inp.throttle < 0.05 || wv > vlim + 0.1)) drive -= sp.m * Math.min(1.1, wv * 0.5);
    if (inp.assist && drive > 0) drive = Math.min(drive, rearCap * 0.97 + 60);
    if (brk && u < 0.6) drive = -brk * 330 * Math.max(0, 1 + wv / 2.6);   // marsarier incet
    k.w += (axleT + drive * WHEEL_R) / AXLE_I * h;
    if (brk && u >= 0.6) {
      let bf = brk * Math.min(sp.brake, sp.mu * fe.g * R * BRK_CAP); if (inp.assist) bf = Math.min(bf, rearCap * 0.93);
      const dw = bf * WHEEL_R / AXLE_I * h; k.w = Math.abs(k.w) <= dw ? 0 : k.w - Math.sign(k.w) * dw;
    }
    // ---- sasiu
    Fx -= 0.42 * u * Math.abs(u) + sp.m * PG * 0.009 * Math.sign(u) * Math.min(1, Math.abs(u) * 2);
    const gs = -PG * s.slope, gu = gs * (ch * s.tx + sh * s.tz), gv = gs * (-sh * s.tx + ch * s.tz);
    if (inp.assist && u > 1.5) {                                    // rotirea urmeaza volanul, in limita aderentei
      const lim = sp.mu * fe.g * fe.t * AST_G * PG / Math.max(3, u), want = Math.max(-lim, Math.min(lim, u * Math.tan(inp.steer * (inp.raw ? STEER_MAX : steerLimit(sp, spd, fe.g * fe.t))) / sp.L));
      Mz += sp.Iz * Math.max(-60, Math.min(60, (want - r) * AST_K));
      Fy -= sp.m * Math.max(-4, Math.min(4, (v - r * Lr) * 3));     // spatele nu fuge de tot
      if (brk && u > 1) Fx -= brk * sp.m * AST_BRK * fe.b;                     // si putina frana pe fata
    }
    if (!inp.assist && u > 2) {                                     // sasiul amortizeaza rasucirea: spatele aluneca, dar nu te intoarce brusc
      const kin = Math.min(sp.mu * fe.g * PG / u, Math.abs(u * Math.tan(dl) / sp.L)), ex = Math.abs(r) - kin * 1.05;
      if (ex > 0) Mz -= sp.Iz * Math.sign(r) * Math.min(26, ex * 9);
    }
    const ax = Fx / sp.m, ay = Fy / sp.m, f = Math.min(1, h * 26);  // transferul de greutate are nevoie de ~40 ms
    k.ax += (ax - k.ax) * f; k.ay += (ay - k.ay) * f;
    const au = ax + gu, av = ay + gv;
    k.vx += (au * ch - av * sh) * h; k.vz += (au * sh + av * ch) * h;
    k.yawVel += Mz / sp.Iz * h;
    if (spd < 0.25 && !inp.throttle && !(brk && u < 0.6)) { k.vx *= 0.97; k.vz *= 0.97; k.yawVel *= 0.95; }
    k.x += k.vx * h; k.z += k.vz * h; k.h += k.yawVel * h;
    k.sq = sq; k.kerb = kerb;
    k.warm = Math.min(1, k.warm + h * sq * 0.011);                  // pneurile se incalzesc din alunecare, in cam un tur
    physLocate(W, k);
    physWalls(W, k);
  }
  const ch = Math.cos(k.h), sh = Math.sin(k.h);
  k.vF = k.vx * ch + k.vz * sh; k.slip = Math.abs(-k.vx * sh + k.vz * ch - k.yawVel * sp.L * sp.wf);
  if (k.boosting && !unlimited) k.boost = Math.max(0, k.boost - dt);
}

// controlul din prima versiune a jocului, pastrat ca optiune: un model simplu, foarte direct
function physClassic(W, k, inp, dt, unlimited) {
  const sp = k.spec, ch = Math.cos(k.h), sh = Math.sin(k.h), jr = sp.boost ? 1 : 0.9, G = 14.5 * jr;
  let vF = k.vx * ch + k.vz * sh; const vL = -k.vx * sh + k.vz * ch, v0 = vF, vmax = (k.boosting ? sp.vboost : sp.vmax) * 1.07 * (k.power || 1);
  let a = 0;
  if (inp.throttle > 0 && vF < vmax) a += inp.throttle * 5.4 * jr * (k.boosting ? 1.35 : 1) * Math.max(0.08, 1 - Math.max(0, vF) / vmax);
  if (vF > vmax) a -= (vF - vmax) * 1.2;
  if (inp.brake > 0) a -= vF > 0.4 ? inp.brake * 12 : vF > -4 ? inp.brake * 3 : 0;
  a -= vF * 0.06 + (Math.abs(vF) > 0.05 ? Math.sign(vF) * 0.35 : 0);
  const s = W.S[k.idx]; a -= PG * s.slope * (ch * s.tx + sh * s.tz);
  vF += a * dt; if (v0 > 0 && vF < 0 && inp.brake < 0.5) vF = 0;
  if (Math.abs(vF) < 0.05 && !inp.throttle && !inp.brake) vF = 0;
  const sa = inp.steer * 0.52 / (1 + Math.abs(vF) / 10), my = G * 1.3 / Math.max(Math.abs(vF), 2.5);
  k.yawVel += (Math.max(-my, Math.min(my, vF / 1.05 * Math.tan(sa))) - k.yawVel) * Math.min(1, dt * 11);
  const wx = ch * vF - sh * vL, wz = sh * vF + ch * vL; k.h += k.yawVel * dt;
  const c = Math.cos(k.h), q = Math.sin(k.h); let nF = wx * c + wz * q, nL = -wx * q + wz * c;
  nL -= Math.sign(nL) * Math.min(Math.abs(nL), G * (inp.brake > 0.5 && nF > 4 ? 0.82 : 1) * dt);
  k.slip = Math.abs(nL); nF *= 1 - Math.min(1, k.slip / 4) * 0.25 * dt;
  k.vx = c * nF - q * nL; k.vz = q * nF + c * nL; k.x += k.vx * dt; k.z += k.vz * dt;
  k.vF = nF; k.delta = sa; k.w = nF / WHEEL_R; k.sq = k.slip; k.sl = [k.slip * 0.4, k.slip * 0.4, k.slip, k.slip]; k.kerb = 0;
  k.ax += (a - k.ax) * 0.2; k.ay += (nF * k.yawVel - k.ay) * 0.2; k.warm = 1;
  physLocate(W, k); physWalls(W, k);
  if (k.boosting && !unlimited) k.boost = Math.max(0, k.boost - dt);
}

// parapetul de plastic: contact pe colturile kartului, cu impuls si frecare (atingerea usoara costa putin, frontalul mult)
const BOX = [[0.92, 0.62], [0.92, -0.62], [-0.86, 0.68], [-0.86, -0.68]];
function physWalls(W, k) {
  if (Math.abs(k.d) < W.HW - 1.2) return;
  const ch = Math.cos(k.h), sh = Math.sin(k.h), m = k.spec.m, I = k.spec.Iz;
  for (const [bx, by] of BOX) {
    const ox = bx * ch - by * sh, oz = bx * sh + by * ch, s0 = W.S[k.idx];
    const al = ox * s0.tx + oz * s0.tz, s = W.S[(k.idx + Math.round(al / W.DS) + W.N * 2) % W.N];
    const d = (k.x + ox - s.x) * s.rx + (k.z + oz - s.z) * s.rz, sg = Math.sign(d), pen = Math.abs(d) - W.HW;
    if (pen <= 0) continue;
    const nx = -s.rx * sg, nz = -s.rz * sg;                          // normala spre pista
    k.x += nx * pen; k.z += nz * pen; k.d -= sg * pen;
    const vx = k.vx - k.yawVel * oz, vz = k.vz + k.yawVel * ox, vn = vx * nx + vz * nz;
    if (vn >= 0) continue;
    const rn = ox * nz - oz * nx, jn = -(1.18) * vn / (1 / m + rn * rn / I);
    const tx = -nz, tz = nx, vt = vx * tx + vz * tz, rt = ox * tz - oz * tx;
    const jt = Math.max(-0.22 * jn, Math.min(0.22 * jn, -vt / (1 / m + rt * rt / I)));
    k.vx += (nx * jn + tx * jt) / m; k.vz += (nz * jn + tz * jt) / m; k.yawVel += (rn * jn + rt * jt) / I;
    k.impact = Math.max(k.impact || 0, -vn); k._fxImpact = Math.max(k._fxImpact || 0, -vn); k.wallT = 0.15;
  }
}

// ---------------- pilotul automat: linie + profil de viteza calculat din aceeasi aderenta
// line: decalajul lateral pe esantion; g: cat din aderenta foloseste; intoarce viteza tinta pe esantion
export function physProfile(W, spec, line, boost, g = 1, brk = 5.0) {
  const { S, N } = W, X = new Float64Array(N), Z = new Float64Array(N), k = new Float64Array(N), dl = new Float64Array(N), v = new Float32Array(N);
  for (let i = 0; i < N; i++) { X[i] = S[i].x + S[i].rx * line[i]; Z[i] = S[i].z + S[i].rz * line[i]; }
  const o = 4;
  for (let i = 0; i < N; i++) {
    const a = (i - o + N) % N, b = (i + o) % N, x1 = X[i] - X[a], z1 = Z[i] - Z[a], x2 = X[b] - X[i], z2 = Z[b] - Z[i];
    const l1 = Math.hypot(x1, z1), l2 = Math.hypot(x2, z2);
    k[i] = 2 * (x1 * z2 - z1 * x2) / (l1 * l2 * Math.hypot(X[b] - X[a], Z[b] - Z[a]));
    dl[i] = Math.hypot(X[(i + 1) % N] - X[i], Z[(i + 1) % N] - Z[i]);
  }
  const vm = boost ? spec.vboost : spec.vmax, lat = spec.mu * PG * 0.9 * g;
  for (let i = 0; i < N; i++) v[i] = Math.min(vm, Math.sqrt(Math.max(4, lat * (1 + W.vcurv[i] * 8) / Math.max(1e-4, Math.abs(k[i])))));
  for (let p = 0; p < 2; p++) for (let i = N - 1; i >= 0; i--) {
    const n = (i + 1) % N, used = Math.min(1, v[n] * v[n] * Math.abs(k[n]) / lat), br = brk * g * Math.sqrt(1 - used * used * 0.96) + PG * S[i].slope;
    v[i] = Math.min(v[i], Math.sqrt(v[n] * v[n] + 2 * Math.max(0.3, br) * dl[i]));
  }
  return v;
}
// urmareste linia (pure pursuit + corectie de deriva); d = { line, prof, profB, pace, look }
export function physDrive(W, k, d, boost, lane = 0) {
  const { S, N, DS, HW } = W, v = Math.max(0, k.vF), look = Math.round(((d.look || 1.5) + v * (d.lk || 0.19)) / DS), ti = (k.idx + look) % N, t = S[ti];
  const e = Math.max(-(HW - 0.78), Math.min(HW - 0.78, d.line[ti] + lane));
  const tx = t.x + t.rx * e - k.x, tz = t.z + t.rz * e - k.z, ld = Math.max(1.5, Math.hypot(tx, tz));
  let da = Math.atan2(tz, tx) - k.h; da -= Math.round(da / (2 * Math.PI)) * 2 * Math.PI;
  const kap = 2 * Math.sin(da) / ld, need = Math.atan(k.spec.L * kap) + kap * v * v * (d.us || 0.0075);
  const err = (kap * v - k.yawVel) * (d.yd || 0.02);
  const steer = Math.max(-1, Math.min(1, (need + err) / steerLimit(k.spec, v)));
  const ib = (k.idx + Math.round((0.4 + v * 0.05) / DS)) % N, vt = (boost ? d.profB[ib] : d.prof[ib]) * d.pace;
  const dv = vt - v;
  return { throttle: dv > 0 ? Math.min(1, 0.25 + dv * 1.6) : (dv > -0.25 ? 0.2 : 0), brake: dv < -0.35 ? Math.min(0.9, -dv * 0.55) : 0, steer, boost, assist: true };
}

// startul lansat din contra-cronometru: kartul intra deja rulat pe linia dreapta, mereu identic
export function flyingStart(W) {
  const idx = (W.N - Math.round(30 / W.DS)) % W.N, s = W.S[idx], d = W.line[idx], j = (idx + 6) % W.N, q = W.S[j];
  const x = s.x + s.rx * d, z = s.z + s.rz * d;
  return { idx, d, x, z, y: s.y, h: Math.atan2(q.z + q.rz * W.line[j] - z, q.x + q.rx * W.line[j] - x), v: 11, sPos: s.s };
}
