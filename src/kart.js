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

function makeKart(main, accent, num, helmetColor, suit = 0x23262d) {
  const g = new THREE.Group();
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
  const nose = [[0.9, 0.17], [0.9, 0.25], [0.62, 0.32], [0.34, 0.45], [0.2, 0.56], [0.1, 0.56], [0.12, 0.42], [0.3, 0.24], [0.5, 0.15]];
  add(kartExtrude('nose', nose, 0.26, 0.025, -0.13, 0.42, 0.2, 0.56), [livM, mainM], 0, 0, 0);
  const plateGeo = new THREE.PlaneGeometry(0.15, 0.15); plateGeo.rotateZ(Math.PI / 2); plateGeo.rotateX(-Math.PI / 2);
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
  // volan dreptunghiular (tip "fluture") cu placa centrala de carbon
  const steerG = new THREE.Group(); steerG.position.set(0.15, 0.6, 0); steerG.rotation.z = 0.55; g.add(steerG);
  const steerSpin = new THREE.Group(); steerG.add(steerSpin);
  const sq = []; for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); sq.push([0, 0.075 * Math.sign(s) * Math.abs(s) ** 0.45, 0.15 * Math.sign(c) * Math.abs(c) ** 0.45]); }
  add(kartTube('wheel', sq, 0.017, true), M(0x111111, { roughness: 0.8 }), 0, 0, 0, steerSpin);
  box(0.012, 0.11, 0.17, M(0x1e1f22, { roughness: 0.3, metalness: 0.3 }), 0, -0.005, 0, steerSpin);
  box(0.02, 0.018, 0.018, M(0x13d050, { emissive: 0x0d8a35, emissiveIntensity: 1.2 }), 0.01, 0.045, 0.06, steerSpin);
  // pilotul
  const driver = new THREE.Group(); g.add(driver);
  const suitM = M(suit, { roughness: 0.8 });
  const torso = add(new THREE.CylinderGeometry(0.17, 0.2, 0.55, 12), suitM, -0.33, 0.56, 0, driver); torso.rotation.z = 0.38;
  const limb = (a, b, r, mat) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), len = va.distanceTo(vb);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
    m.position.copy(va).add(vb).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
    driver.add(m); return m;
  };
  const glove = M(0x151515, { roughness: 0.9 }), shoe = M(0xe8e8e8, { roughness: 0.7 });
  for (const z of [-1, 1]) {
    limb([-0.25, 0.73, z * 0.2], [0.11, 0.62, z * 0.14], 0.05, suitM);
    add(new THREE.SphereGeometry(0.045, 10, 8), glove, 0.13, 0.62, z * 0.14, driver);
    limb([-0.15, 0.28, z * 0.11], [0.5, 0.25, z * 0.1], 0.07, suitM);
    box(0.13, 0.07, 0.08, shoe, 0.56, 0.24, z * 0.095, driver);
  }
  const head = new THREE.Group(); driver.add(head);
  add(new THREE.SphereGeometry(0.16, 20, 14), M(helmetColor, { roughness: 0.25, metalness: 0.2 }), -0.4, 0.99, 0, head);
  add(new THREE.SphereGeometry(0.163, 20, 10, Math.PI - 0.95, 1.9, 1.15, 0.6), M(0x080810, { roughness: 0.05, metalness: 0.8 }), -0.4, 0.99, 0, head);
  // roti: fata Ø262 x 130, spate Ø291 x 200 (ascunse in mare parte de bara)
  const rubber = M(0x161617, { roughness: 0.78 }), alloy = M(0x8d9096, { metalness: 0.85, roughness: 0.3 });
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
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  // umbra de contact (moale, sub kart)
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.6), BLOB_MAT);
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.055; g.add(sh);
  return { group: g, wheels, steerSpin, driver, head, torso };
}
