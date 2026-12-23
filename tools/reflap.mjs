// Cauta turul de referinta (medalia Titan) pentru fiecare clasa, pe aceeasi fizica din joc.
// node tools/reflap.mjs <cale>/three.module.js <clasa> <secunde de cautare> [seed] [iesire.json]
import { pathToFileURL } from 'node:url';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const THREE = await import(pathToFileURL(process.argv[2]).href);
const { buildTrackSamples } = await import('../src/trackgeom.js');
const P = await import('../src/physics.js');
const cls = process.argv[3], budget = +process.argv[4], out = process.argv[6];
let seed = +(process.argv[5] || 1); const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const W = P.physWorld(buildTrackSamples(THREE)), { N, S } = W, spec = P.KART_SPECS[cls === 'junior' ? 'lrx' : 'rsx2'], un = cls === 'vmax';
const K = 106, KP = 80, LIM = W.HW - 0.78;
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const up = (A, lo, hi) => { const n = A.length, o = new Float32Array(N); for (let i = 0; i < N; i++) { const u = i / N * n, k = Math.floor(u), g = j => A[(k + j + n) % n]; o[i] = Math.max(lo, Math.min(hi, cr(g(-1), g(0), g(1), g(2), u - k))); } return o; };
export function run(q, rec, laps = 1) {
  const line = up(q.e, -LIM, LIM), pm = up(q.p, 0.5, 1.6);
  const prof = P.physProfile(W, spec, line, false, 1), profB = P.physProfile(W, spec, line, true, 1);
  for (let i = 0; i < N; i++) { prof[i] = Math.min(spec.vmax + 1, prof[i] * pm[i]); profB[i] = Math.min(spec.vboost + 1, profB[i] * pm[i]); }
  const st = P.flyingStart(W), k = { spec, idx: st.idx, power: 1, impact: 0 }; Object.assign(k, st); P.physReset(k);
  k.vx = Math.cos(k.h) * st.v; k.vz = Math.sin(k.h) * st.v; k.w = st.v / 0.137; k.warm = 1; k.boost = spec.boost; k.vF = st.v;
  const d = { line, prof, profB, pace: 1, look: q.c[0], lk: q.c[1], us: q.c[2], yd: q.c[3] };
  let t = 0, t0 = null, prev = k.sPos, pen = 0, nx = 0; const G = [], L = [];
  while (t < 75 * laps) {
    let b = un; if (!un && spec.boost && k.boost > 0 && t0 !== null) for (const [a, l] of q.b) if (k.sPos >= a && k.sPos < a + l) b = true;
    const inp = P.physDrive(W, k, d, b && spec.boost > 0); k.boosting = b && spec.boost > 0 && inp.throttle > 0.2 && k.boost > 0;
    P.physStep(W, k, inp, 1 / 120, un); t += 1 / 120;
    if (k.impact > 0.05) { pen += k.impact * 0.5; k.impact = 0; } if (k.vF < 0.5) return { t: 1e3 };
    const dl = k.sPos - prev;
    if (dl < -W.LEN / 2) { const f = (W.LEN - prev) / (dl + W.LEN), c = t - (1 - f) / 120; if (t0 !== null) { L.push(c - t0); if (L.length === laps) return { t: L[L.length - 1] + pen, L, G, k, d }; } t0 = c; k.boost = spec.boost; nx = 0; }
    prev = k.sPos;
    if (rec && t0 !== null && t - t0 >= nx) { G.push([k.x, k.z, k.h, inp.steer]); nx += 0.1; }
  }
  return { t: 1e3 };
}
let q = { e: up([...(await import('../src/linedata.js')).LINE_OFFS], -LIM, LIM), p: null, b: [[2, 40], [120, 30], [250, 30], [400, 30]], c: [1.5, 0.19, 0.0075, 0.02] };
q.e = Array.from({ length: K }, (_, k) => q.e[Math.floor(k / K * N)]); q.p = Array(KP).fill(1);
if (out && existsSync(out)) q = JSON.parse(readFileSync(out)).q;
let best = run(q).t, n = 0, acc = 0, sig = 1; const T0 = Date.now(), first = best;
while (Date.now() - T0 < budget * 1000) {
  const c = structuredClone(q), r = rnd(); n++;
  const bump = (A, amp, w) => { const m = rnd() * A.length, a = (rnd() - 0.5) * 2 * amp; for (let i = 0; i < A.length; i++) { let z = Math.abs(i - m); z = Math.min(z, A.length - z); A[i] += a * Math.exp(-((z / w) ** 2)); } };
  if (r < 0.45) bump(c.e, 0.5 * sig, 0.7 + rnd() * 3); else if (r < 0.85) bump(c.p, 0.12 * sig, 0.7 + rnd() * 2.5);
  else if (r < 0.95 && spec.boost && !un) { const b = c.b[Math.floor(rnd() * c.b.length)]; if (rnd() < 0.2) b[0] = rnd() * W.LEN; else b[0] = (b[0] + (rnd() - 0.5) * 30 + W.LEN) % W.LEN; b[1] = Math.max(0, b[1] + (rnd() - 0.5) * 20); }
  else { const i = Math.floor(rnd() * 4); c.c[i] *= 1 + (rnd() - 0.5) * 0.3 * sig; }
  c.e = c.e.map(v => Math.max(-LIM, Math.min(LIM, v)));
  const t = run(c).t; if (t < best) { best = t; q = c; acc++; }
  sig = 0.25 + 0.75 * (0.5 + 0.5 * Math.cos(n / 60));
}
const f = run(q, true);
console.log(cls, first.toFixed(3), '->', best.toFixed(3), 'evaluari', n, 'acceptate', acc, 'vmax', '' + (n / budget).toFixed(0) + '/s');
if (out) writeFileSync(out, JSON.stringify({ cls, t: f.t, q, G: f.G }));
