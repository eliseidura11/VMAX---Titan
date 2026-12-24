// ============================================================ MATERIALE dupa pozele din hala reala:
// asfalt antracit mat, parapete din plastic negru (urme de frecare, suruburi, imbinari), bandeau in carouri, borduri vopsite
// ---------------- zgomot care se repeta fara cusatura
function tileFbm(w, h, cx, cy, oct, seed = 1) {
  const out = new Float32Array(w * h); let amp = 1, tot = 0, s = seed * 9301 + 49297;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let o = 0; o < oct; o++) {
    const nx = cx << o, ny = cy << o, g = new Float32Array(nx * ny); for (let i = 0; i < g.length; i++) g[i] = rnd();
    const X = new Int32Array(w), X1 = new Int32Array(w), FX_ = new Float32Array(w);
    for (let x = 0; x < w; x++) { const u = x / w * nx, i = u | 0, f = u - i; X[x] = i % nx; X1[x] = (i + 1) % nx; FX_[x] = f * f * (3 - 2 * f); }
    for (let y = 0; y < h; y++) {
      const v = y / h * ny, j = v | 0, f = v - j, fy = f * f * (3 - 2 * f), r0 = (j % ny) * nx, r1 = ((j + 1) % ny) * nx, k = y * w;
      for (let x = 0; x < w; x++) { const a = g[r0 + X[x]], b = g[r0 + X1[x]], c = g[r1 + X[x]], d = g[r1 + X1[x]], t = FX_[x]; out[k + x] += amp * ((a + (b - a) * t) * (1 - fy) + (c + (d - c) * t) * fy); }
    }
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
function dataTex(w, h, fn, srgb = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data;
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) { const p = fn(x, y); d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = p.length > 3 ? p[3] : 255; }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = MAX_ANISO; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function normalTex(w, h, H, k) {                                    // relief -> harta de normale
  const at = (x, y) => H[((y + h) % h) * w + ((x + w) % w)], p = [0, 0, 0];
  return dataTex(w, h, (x, y) => { const dx = (at(x + 1, y) - at(x - 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k, l = 1 / Math.sqrt(dx * dx + dy * dy + 1); p[0] = (-dx * l * 0.5 + 0.5) * 255; p[1] = (dy * l * 0.5 + 0.5) * 255; p[2] = (l * 0.5 + 0.5) * 255; return p; });
}

// ---------------- pete, praf si urme de roti, in coordonatele halei: podeaua nu se repeta vizibil nicaieri
const NOISE = (() => {
  const n = 512, a = tileFbm(n, n, 5, 5, 5, 3), b = tileFbm(n, n, 24, 24, 3, 7), c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, n, n); g.lineCap = 'round';
  for (let k = 0; k < 420; k++) {                                   // arce lasate de pneuri
    const x = Math.random() * n, y = Math.random() * n, r = 60 + Math.random() * 260, a0 = Math.random() * 7, l = 0.25 + Math.random() * 0.9, v = Math.random() < 0.72 ? 0 : 255;
    g.strokeStyle = `rgba(${v},${v},${v},${0.03 + Math.random() * 0.09})`; g.lineWidth = 0.7 + Math.random() * 3.4;
    for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { g.beginPath(); g.arc(x + ox, y + oy, r, a0, a0 + l); g.stroke(); }
  }
  const s = g.getImageData(0, 0, n, n).data, f = new Float32Array(n * n); for (let i = 0; i < f.length; i++) f[i] = Math.random();
  const p = [0, 0, 0];
  return dataTex(n, n, (x, y) => { const i = y * n + x; p[0] = a[i] * 255; p[1] = b[i] * 0.6 * 255 + f[i] * 0.4 * 255; p[2] = s[i * 4]; return p; });
})();
const U_NOISE = { value: NOISE };
function worn(mat, o = {}) {                                        // o.k = cat de tare se vad petele
  const { k = 1, rough = 0.2 } = o;
  mat.onBeforeCompile = sh => {
    sh.uniforms.uNoi = U_NOISE;
    sh.fragmentShader = 'uniform sampler2D uNoi;\nfloat gWear;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 q = (cameraPosition - vViewPosition * mat3(viewMatrix)).xz;
        float a = texture2D(uNoi, q * 0.043).r, b = texture2D(uNoi, q.yx * 0.19 + 0.37).r, c = texture2D(uNoi, q * 1.13).g, s = texture2D(uNoi, q * 0.071 + 0.2).b * 0.6 + texture2D(uNoi, q.yx * 0.113).b * 0.4;
        gWear = (a - 0.5) * 1.5 + (b - 0.5) * 0.8;
        diffuseColor.rgb *= clamp(1.0 + ${k.toFixed(2)} * ((a - 0.5) * 0.9 + (b - 0.5) * 0.55 + (c - 0.5) * 0.22 + (s - 0.5) * 1.3), 0.35, 1.9); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + gWear * ${rough.toFixed(2)}, 0.2, 1.0);`);
  };
  return mat;
}

// ---------------- asfaltul: strat antracit cu granulatie fina; mijlocul e lustruit de cauciucuri, marginile sunt prafuite
const asphaltTex = (() => {
  const w = 512, h = 1024, a = tileFbm(w, h, 6, 12, 5, 11), st = tileFbm(w, h, 60, 2, 2, 5), p = [0, 0, 0];
  return dataTex(w, h, (x, y) => {
    const i = y * w + x, u = x / w, edge = Math.min(u, 1 - u) * 7, mid = Math.exp(-(((u - 0.5) / 0.26) ** 2));
    let v = 52 + (a[i] - 0.5) * 22 + (Math.random() - 0.5) * 9 + (st[i] - 0.5) * 16 * mid - mid * 7;
    if (Math.random() < 0.012) v += 10 + Math.random() * 16;        // pietricele care prind lumina
    v += Math.max(0, 1 - edge / 0.7) * (6 + (a[i] - 0.4) * 30);     // praf si bucatele de cauciuc la margine
    p[0] = v + 0.5; p[1] = v; p[2] = v + 1; return p;
  }, true);
})();
const asphaltN = (() => { const n = 512, H = new Float32Array(n * n), b = tileFbm(n, n, 90, 90, 2, 21); for (let i = 0; i < H.length; i++) H[i] = b[i] + Math.random() * 0.25; const t = normalTex(n, n, H, 0.8); t.repeat.set(7, 9); return t; })();
const asphaltR = (() => { const w = 256, h = 512, a = tileFbm(w, h, 5, 10, 4, 31), p = [0, 0, 0]; return dataTex(w, h, (x, y) => { const u = x / w, r = 0.84 - 0.2 * Math.exp(-(((u - 0.5) / 0.2) ** 2)) + (a[y * w + x] - 0.5) * 0.24; p[0] = p[1] = p[2] = r * 255; return p; }); })();

// ---------------- parapetul: 7,2 m de panouri negre pe textura (3 panouri a cate 2,4 m)
const WALL_H = 0.62, WALL_U = 7.2;
function scuffs(g, w, h, y0, y1, n) {
  for (let k = 0; k < n; k++) {
    const y = y0 + Math.random() ** 0.8 * (y1 - y0), l = 10 + Math.random() ** 3 * 420, x = Math.random() * w, v = Math.random() < 0.3 ? 5 : 90 + Math.random() * 90;
    g.strokeStyle = `rgba(${v},${v},${v + 3},${0.03 + Math.random() ** 3 * 0.34})`; g.lineWidth = 0.5 + Math.random() ** 3 * 3.5;
    for (const o of [-w, 0, w]) { g.beginPath(); g.moveTo(x + o, y); g.quadraticCurveTo(x + o + l / 2, y + (Math.random() - 0.5) * 9, x + o + l, y + (Math.random() - 0.5) * 7); g.stroke(); }
  }
}
function wordmark(g, x, y, s, col = '#f1f1ee') {
  g.save(); g.translate(x, y); g.transform(1, 0, -0.2, 1, 0, 0); g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = `900 ${s}px "Arial Black", Arial`;
  const a = g.measureText('V').width, b = g.measureText('MAX').width; g.fillStyle = '#d8150e'; g.fillText('V', -(a + b) / 2, 0); g.fillStyle = col; g.fillText('MAX', -(a + b) / 2 + a * 0.93, 0); g.restore();
}
const wallTexOf = kind => canvasTex(2048, 256, (g, w, h) => {
  g.fillStyle = '#19191a'; g.fillRect(0, 0, w, h);
  const ty = h * 0.05, th = h * 0.27, cs = th / 3;
  if (kind === 1) {                                                 // banda in carouri, cu numele pistei din loc in loc
    const n = Math.round(w / cs / 2) * 2, cw = w / n;
    for (let x = 0; x < n; x++) for (let y = 0; y < 3; y++) { g.fillStyle = (x + y) % 2 ? '#101011' : '#dcdcd8'; g.fillRect(x * cw, ty + y * cs, cw + 0.5, cs + 0.5); }
    for (let k = 0; k < 3; k++) { const cx = w * (k + 0.5) / 3; g.fillStyle = '#101011'; g.fillRect(cx - 82, ty, 164, th); wordmark(g, cx, ty + th / 2 + 3, 50); }
  } else if (kind === 2) {                                          // banda portocalie cu sageti spre iesirea din viraj
    g.fillStyle = '#d63a12'; g.fillRect(0, ty, w, th); g.fillStyle = '#121213'; const n = 32, cw = w / n;
    for (let k = 0; k < n; k++) { if (k % 8 > 5) continue; const x = k * cw + 8; g.beginPath(); g.moveTo(x, ty + 7); g.lineTo(x + 20, ty + 7); g.lineTo(x + 42, ty + th / 2); g.lineTo(x + 20, ty + th - 7); g.lineTo(x, ty + th - 7); g.lineTo(x + 22, ty + th / 2); g.fill(); }
  }
  for (let k = 0; k < 900; k++) { const v = Math.random() < 0.7 ? 0 : 200; g.fillStyle = `rgba(${v},${v},${v},${Math.random() * 0.13})`; g.fillRect(Math.random() * w, ty + Math.random() * th, 1 + Math.random() * 9, 1 + Math.random() * 3); }
  scuffs(g, w, h, h * 0.42, h * 0.8, 95); scuffs(g, w, h, ty, h * 0.35, 40);
  for (let k = 0; k < 26; k++) {                                    // locuri lovite: pete mate, inguste, cu zgarieturi oblice
    const x = Math.random() * w, y = h * (0.45 + Math.random() * 0.3), l = 60 + Math.random() * 260, gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, `rgba(96,96,100,${0.1 + Math.random() * 0.16})`); gr.addColorStop(1, 'rgba(96,96,100,0)');
    g.save(); g.translate(x, y); g.scale(l, 9 + Math.random() * 22); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
  }
  for (let k = 0; k < 3; k++) { const x = w * k / 3; g.fillStyle = '#020202'; g.fillRect(x, 0, 3, h); g.fillStyle = 'rgba(150,150,155,.25)'; g.fillRect(x + 3, 0, 1.5, h);
    for (const [dx, dy] of [[14, 0.42], [14, 0.8], [w / 3 - 12, 0.42], [w / 3 - 12, 0.8]]) { g.fillStyle = '#050505'; g.beginPath(); g.arc(x + dx, h * dy, 5.5, 0, 7); g.fill(); g.fillStyle = '#6d6f73'; g.beginPath(); g.arc(x + dx, h * dy, 3.6, 0, 7); g.fill(); g.fillStyle = '#c9cbd0'; g.fillRect(x + dx - 2, h * dy - 3, 3, 1.6); } }
  const gr = g.createLinearGradient(0, h * 0.82, 0, h); gr.addColorStop(0, 'rgba(70,68,64,0)'); gr.addColorStop(1, 'rgba(70,68,64,.42)'); g.fillStyle = gr; g.fillRect(0, h * 0.82, w, h);   // praf jos
});
const WALL_MAPS = (() => {
  const w = 1024, h = 128, long = tileFbm(w, h, 9, 1, 3, 41), sm = tileFbm(w, h, 64, 6, 3, 43), H = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, px = x % (w / 3); H[i] = long[i] * 5.5 + sm[i] * 0.35 + (px < 2 || px > w / 3 - 2 ? -0.7 : 0); for (const dx of [7, w / 3 - 6]) for (const dy of [0.42, 0.8]) { const q = Math.hypot(px - dx, y - h * dy); if (q < 3) H[i] += 0.8; } }
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d'); g.fillStyle = 'rgb(82,82,82)'; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgb(108,108,108)'; g.fillRect(0, h * 0.05, w, h * 0.27);
  for (let k = 0; k < 130; k++) { const v = 90 + Math.random() * 110 | 0; g.fillStyle = `rgba(${v},${v},${v},${0.1 + Math.random() * 0.3})`; g.fillRect(Math.random() * w, h * (0.3 + Math.random() * 0.68), 8 + Math.random() ** 3 * 200, 0.6 + Math.random() * 2); }
  const rough = new THREE.CanvasTexture(c); rough.wrapS = rough.wrapT = THREE.RepeatWrapping; rough.anisotropy = MAX_ANISO;
  return { normal: normalTex(w, h, H, 0.55), rough };
})();
// vopseaua bordurilor: tocita, cu urme negre de cauciuc in lungul ei
const paintTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, w, h);
  for (let k = 0; k < 2600; k++) { const v = 20 + Math.random() * 60; g.fillStyle = `rgba(${v},${v},${v},${Math.random() * 0.35})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); }
  for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(18,18,20,${0.03 + Math.random() * 0.14})`; const x = Math.random() * w, y = Math.random() * h, l = 60 + Math.random() * 400; for (const o of [0, -h]) g.fillRect(x, y + o, 2 + Math.random() * 16, l); }
});
const gateTex = canvasTex(256, 64, (g, w, h) => {
  for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#c9130c' : '#dcdcd8'; g.beginPath(); g.moveTo(k * 40 - 20, h); g.lineTo(k * 40 + 20, 0); g.lineTo(k * 40 + 60, 0); g.lineTo(k * 40 + 20, h); g.fill(); }
  scuffs(g, w, h, 0, h, 60);
});
const wallMat = kind => new THREE.MeshStandardMaterial({ map: wallTexOf(kind), normalMap: WALL_MAPS.normal, normalScale: new THREE.Vector2(0.45, 0.45), roughnessMap: WALL_MAPS.rough, roughness: 1, envMapIntensity: 1.8, side: THREE.DoubleSide });
const MAT = {
  road: worn(new THREE.MeshStandardMaterial({ map: asphaltTex, normalMap: asphaltN, normalScale: new THREE.Vector2(0.28, 0.28), roughnessMap: asphaltR, roughness: 1, side: THREE.DoubleSide })),
  paint: worn(new THREE.MeshStandardMaterial({ map: paintTex, vertexColors: true, roughness: 0.55, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }), { k: 0.4, rough: 0.1 }),
  walls: [wallMat(0), wallMat(1), wallMat(2)],
  wallTop: new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.42, side: THREE.DoubleSide }),
  glass: new THREE.MeshStandardMaterial({ color: 0x0b0d0e, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, roughness: 0.08, metalness: 0, normalMap: WALL_MAPS.normal, normalScale: new THREE.Vector2(0.1, 0.1), side: THREE.DoubleSide, depthWrite: false }),
  bumper: new THREE.MeshStandardMaterial({ color: 0xd21a0c, roughness: 0.32, side: THREE.DoubleSide }),
  post: new THREE.MeshStandardMaterial({ color: 0x0d0d0e, metalness: 0.2, roughness: 0.42 }),
  hex: new THREE.MeshStandardMaterial({ color: 0x0e0e0f, roughness: 0.48 }),
  deck: new THREE.MeshStandardMaterial({ color: 0x101012, roughness: 0.75, side: THREE.DoubleSide }),
  underLight: new THREE.MeshBasicMaterial({ color: 0xf2f7ff, name: 'hdr:5' }),
  fascia: new THREE.MeshStandardMaterial({ color: 0x0d0d0e, roughness: 0.45, side: THREE.DoubleSide }),
  pillar: new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.5, metalness: 0.2 }),
  gate: new THREE.MeshStandardMaterial({ map: gateTex, roughness: 0.5, side: THREE.DoubleSide }),
  steel: new THREE.MeshStandardMaterial({ color: 0xa9adb2, metalness: 0.9, roughness: 0.34 }),
};
