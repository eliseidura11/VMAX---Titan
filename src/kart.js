// ============================================================ kartul 3D: Sodi RSX2 (electric)
// Dupa fisa tehnica: lungime 1865 mm, latime 1350 mm, inaltime caroserie 630 mm, cu roll bar 1040 mm,
// roti fata Ø262 mm, spate Ø291 mm, garda la sol 55 mm. Axe: x = inainte, y = sus, z = lateral, solul la y = 0.
// Doar functii si cache-uri aici: fisierul se incarca inaintea lui main.js (care are canvasTex, materialele LED etc.).
const KART_GEO = {};
const KART_TEX = {};

// carena/bot: profil lateral (x, y) extrudat pe z; capetele primesc decorul, peretii culoarea simpla
function kartExtrude(key, pts, depth, bevel, z0, taper = 0, yA = 0, yB = 1) {
  if (KART_GEO[key]) return KART_GEO[key];
  const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 8 });
  g.translate(0, 0, z0);
  const pos = g.attributes.position, uv = g.attributes.uv;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const cap = g.groups[0];
  for (let i = cap.start; i < cap.start + cap.count; i++) uv.setXY(i, (pos.getX(i) - x0) / (x1 - x0), (pos.getY(i) - y0) / (y1 - y0));
  // peretii (partea de sus a carenei): decorul proiectat de deasupra
  const wall = g.groups[1], zA = z0 - bevel, zB = z0 + depth + bevel;
  for (let i = wall.start; i < wall.start + wall.count; i++) uv.setXY(i, (pos.getX(i) - x0) / (x1 - x0), (pos.getZ(i) - zA) / (zB - zA));
  if (taper) for (let i = 0; i < pos.count; i++) {        // botul se ingusteaza spre volan
    const t = Math.min(1, Math.max(0, (pos.getY(i) - yA) / (yB - yA)));
    pos.setZ(i, pos.getZ(i) * (1 - taper * t));
  }
  g.computeVertexNormals();
  return (KART_GEO[key] = g);
}

// bara de protectie: profil cu nervuri (offset fata de linia de centru, y) "maturat" pe conturul kartului
function kartBumperGeo() {
  if (KART_GEO.bumper) return KART_GEO.bumper;
  const half = [[0.89, 0], [0.875, 0.32], [0.82, 0.56], [0.64, 0.632], [0.4, 0.61], [0.12, 0.575], [-0.15, 0.6], [-0.4, 0.632], [-0.7, 0.632], [-0.84, 0.56], [-0.885, 0.3]];
  const pts = [...half, [-0.89, 0], ...half.slice(1).reverse().map(([x, z]) => [x, -z])].map(([x, z]) => new THREE.Vector3(x, 0, z));
  // conturul are ordinea (fata -> stanga -> spate -> dreapta); il inchidem fara sa repetam primul punct
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const S = 140, prof = [
    [-0.05, 0.075], [0.025, 0.065], [0.045, 0.085], [0.045, 0.11], [0.04, 0.12], [0.04, 0.13], [0.048, 0.14], [0.048, 0.17],
    [0.041, 0.18], [0.041, 0.19], [0.05, 0.2], [0.05, 0.235], [0.04, 0.255], [0.02, 0.268], [-0.035, 0.27], [-0.05, 0.255]];
  const P = prof.length, posA = [], idx = [];
  for (let i = 0; i < S; i++) {
    const u = i / S, p = curve.getPointAt(u), t = curve.getTangentAt(u);
    let nx = t.z, nz = -t.x; if (nx * p.x + nz * p.z < 0) { nx = -nx; nz = -nz; }
    for (const [o, y] of prof) posA.push(p.x + nx * o, y, p.z + nz * o);
  }
  for (let i = 0; i < S; i++) for (let j = 0; j < P; j++) {
    const a = i * P + j, b = ((i + 1) % S) * P + j, c = ((i + 1) % S) * P + (j + 1) % P, d = i * P + (j + 1) % P;
    idx.push(a, b, c, a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(posA, 3)); g.setIndex(idx); g.computeVertexNormals();
  // podeaua kartului: acelasi contur, putin mai mic
  const fl = new THREE.Shape(pts.map(v => new THREE.Vector2(v.x * 0.95, v.z * 0.93)));
  const fg = new THREE.ShapeGeometry(fl, 6); fg.rotateX(Math.PI / 2); fg.translate(0, 0.07, 0);
  KART_GEO.floor = fg;
  return (KART_GEO.bumper = g);
}

// pneu slick cu umeri rotunjiti
function kartTire(r, w) {
  const key = 'tire' + r + '_' + w; if (KART_GEO[key]) return KART_GEO[key];
  const pts = [], rr = Math.min(0.04, w * 0.28), ri = r * 0.62;
  pts.push(new THREE.Vector2(ri, -w / 2));
  for (let k = 0; k <= 6; k++) { const a = -Math.PI / 2 + k / 6 * Math.PI / 2; pts.push(new THREE.Vector2(r - rr + Math.cos(a) * rr, -w / 2 + rr + Math.sin(a) * rr)); }
  for (let k = 0; k <= 6; k++) { const a = k / 6 * Math.PI / 2; pts.push(new THREE.Vector2(r - rr + Math.cos(a) * rr, w / 2 - rr + Math.sin(a) * rr)); }
  pts.push(new THREE.Vector2(ri, w / 2));
  const g = new THREE.LatheGeometry(pts, 28); g.rotateX(Math.PI / 2);
  return (KART_GEO[key] = g);
}

// teava de-a lungul unui traseu (roll bar, volan)
function kartTube(key, pts, r, closed = false) {
  if (KART_GEO[key]) return KART_GEO[key];
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), closed, 'centripetal');
  return (KART_GEO[key] = new THREE.TubeGeometry(c, closed ? 56 : 40, r, 8, closed));
}

// decorul carenelor: negru lucios, zona de carbon, "sageti" in culoarea kartului si dungi subtiri
function kartLivery(main, accent) {
  const key = 'liv' + main + '_' + accent; if (KART_TEX[key]) return KART_TEX[key];
  const hex = c => '#' + c.toString(16).padStart(6, '0');
  return (KART_TEX[key] = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#0e0e10'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 6) for (let x = 0; x < w * 0.42; x += 6) { g.fillStyle = ((x + y) / 6) % 2 ? '#1b1c1f' : '#121315'; g.fillRect(x, y, 6, 6); } // carbon
    const poly = (c, ...p) => { g.fillStyle = c; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.fill(); };
    poly(hex(main), w * 0.3, h, w * 0.58, 0, w * 0.86, 0, w * 0.62, h);
    poly(hex(main), w * 0.7, h, w * 0.92, 0, w, 0, w, h * 0.35, w * 0.86, h);
    poly(hex(accent), w * 0.255, h, w * 0.535, 0, w * 0.555, 0, w * 0.275, h);
    poly(hex(accent), w * 0.635, h, w * 0.875, 0, w * 0.89, 0, w * 0.65, h);
    poly('#e9e9e9', w * 0.44, h, w * 0.5, h * 0.62, w * 0.52, h * 0.62, w * 0.46, h);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, h * 0.06, w, 3);           // reflexie a muchiei
  }, false));
}
// panoul din spate: fante orizontale colorate si un "V" alb pe mijloc
function kartRearTex(main) {
  const key = 'rear' + main; if (KART_TEX[key]) return KART_TEX[key];
  return (KART_TEX[key] = canvasTex(256, 96, (g, w, h) => {
    g.fillStyle = '#0d0d0f'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#' + main.toString(16).padStart(6, '0');
    for (let k = 0; k < 4; k++) { g.fillRect(w * 0.08, 14 + k * 19, w * 0.32, 7); g.fillRect(w * 0.6, 14 + k * 19, w * 0.32, 7); }
    g.fillStyle = '#eee'; g.beginPath(); g.moveTo(w * 0.42, 6); g.lineTo(w * 0.5, h - 8); g.lineTo(w * 0.58, 6); g.lineTo(w * 0.53, 6); g.lineTo(w * 0.5, h * 0.6); g.lineTo(w * 0.47, 6); g.fill();
  }, false));
}
function kartTextTex(text) {
  const key = 'txt' + text; if (KART_TEX[key]) return KART_TEX[key];
  return (KART_TEX[key] = canvasTex(256, 80, (g, w, h) => {
    g.font = 'italic 900 64px Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 6; g.strokeStyle = '#000'; g.strokeText(text, w / 2, h / 2 + 3); g.fillStyle = '#fff'; g.fillText(text, w / 2, h / 2 + 3);
  }, false));
}

// volanul: sculptat (tools/driver), in planul y-z (axa coloanei = x); pilotul il vede dinspre -x, dreapta lui = +z
const DASH = { c: null, t: null, v: '' };                          // ecranul mic de pe volan: viteza si boost-ul, in direct
function dashDraw(spd, boost, on) {
  if (!DASH.c) { DASH.c = document.createElement('canvas'); DASH.c.width = 256; DASH.c.height = 128; DASH.t = new THREE.CanvasTexture(DASH.c); DASH.t.colorSpace = THREE.SRGBColorSpace; DASH.t.anisotropy = 8; }
  const v = spd + '_' + Math.round(boost * 24) + '_' + on; if (v === DASH.v) return; DASH.v = v;
  const g = DASH.c.getContext('2d'); g.fillStyle = '#05080a'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#eaf6ff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '800 92px "Saira Condensed", Arial'; g.fillText(String(spd), 128, 56); for (let i = 0; i < 6; i++) { g.fillStyle = '#16303c'; g.fillRect(14 + i * 38.5, 104, 35, 14); const f = Math.max(0, Math.min(1, boost * 6 - i)); g.fillStyle = on ? '#ffffff' : '#6fd6ff'; g.fillRect(14 + i * 38.5, 104, 35 * f, 14); }
  DASH.t.needsUpdate = true;
}
function kartSteeringWheel(parent) {
  const l = matchMedia('(pointer: coarse)').matches ? 1 : 0, G0 = drvGeos(), M = drvBase(); dashDraw(0, 1, false);
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  add(G0.grip[l], M.grip, 0, 0, 0); add(G0.plate[l], M.plate, 0, 0, 0);
  const mats = KART_TEX.swMats ||= {
    bolt: new THREE.MeshStandardMaterial({ color: 0x9a9da2, roughness: 0.32, metalness: 0.95 }), hole: new THREE.MeshStandardMaterial({ color: 0x060607, roughness: 0.8 }),
    green: new THREE.MeshPhysicalMaterial({ color: 0x0a6e27, emissive: 0x10a040, emissiveIntensity: 0.18, roughness: 0.35, clearcoat: 0.6 }), red: new THREE.MeshPhysicalMaterial({ color: 0x8e0c08, roughness: 0.35, clearcoat: 0.6 }),
    dash: new THREE.MeshBasicMaterial({ map: DASH.t }),
  };
  if (!KART_GEO.bolt) {
    KART_GEO.bolt = new THREE.CylinderGeometry(0.0046, 0.0052, 0.005, 18).rotateZ(Math.PI / 2); KART_GEO.hex = new THREE.CylinderGeometry(0.0023, 0.0023, 0.0052, 6).rotateZ(Math.PI / 2);
    KART_GEO.btn = new THREE.LatheGeometry([[0, -0.006], [0.0098, -0.006], [0.0098, 0], [0.0086, 0.0012], [0.0072, 0.0012], [0.0072, 0.0046], [0.006, 0.006], [0, 0.0066]].map(p => new THREE.Vector2(...p)), 24).rotateZ(Math.PI / 2);
  }
  const bolts = []; for (const [y, z] of [[0.0595, 0.079], [0.0595, -0.079], [-0.056, 0.079], [-0.056, -0.079]]) bolts.push([y, z]);
  for (const [y, z] of bolts) { add(KART_GEO.bolt, mats.bolt, -0.0055, y, z); add(KART_GEO.hex, mats.hole, -0.0058, y, z); }
  add(KART_GEO.btn, mats.green, -0.0042, 0.0375, -0.052).scale.setScalar(0.9); add(KART_GEO.btn, mats.red, -0.0042, 0.0375, 0.052).scale.setScalar(0.9);
  add(new THREE.PlaneGeometry(0.069, 0.0345), mats.dash, -0.0212, 0.004, 0).rotation.y = -Math.PI / 2;
}

// ---------------- roata: anvelopa slick cu flanc marcat, janta turnata de 5 inci, butuc cu piulita
function kartWheelGeo(front) {
  const key = 'whl' + front; if (KART_GEO[key]) return KART_GEO[key];
  const r = front ? 0.1447 : 0.1514, w = front ? 0.132 : 0.178, h = w / 2, ri = 0.066, seg = matchMedia('(pointer: coarse)').matches ? 32 : 72, half = [[ri, h * 0.80], [ri + 0.004, h * 0.90], [ri + 0.010, h * 0.955], [ri + 0.024, h * 0.995], [ri + 0.040, h], [r - 0.027, h * 0.985], [r - 0.016, h * 0.95], [r - 0.0075, h * 0.885], [r - 0.0025, h * 0.80], [r - 0.0006, h * 0.68], [r, h * 0.3], [r, 0]];
  const pts = [...half.map(([a, b]) => [a, -b]), ...half.slice(0, -1).reverse()], L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const tire = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg), uv = tire.attributes.uv; for (let i = 0; i <= seg; i++) for (let j = 0; j < pts.length; j++) uv.setXY(i * pts.length + j, i / seg, L[j] / L[L.length - 1]);
  tire.rotateX(Math.PI / 2);
  const M = [], lathe = (p, s = seg) => M.push(new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), s));
  for (const sd of [1, -1]) {                                        // butoiul jantei: buza rulata, treapta, fund
    const q = [[0.0675, h * 0.80], [0.0700, h * 0.865], [0.0685, h * 0.885], [0.0655, h * 0.87], [0.0630, h * 0.80], [0.0600, h * 0.55], [0.0560, h * 0.30], [0.0545, h * 0.12]].map(([a, b]) => [a, b * sd]); lathe(sd > 0 ? q : q.reverse());
  }
  const disc = new THREE.Shape(); disc.absarc(0, 0, 0.0555, 0, Math.PI * 2);                                                                             // discul cu 6 decupaje
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, p = new THREE.Path(), R1 = 0.030, R2 = 0.0475, d1 = 0.27, d2 = 0.36; p.moveTo(Math.cos(a - d1) * R1, Math.sin(a - d1) * R1); p.absarc(0, 0, R1, a - d1, a + d1, false); p.lineTo(Math.cos(a + d2) * R2, Math.sin(a + d2) * R2); p.absarc(0, 0, R2, a + d2, a - d2, true); disc.holes.push(p); }
  const dg = new THREE.ExtrudeGeometry(disc, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.0018, bevelSize: 0.0016, bevelSegments: 2, curveSegments: 18 }); dg.translate(0, 0, h * 0.18); dg.rotateX(-Math.PI / 2);
  const dg2 = dg.clone(); dg2.rotateX(Math.PI); M.push(dg, dg2);
  M.push(new THREE.CylinderGeometry(0.0235, 0.0235, w * 0.60, 28), new THREE.CylinderGeometry(0.0125, 0.0125, w * 0.78, 6), new THREE.CylinderGeometry(0.0075, 0.0075, w * 0.88, 16));
  for (let k = 0; k < 3; k++) for (const sd of [1, -1]) { const a = k * Math.PI * 2 / 3 + 0.52; M.push(new THREE.CylinderGeometry(0.0052, 0.0052, 0.007, 6).translate(Math.cos(a) * 0.0185, sd * w * 0.305, Math.sin(a) * 0.0185)); }
  M.push(new THREE.CylinderGeometry(0.0028, 0.0028, 0.016, 10).rotateX(0.5).translate(0, h * 0.62, 0.052));
  const rim = mergeGeo(M); rim.rotateX(Math.PI / 2);
  return (KART_GEO[key] = { tire, rim });
}
function kartWheelMats() {
  if (KART_TEX.whl) return KART_TEX.whl;
  // de-a curmezisul: flanc, umar, banda de rulare lustruita, umar, flanc
  const map = canvasTex(2048, 512, (g, w, h) => {
    g.fillStyle = '#8c8c8c'; g.fillRect(0, 0, w, h); const gr = g.createLinearGradient(0, 0, 0, h); for (const [p, c] of [[0, '#565656'], [0.2, '#6a6a6a'], [0.27, '#8a8a88'], [0.33, '#a9a8a4'], [0.5, '#9b9a96'], [0.67, '#a9a8a4'], [0.73, '#8a8a88'], [0.8, '#6a6a6a'], [1, '#565656']]) gr.addColorStop(p, c); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${Math.random() < 0.6 ? '20,20,20' : '190,186,178'},${Math.random() * 0.16})`; g.fillRect(Math.random() * w, h * (0.27 + Math.random() * 0.46), 20 + Math.random() * 260, 1 + Math.random() * 2.5); }   // granulatie in directia de mers
    g.textBaseline = 'middle'; g.textAlign = 'center';
    for (const sd of [0, 1]) for (let k = 0; k < 3; k++) { g.save(); g.translate(w * (k + 0.5) / 3, h * (sd ? 0.872 : 0.128)); if (sd) g.scale(1, 1); else g.rotate(Math.PI); g.scale(-1, 1); g.fillStyle = '#d9d6cc'; g.font = 'italic 900 62px "Arial Black", Arial'; g.fillText('VMAX', -120, 2); g.fillStyle = '#a5a39c'; g.font = '700 25px Arial'; g.fillText('SLICK  10x4.50-5', 116, 2); g.restore(); }
    for (const y of [0.055, 0.2, 0.8, 0.945]) { g.fillStyle = 'rgba(20,20,20,.55)'; g.fillRect(0, h * y, w, 3); g.fillStyle = 'rgba(200,200,200,.25)'; g.fillRect(0, h * y + 3, w, 2); }
  });
  map.wrapS = THREE.RepeatWrapping;
  return (KART_TEX.whl = { tire: photo(new THREE.MeshStandardMaterial({ map, color: 0x2a2a2b, roughness: 0.88 }), { t: 'rubber', s: 3.2, k: 0.7, n: 1, r: 0.08, obj: true }), rim: photo(new THREE.MeshStandardMaterial({ color: 0x9a9da1, metalness: 0.92, roughness: 0.36 }), { t: 'steel', s: 5, k: 0.35, n: 0.6, r: 0.25, obj: true }) });
}

function makeKart(main, accent, num, helmetColor, suit = 0x1a1a1c) {
  const kg = new THREE.Group();                 // kartul intreg
  const g = new THREE.Group(); kg.add(g);       // caroseria procedurala (inlocuita de modelul RSX2 cand se incarca)
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.1, ...o });
  const plastic = M(0x141416, { roughness: 0.55 }), gloss = M(0x0d0d0f, { roughness: 0.22 });
  const mainM = M(main, { roughness: 0.25 });
  const livM = M(0xffffff, { map: kartLivery(main, accent), roughness: 0.22 });
  const steel = M(0xb8bcc4, { metalness: 0.9, roughness: 0.22 }), tube = M(0x111113, { metalness: 0.5, roughness: 0.35 });
  const add = (geo, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const box = (w, h, d, mat, x, y, z, parent) => add(roundBox(w, h, d), mat, x, y, z, parent);
  const cyl = (r, len, mat, x, y, z, axis, seg = 10) => {
    const m = add(new THREE.CylinderGeometry(r, r, len, seg), mat, x, y, z);
    if (axis === 'x') m.rotation.z = Math.PI / 2; else if (axis === 'z') m.rotation.x = Math.PI / 2; return m;
  };

  // bara de protectie integrala (neagra, cu nervuri) + podea
  add(kartBumperGeo(), new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.5, side: THREE.DoubleSide }), 0, 0, 0);
  add(KART_GEO.floor, M(0x0c0c0d, { roughness: 0.7, side: THREE.DoubleSide }), 0, 0, 0);

  // carenele laterale (urca spre spate, acopera rotile din spate)
  const pod = [[0.14, 0.15], [0.14, 0.25], [-0.04, 0.34], [-0.5, 0.415], [-0.74, 0.405], [-0.84, 0.33], [-0.84, 0.29], [-0.36, 0.29], [-0.3, 0.15]];
  for (const sd of [1, -1]) {
    add(kartExtrude('pod' + sd, pod, 0.24, 0.025, sd > 0 ? 0.355 : -0.595), livM, 0, 0, 0);
    const t = add(new THREE.PlaneGeometry(0.26, 0.08), new THREE.MeshBasicMaterial({ map: kartTextTex('RSX2'), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }), -0.42, 0.345, sd * 0.623);
    t.rotation.y = sd > 0 ? 0 : Math.PI; t.rotation.z = 0.08 * sd;
  }
  // botul inalt, ingustat spre volan, cu numarul pe el
  const nose = [[0.9, 0.17], [0.9, 0.25], [0.62, 0.32], [0.34, 0.45], [0.22, 0.53], [0.15, 0.53], [0.15, 0.42], [0.3, 0.24], [0.5, 0.15]];
  add(kartExtrude('nose', nose, 0.26, 0.025, -0.13, 0.42, 0.2, 0.56), [livM, mainM], 0, 0, 0);
  const plateGeo = new THREE.PlaneGeometry(0.15, 0.15); plateGeo.rotateZ(-Math.PI / 2); plateGeo.rotateX(-Math.PI / 2);
  const plate = add(plateGeo, new THREE.MeshStandardMaterial({ map: numberTex(num, '#0e0e10', '#fff'), roughness: 0.25, polygonOffset: true, polygonOffsetFactor: -2 }), 0.41, 0.445, 0);
  plate.rotation.z = -Math.atan2(0.13, 0.28);
  // aripioarele din fata, cu farurile LED la colturi
  for (const sd of [1, -1]) {
    const wing = [[0.875, 0.1], [0.86, 0.36], [0.79, 0.57], [0.64, 0.6], [0.7, 0.33], [0.74, 0.1]].map(([x, z]) => [x, z * sd]);
    const wg = add(kartExtrude('wing' + sd, wing, 0.06, 0.018, 0), livM, 0, 0, 0);
    wg.rotation.x = Math.PI / 2; wg.position.y = 0.37;
    const a = Math.atan2(0.21, 0.07);                            // muchia din fata a aripioarei
    const led = add(new THREE.PlaneGeometry(0.22, 0.034), KLED_DOT, 0.852, 0.333, sd * 0.47);
    led.rotation.y = Math.PI / 2 - sd * (Math.PI / 2 - a);
    const trim = add(new THREE.BoxGeometry(0.004, 0.01, 0.2), mainM, 0, 0, 0); trim.position.copy(led.position); trim.position.y -= 0.022; trim.rotation.y = led.rotation.y - Math.PI / 2;
  }
  // spatele: panou cu fante + stopuri LED rosii
  const rp = add(new THREE.PlaneGeometry(0.62, 0.15), M(0xffffff, { map: kartRearTex(main), roughness: 0.3 }), -0.868, 0.335, 0);
  rp.rotation.y = -Math.PI / 2;
  box(0.06, 0.16, 0.66, gloss, -0.835, 0.335, 0);
  for (const z of [-0.43, 0.43]) box(0.02, 0.03, 0.13, KLED_R, -0.948, 0.205, z);

  // scaunul (cupa de plastic) si roll bar-ul dublu cu tetiera
  const seatM = M(0x101012, { roughness: 0.3, metalness: 0.05 });
  box(0.44, 0.06, 0.4, seatM, -0.3, 0.15, 0);
  const back = box(0.06, 0.52, 0.42, seatM, -0.53, 0.42, 0); back.rotation.z = 0.3;
  for (const z of [-0.22, 0.22]) { const sw = box(0.5, 0.26, 0.035, seatM, -0.36, 0.3, z); sw.rotation.z = 0.25; }
  const hoop = (h, w, x) => [[x + 0.06, 0.3, -w], [x, 0.7, -w], [x - 0.01, h - 0.06, -w * 0.85], [x - 0.012, h, 0], [x - 0.01, h - 0.06, w * 0.85], [x, 0.7, w], [x + 0.06, 0.3, w]];
  add(kartTube('hoopO', hoop(1.04, 0.2, -0.66), 0.019), tube, 0, 0, 0);
  add(kartTube('hoopI', hoop(0.94, 0.13, -0.61), 0.016), tube, 0, 0, 0);
  const pad = box(0.05, 0.3, 0.17, plastic, -0.635, 0.76, 0); pad.rotation.z = 0.08;
  box(0.012, 0.16, 0.04, M(0x050506, { roughness: 0.9 }), -0.607, 0.76, 0);              // fanta din tetiera
  box(0.05, 0.12, 0.08, plastic, -0.63, 0.62, -0.23);                                        // transponder

  // mecanica vizibila: punte spate, disc, bara de directie, pedale verde/rosu
  cyl(0.02, 1.08, steel, -0.55, 0.1455, 0, 'z');
  cyl(0.085, 0.012, steel, -0.55, 0.1455, 0.18, 'z', 22);
  cyl(0.011, 0.9, steel, 0.47, 0.13, 0, 'z');
  for (const z of [-0.33, 0.33]) cyl(0.016, 1.3, tube, -0.05, 0.1, z, 'x');
  const pedG = M(0x18b04a, { roughness: 0.4 }), pedR = M(0xd01818, { roughness: 0.4 });
  for (const [z, m] of [[0.09, pedG], [-0.09, pedR]]) { const pd = box(0.03, 0.14, 0.06, m, 0.6, 0.17, z); pd.rotation.z = -0.35; }
  // volanul (ca la RSX2): placa de carbon in X cu 4 ferestre, manere groase de cauciuc, suruburi, buton verde
  const steerG = new THREE.Group(); steerG.position.set(0.02, 0.64, 0); steerG.rotation.z = -0.5; g.add(steerG);
  const steerSpin = new THREE.Group(); steerG.add(steerSpin);
  kartSteeringWheel(steerSpin);
  // pilotul (src/driver.js)
  const drv = makeDriver(suit, helmetColor), driver = drv.group, head = drv.head, torso = new THREE.Group(); kg.add(driver);
  // roti: fata Ø262 x 130, spate Ø291 x 200 (ascunse in mare parte de bara)
  const rubber = photo(M(0x161617, { roughness: 0.82 }), { t: 'rubber', s: 3, k: 0.7, r: 0.1, obj: true }), alloy = M(0x8d9096, { metalness: 0.85, roughness: 0.3 });
  const wheel = (r, w) => {
    const piv = new THREE.Group(); const spin = new THREE.Group(); piv.add(spin);
    spin.add(new THREE.Mesh(kartTire(r, w), rubber));
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.6, w * 0.92, 18), alloy); rim.rotation.x = Math.PI / 2; spin.add(rim);
    for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(r * 1.05, 0.022, w + 0.012), alloy); sp.rotation.z = k * Math.PI / 3; spin.add(sp); }
    return { piv, spin };
  };
  const wheels = [];
  for (const [x, z, r, w, front] of [[0.5, 0.5, 0.131, 0.13, 1], [0.5, -0.5, 0.131, 0.13, 1], [-0.55, 0.47, 0.1455, 0.2, 0], [-0.55, -0.47, 0.1455, 0.2, 0]]) {
    const wh = wheel(r, w); wh.piv.position.set(x, r, z); g.add(wh.piv); wh.front = front; wheels.push(wh);
  }
  // umbra de contact (moale, sub kart)
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.75), BLOB_MAT);
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.055; kg.add(sh);
  // boost: kartul e electric, deci fara flacara; doar o lumina albastra rece pe asfalt, sub spate
  const glow = KART_TEX.glow ||= canvasTex(128, 128, (g, w, h) => { const r = g.createRadialGradient(64, 64, 2, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); }, false);
  const flat = (w, h, x, op) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: glow, color: 0x3fa9ff, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.05, 0); m.visible = false; kg.add(m); return m; };
  const flame = flat(1.9, 2.0, -0.95, 0.4), flameCore = flat(0.7, 1.3, -1.0, 0.5);
  const vis = { group: kg, wheels, steerSpin, driver, head, torso, drv, flame, flameCore, proc: g, look: { main, num },
    procParts: { wheels, steerSpin, steerG } };
  kartUseSteer(vis, vis.procParts);
  kg.traverse(o => { if (o.isMesh && o !== sh && o !== flame && o !== flameCore) o.castShadow = true; });
  RSX2.list.add(vis);
  if (RSX2.parts) rsx2Attach(vis);
  pilotAttach(vis);
  return vis;
}

// mainile se prind de manerele volanului (se rotesc cu el)
function kartUseSteer(vis, src) {
  vis.steerSrc = src; vis.steerSpin = src.steerSpin; vis.wheels = src.wheels;
  if (PILOT.data && vis.drv.pil && !src.own) pilotWheel(vis, src);
  kartArms(vis);
}
const _ka = new THREE.Vector3(), _kb = new THREE.Vector3(), _kY = new THREE.Vector3(0, 1, 0), _kX = new THREE.Vector3(1, 0, 0);
function kartArms(vis) { const c = vis.steerSrc; if (c) drvArms(vis.drv, c.steerG, c.steerSpin.rotation.x); }

// ============================================================ modelul 3D Sodi RSX2 (assets/rsx2_lod*.glb)
// Se incarca doar de pe site (GitHub Pages); deschis ca fisier local, ramane kartul procedural de mai sus.
const RSX2 = { list: new Set(), parts: null, file: '', base: null };
const RSX2_FILES = ['', 'assets/rsx2_lod2.glb', 'assets/rsx2_lod1.glb', 'assets/rsx2_lod0.glb'];   // dupa calitatea grafica
function rsx2Load(q) {
  const f = q > 0 && window.__RSX2 ? 'inclus' : RSX2_FILES[q] || '';
  const A = window.THREE_ADDONS;
  if (!f || !A || !A.GLTFLoader || (location.protocol === 'file:' && !window.__RSX2)) { RSX2.file = ''; rsx2Apply(null); return; }
  if (RSX2.file === f) return;
  RSX2.file = f;
  const src = window.__RSX2 ? 'data:model/gltf-binary;base64,' + window.__RSX2 : f;
  new A.GLTFLoader().load(src, gltf => {
    if (RSX2.file !== f) return;
    const parts = {};
    gltf.scene.traverse(o => { if (o.isMesh) parts[o.name] = { geo: o.geometry, pos: o.position.clone(), axis: o.userData.axis, mat: o.material }; });
    if (!parts.Root || !parts.Steering) return;
    RSX2.base = parts.Root.mat;
    // volanul din model e vertical; la RSX2 real coloana e inclinata (~26°): partea de sus a volanului spre fata
    parts.axis = new THREE.Vector3(Math.cos(0.45), -Math.sin(0.45), 0);
    rsx2Apply(parts);
  }, undefined, e => { console.warn('RSX2: modelul nu s-a incarcat', e); if (RSX2.file === f) RSX2.file = ''; });
}
function rsx2Apply(parts) {
  RSX2.parts = parts;
  for (const vis of RSX2.list) rsx2Attach(vis);
}
function rsx2Forget(vis) { RSX2.list.delete(vis); }

// numarul kartului, desenat peste "10" din textura (in shader)
function rsx2NumTex(num) {
  const key = 'rnum' + num; if (KART_TEX[key]) return KART_TEX[key];
  const t = canvasTex(512, 220, (g, w, h) => {
    g.font = '900 210px Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const m = g.measureText(num).width, sx = Math.min(1, (w - 20) / m);
    g.save(); g.translate(w / 2, h / 2 + 8); g.scale(sx, 1); g.fillStyle = '#ecedec'; g.fillText(num, 0, 0); g.restore();
  }, false);
  return (KART_TEX[key] = t);
}
// materialul unui kart: textura RSX2, cu rosul inlocuit de culoarea kartului si numarul lui
function rsx2Material(main, num, ghost) {
  const m = RSX2.base.clone();
  const u = { uMain: { value: new THREE.Color(main) }, uNum: { value: rsx2NumTex(String(num)) }, uRect: { value: new THREE.Vector4(0.1318, 0.8105, 0.2441, 0.1055) } };
  m.userData = {}; patchMat(m, 'rsx2', sh => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = 'uniform vec3 uMain; uniform sampler2D uNum; uniform vec4 uRect;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec2 nu = (vMapUv - uRect.xy) / uRect.zw;
        if (nu.x > 0.0 && nu.x < 1.0 && nu.y > 0.0 && nu.y < 1.0) { vec4 nc = texture2D(uNum, nu); diffuseColor.rgb = mix(vec3(0.007, 0.007, 0.008), nc.rgb, nc.a); }
        float red = smoothstep(0.1, 0.3, diffuseColor.r - max(diffuseColor.g, diffuseColor.b) * 1.6);
        diffuseColor.rgb = mix(diffuseColor.rgb, uMain * clamp(diffuseColor.r / 0.73, 0.0, 1.3), red); diffuseColor.rgb *= 0.72;
      }`);
  });
  patchMat(m, 'rsxmat', sh => {
    sh.uniforms.uGr = PHOTO.grime; sh.uniforms.uWl = PHOTO.wall; sh.uniforms.uSt = PHOTO.steel;
    sh.vertexShader = GL_OBJ_V[0] + sh.vertexShader.replace('#include <begin_vertex>', GL_OBJ_V[1]);
    sh.fragmentShader = 'varying vec3 vObjP, vObjN; varying mat3 vN3; uniform sampler2D uGr, uWl, uSt; vec3 gPg; float gBody, gPlas, gDirt;\n' + sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + GL_PHOTO)
      .replace('#include <normalmap_pars_fragment>', '#include <normalmap_pars_fragment>')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      { vec3 pn = normalize(vObjN); float lum = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), sw = step(vMapUv.y, 0.4995), blk = 1.0 - smoothstep(0.03, 0.06, lum), met = texture2D(metalnessMap, vMapUv).b;
        gPlas = sw * blk * (1.0 - step(0.5, met)); gBody = 1.0 - sw;
        vec4 D = P4(uGr, vObjP * 1.9, pn), Wl = P4(uWl, vObjP * vec3(1.5, 1.9, 1.5), pn), Mt = P4(uSt, vObjP * 3.0, pn); gDirt = clamp(1.0 - D.x, 0.0, 1.0);
        float low = 1.0 - smoothstep(0.05, 0.34, vObjP.y);                                                      // praf si urme de lovituri jos, unde ating parapetele
        vec3 cP = vec3(0.0125) * mix(1.0, Wl.x, 0.9) + vec3(0.010, 0.0095, 0.009) * low;                          // plastic negru mat
        vec3 cB = diffuseColor.rgb * mix(1.0, clamp(D.x, 0.25, 1.05), 0.85) + vec3(0.006) * low * Wl.x; vec3 cM = diffuseColor.rgb * mix(1.0, Mt.x, 0.35);
        diffuseColor.rgb = mix(mix(cB, cM, step(0.5, met)), cP, gPlas);
        gPg = mix(mix(D.yzw * 0.05, Mt.yzw * 0.18, step(0.5, met)), Wl.yzw * 0.24, gPlas);
        roughnessFactor = mix(mix(0.27 + gDirt * 0.75 + low * 0.12, clamp(roughnessFactor + (Mt.x - 1.0) * 0.2, 0.2, 1.0), step(0.5, met)), 0.58 + (Wl.x - 1.0) * 0.16, gPlas); roughnessFactor = clamp(roughnessFactor, 0.16, 1.0); }`)
      .replace('#include <normal_fragment_maps>', 'normal = bumpG(normal, vN3 * gPg);');
  });
  for (const k of ['map', 'roughnessMap', 'metalnessMap', 'emissiveMap']) if (m[k]) { m[k].anisotropy = MAX_ANISO; }
  m.emissiveIntensity = 2.2;
  if (ghost) { m.transparent = true; m.opacity = 0.32; m.depthWrite = false; }
  return m;
}
function rsx2Attach(vis) {
  if (vis.model) { vis.group.remove(vis.model); vis.model = null; }
  const P = RSX2.parts;
  if (!P) { vis.proc.visible = true; kartUseSteer(vis, vis.procParts); return; }
  const mat = rsx2Material(vis.look.main, vis.look.num, vis.ghost);
  const model = new THREE.Group(); vis.model = model; vis.group.add(model);
  const mesh = (geo, parent) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; parent.add(m); return m; };
  mesh(P.Root.geo, model).position.copy(P.Root.pos);
  const wheels = [];
  const WM = kartWheelMats();
  for (const n of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) {
    if (!P[n]) continue;
    const front = n[6] === 'F' ? 1 : 0, piv = new THREE.Group(), spin = new THREE.Group(), W = kartWheelGeo(front); piv.position.copy(P[n].pos); piv.add(spin); model.add(piv);
    for (const [geo, mt] of [[W.tire, WM.tire], [W.rim, WM.rim]]) { let q = mt; if (vis.ghost) { q = mt.clone(); q.transparent = true; q.opacity = 0.32; q.depthWrite = false; } const o = new THREE.Mesh(geo, q); o.castShadow = true; spin.add(o); }
    wheels.push({ piv, spin, front });
  }
  // volanul Tekneex (ca in poza), pe coloana de directie a modelului; se roteste in jurul ei
  const steerG = new THREE.Group(); steerG.position.copy(P.Steering.pos); steerG.quaternion.setFromUnitVectors(_kX, P.axis); model.add(steerG);
  const steerSpin = new THREE.Group(); steerG.add(steerSpin);
  if (!PILOT.data) kartSteeringWheel(steerSpin);
  if (vis.ghost) steerSpin.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.32; o.material.depthWrite = false; } });
  steerSpin.traverse(o => { if (o.isMesh) o.castShadow = true; });
  vis.proc.visible = false;
  kartUseSteer(vis, { wheels, steerSpin, steerG });
}
