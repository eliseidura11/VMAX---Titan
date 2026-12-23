// strange rezultatele din reflap.mjs in src/reflaps.js: node tools/pack.mjs adult.json vmax.json junior.json
import { readFileSync, writeFileSync } from 'node:fs';
const GQ = 0.0165, GH = 0.0045, wrap = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI, o = {};
for (const f of process.argv.slice(2)) {
  const { cls, t, q, G } = JSON.parse(readFileSync(f)), T = Math.round(t * 1000), b = [T >> 8, T & 255], i16 = v => { v = Math.round(v) & 0xffff; b.push(v >> 8, v & 255); };
  let [x, z, h] = G[0]; x = Math.round(x * 100) / 100; z = Math.round(z * 100) / 100; h = Math.round(wrap(h) * 1000) / 1000; i16(x * 100); i16(z * 100); i16(h * 1000);
  let worst = 0;
  for (const p of G.slice(1)) { const c = (v, u) => Math.max(-127, Math.min(127, Math.round(v / u))), A = c(p[0] - x, GQ), B = c(p[1] - z, GQ), C = c(wrap(p[2] - h), GH); x += A * GQ; z += B * GQ; h += C * GH; b.push(A & 255, B & 255, C & 255); worst = Math.max(worst, Math.hypot(p[0] - x, p[1] - z)); }
  o[cls] = { t: +t.toFixed(3), g: Buffer.from(b).toString('base64url'), e: q.e.map(v => +v.toFixed(4)), p: q.p.map(v => +v.toFixed(4)), c: q.c.map(v => +v.toFixed(6)), b: q.b.map(v => v.map(n => +n.toFixed(2))) };
  console.log(cls, t.toFixed(3), 'eroare maxima', worst.toFixed(3), 'm', 'octeti', b.length);
}
writeFileSync(new URL('../src/reflaps.js', import.meta.url), '// Generat de tools/reflap.mjs + tools/pack.mjs: turul de referinta al fiecarei clase (timp, traiectorie, linie, ritm)\nexport const REF_LAPS = ' + JSON.stringify(o) + ';\n');
