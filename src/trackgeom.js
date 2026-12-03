// Construieste esantioanele pistei: centru, directie, normala, inaltime, curbura.
import { TRACK_POINTS, FINISH_POINT, TRACK_WIDTH } from './trackdata.js';

export function buildTrackSamples(THREE, step = 0.5) {
  const curve = new THREE.CatmullRomCurve3(
    TRACK_POINTS.map(p => new THREE.Vector3(p[0], p[2], p[1])), true, 'centripetal');
  let pts = curve.getSpacedPoints(Math.round(curve.getLength() / 0.25)).slice(0, -1).map(v => [v.x, v.y, v.z]);
  // netezire (relaxare Laplace) ca sa nu ramana viraje imposibile
  for (let it = 0; it < 40; it++) {
    const n = pts.length, out = new Array(n);
    for (let i = 0; i < n; i++) {
      const a = pts[(i - 2 + n) % n], b = pts[(i - 1 + n) % n], c = pts[i], d = pts[(i + 1) % n], e = pts[(i + 2) % n];
      out[i] = [0, 1, 2].map(k => (a[k] + b[k] * 2 + c[k] * 2 + d[k] * 2 + e[k]) / 8);
    }
    pts = out;
  }
  // reesantionare la pas egal
  const cum = [0];
  for (let i = 1; i <= pts.length; i++) {
    const p = pts[i - 1], q = pts[i % pts.length];
    cum.push(cum[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]));
  }
  const L = cum[cum.length - 1], N = Math.round(L / step), ds = L / N;
  const res = []; let j = 0;
  for (let k = 0; k < N; k++) {
    const s = k * ds; while (cum[j + 1] < s) j++;
    const t = (s - cum[j]) / (cum[j + 1] - cum[j]), p = pts[j], q = pts[(j + 1) % pts.length];
    res.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]);
  }
  // rotim ca indexul 0 sa fie linia de start/sosire
  let best = 0, bd = 1e9;
  res.forEach((p, i) => { const d = Math.hypot(p[0] - FINISH_POINT[0], p[2] - FINISH_POINT[1]); if (d < bd) { bd = d; best = i; } });
  const S = res.slice(best).concat(res.slice(0, best));
  const samples = S.map((p, i) => {
    const a = S[(i - 1 + N) % N], b = S[(i + 1) % N];
    let tx = b[0] - a[0], tz = b[2] - a[2]; const tl = Math.hypot(tx, tz); tx /= tl; tz /= tl;
    return { x: p[0], y: p[1], z: p[2], tx, tz, rx: -tz, rz: tx, slope: (b[1] - a[1]) / (2 * ds), s: i * ds, curv: 0 };
  });
  for (let i = 0; i < N; i++) { // curbura cu semn (pozitiv = vireaza spre dreapta-normala)
    const a = samples[(i - 4 + N) % N], b = samples[(i + 4) % N];
    let da = Math.atan2(b.tz, b.tx) - Math.atan2(a.tz, a.tx);
    while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    samples[i].curv = da / (8 * ds);
  }
  return { samples, length: L, ds, width: TRACK_WIDTH };
}
