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

// volanul: totul in planul y-z (axa coloanei = x); pilotul il vede dinspre -x, dreapta lui = +z
function kartSteeringWheel(parent) {
  if (!KART_GEO.swPlate) {
    // conturul placii (z, y) si cele 4 ferestre dintre bratele X-ului
    const W = 0.152, T = 0.09, B = -0.088, R = 0.035;
    const sh = new THREE.Shape();
    sh.moveTo(-W + R, B); sh.lineTo(W - R, B); sh.quadraticCurveTo(W, B, W, B + R); sh.lineTo(W, T - R);
    sh.quadraticCurveTo(W, T, W - R, T); sh.lineTo(-W + R, T); sh.quadraticCurveTo(-W, T, -W, T - R); sh.lineTo(-W, B + R);
    sh.quadraticCurveTo(-W, B, -W + R, B);
    const hole = (...p) => { const h = new THREE.Path(); h.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) h.lineTo(p[i], p[i + 1]); h.closePath(); sh.holes.push(h); };
    hole(-0.088, 0.074, 0.088, 0.074, 0.024, 0.034, -0.024, 0.034);                       // sus
    hole(0.088, -0.072, -0.088, -0.072, -0.024, -0.036, 0.024, -0.036);                   // jos
    for (const s2 of [1, -1]) hole(s2 * 0.128, 0.05, s2 * 0.128, -0.052, s2 * 0.05, -0.018, s2 * 0.05, 0.014); // laterale
    const pg = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 6 });
    // UV planar pentru textura de carbon
    const pos = pg.attributes.position, uv = pg.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * 6 + 0.5, pos.getY(i) * 6 + 0.5);
    pg.translate(0, 0, -0.006); pg.rotateY(Math.PI / 2); pg.computeVertexNormals();
    KART_GEO.swPlate = pg;
    // manerele laterale groase (unde tii mainile) si barele de sus/jos, mai subtiri
    KART_GEO.swGripR = kartTube('swGripR', [[0, 0.07, 0.128], [0, 0.088, 0.148], [0, 0.04, 0.156], [0, -0.03, 0.156], [0, -0.075, 0.146], [0, -0.086, 0.12]], 0.02);
    KART_GEO.swGripL = kartTube('swGripL', [[0, 0.07, -0.128], [0, 0.088, -0.148], [0, 0.04, -0.156], [0, -0.03, -0.156], [0, -0.075, -0.146], [0, -0.086, -0.12]], 0.02);
    KART_GEO.swTop = kartTube('swTop', [[0, 0.084, -0.13], [0, 0.092, -0.06], [0, 0.093, 0], [0, 0.092, 0.06], [0, 0.084, 0.13]], 0.012);
    KART_GEO.swBot = kartTube('swBot', [[0, -0.084, -0.125], [0, -0.09, -0.05], [0, -0.094, 0], [0, -0.09, 0.05], [0, -0.084, 0.125]], 0.012);
    KART_GEO.bolt = new THREE.CylinderGeometry(0.0095, 0.011, 0.012, 14); KART_GEO.bolt.rotateZ(Math.PI / 2);
  }
  if (!KART_TEX.carbon) {
    KART_TEX.carbon = canvasTex(128, 128, (g, w, h) => {           // tesatura twill de carbon
      for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) {
        const on = ((x / 4 + y / 4) % 4) < 2; const v = on ? 34 : 20;
        g.fillStyle = `rgb(${v},${v},${v + 3})`; g.fillRect(x, y, 4, 4);
        g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(x, y, on ? 4 : 1, on ? 1 : 4);
      }
    });
    KART_TEX.swText = canvasTex(256, 48, (g, w, h) => {
      g.font = 'bold italic 34px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#f2f2f2'; g.fillText('TEKNEEX', w / 2, h / 2 + 2);
    }, false);
    KART_TEX.swLogo = canvasTex(128, 64, (g, w, h) => {
      g.font = 'italic 900 40px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#ff7a1a'; g.fillText('Sodi', w / 2, h / 2 + 2);
    }, false);
  }
  const mats = KART_TEX.swMats ||= {
    plate: new THREE.MeshStandardMaterial({ map: KART_TEX.carbon, roughness: 0.28, metalness: 0.25 }),
    grip: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.88 }),
    bolt: new THREE.MeshStandardMaterial({ color: 0x8e9196, roughness: 0.36, metalness: 0.9 }),
    green: new THREE.MeshStandardMaterial({ color: 0x0c7a2c, emissive: 0x10a040, emissiveIntensity: 0.25, roughness: 0.4 }),
    text: new THREE.MeshBasicMaterial({ map: KART_TEX.swText, transparent: true, depthWrite: false }),
    logo: new THREE.MeshBasicMaterial({ map: KART_TEX.swLogo, transparent: true, depthWrite: false }),
  };
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  add(KART_GEO.swPlate, mats.plate, 0, 0, 0);
  for (const k of ['swGripR', 'swGripL', 'swTop', 'swBot']) add(KART_GEO[k], mats.grip, 0, 0, 0);
  for (const [y, z] of [[0.02, 0], [-0.013, -0.02], [-0.013, 0.02], [0.048, -0.1], [0.012, 0.118]]) add(KART_GEO.bolt, mats.bolt, -0.012, y, z);
  add(KART_GEO.bolt, mats.green, -0.014, 0.068, -0.122).scale.set(1.2, 1.25, 1.25);
  const t = add(new THREE.PlaneGeometry(0.075, 0.014), mats.text, -0.0105, -0.005, 0.086); t.rotation.set(0, -Math.PI / 2, 0.32);
  const l = add(new THREE.PlaneGeometry(0.036, 0.018), mats.logo, -0.0105, 0.034, 0.058); l.rotation.set(0, -Math.PI / 2, 0.5);
}

function makeKart(main, accent, num, helmetColor, suit = 0x23262d) {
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
  // pilotul
  const driver = new THREE.Group(); kg.add(driver);
  const suitM = M(suit, { roughness: 0.8 });
  // trunchi rotunjit + umeri + guler (in loc de un cilindru)
  const torso = new THREE.Group(); driver.add(torso);
  const chest = add(KART_GEO.chest ||= new THREE.CapsuleGeometry(0.165, 0.3, 6, 14), suitM, -0.33, 0.57, 0, torso); chest.rotation.z = 0.38; chest.scale.set(1, 1, 1.12);
  const shd = add(KART_GEO.shoulders ||= new THREE.CapsuleGeometry(0.075, 0.3, 6, 12), suitM, -0.31, 0.77, 0, torso); shd.rotation.x = Math.PI / 2;
  add(KART_GEO.neck ||= new THREE.CylinderGeometry(0.06, 0.07, 0.12, 12), M(0x111113, { roughness: 0.9 }), -0.37, 0.86, 0, torso);
  const collar = add(KART_GEO.collar ||= new THREE.TorusGeometry(0.085, 0.03, 8, 20), M(0x1a1a1c, { roughness: 0.7 }), -0.36, 0.84, 0, torso); collar.rotation.x = Math.PI / 2; collar.rotation.y = 0.3;
  const limb = (a, b, r, mat) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), len = va.distanceTo(vb);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
    m.position.copy(va).add(vb).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
    driver.add(m); return m;
  };
  const glove = M(0x151515, { roughness: 0.9 }), shoe = M(0xe8e8e8, { roughness: 0.7 });
  const arms = [];
  for (const z of [-1, 1]) {
    // bratul pana la cot e fix; antebratul se intinde in fiecare cadru pana la mana, care sta pe volan
    const elbow = new THREE.Vector3(-0.16, 0.6, z * 0.25);
    limb([-0.28, 0.79, z * 0.2], elbow.toArray(), 0.052, suitM);
    add(new THREE.SphereGeometry(0.05, 10, 8), suitM, elbow.x, elbow.y, elbow.z, driver);
    const fore = add(KART_GEO.unitCyl ||= new THREE.CylinderGeometry(0.044, 0.04, 1, 8), suitM, 0, 0, 0, driver);
    const gl = new THREE.Mesh(KART_GEO.glove ||= kartGloveGeo(), glove);
    arms.push({ z, elbow, fore, glove: gl });
    limb([-0.15, 0.28, z * 0.11], [0.5, 0.25, z * 0.1], 0.07, suitM);
    box(0.13, 0.07, 0.08, shoe, 0.56, 0.24, z * 0.095, driver);
  }
  const head = new THREE.Group(); driver.add(head);
  // casca: calota usor alungita, cu dungi si margine neagra; vizor fumuriu lucios; barbie
  const shell = add(KART_GEO.helmet ||= new THREE.SphereGeometry(0.155, 32, 22), new THREE.MeshPhysicalMaterial({ map: kartHelmetTex(helmetColor), color: 0xcfcfcf, roughness: 0.28, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.08 }), -0.4, 0.995, 0, head);
  shell.scale.set(1.08, 1.0, 0.95);
  const visorM = new THREE.MeshPhysicalMaterial({ color: 0x0a0b10, roughness: 0.04, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6 });
  const vz = add(KART_GEO.visor ||= new THREE.SphereGeometry(0.161, 28, 12, Math.PI - 0.85, 1.7, 1.2, 0.5), visorM, -0.4, 0.995, 0, head); vz.scale.set(1.08, 1.0, 0.95);
  const chin = add(KART_GEO.chin ||= new THREE.SphereGeometry(0.15, 24, 10, Math.PI - 0.75, 1.5, 1.72, 0.6), shell.material, -0.4, 0.995, 0, head); chin.scale.set(1.1, 1.0, 0.95);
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
  // umbra de contact (moale, sub kart)
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.75), BLOB_MAT);
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.055; kg.add(sh);
  // boost: kartul e electric, deci fara flacara; doar o lumina albastra rece pe asfalt, sub spate
  const glow = KART_TEX.glow ||= canvasTex(128, 128, (g, w, h) => { const r = g.createRadialGradient(64, 64, 2, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); }, false);
  const flat = (w, h, x, op) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: glow, color: 0x3fa9ff, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.05, 0); m.visible = false; kg.add(m); return m; };
  const flame = flat(1.9, 2.0, -0.95, 0.4), flameCore = flat(0.7, 1.3, -1.0, 0.5);
  const vis = { group: kg, wheels, steerSpin, driver, head, torso, arms, flame, flameCore, proc: g, look: { main, num },
    procParts: { wheels, steerSpin, steerG, grips: [new THREE.Vector3(0, 0, -0.147), new THREE.Vector3(0, 0, 0.147)] } };
  kartUseSteer(vis, vis.procParts);
  kg.traverse(o => { if (o.isMesh && o !== sh && o !== flame && o !== flameCore) o.castShadow = true; });
  RSX2.list.add(vis);
  if (RSX2.parts) rsx2Attach(vis);
  return vis;
}

// decorul castii: culoarea pilotului, dunga alba-neagra, margine neagra jos
function kartHelmetTex(c) {
  const key = 'helm' + c; if (KART_TEX[key]) return KART_TEX[key];
  const hex = '#' + c.toString(16).padStart(6, '0');
  return (KART_TEX[key] = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = hex; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0.18)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f2f2f2'; g.fillRect(0, h * 0.3, w, h * 0.06);
    g.fillStyle = '#111'; g.fillRect(0, h * 0.36, w, h * 0.025);
    for (let k = 0; k < 6; k++) { g.fillStyle = k % 2 ? '#111' : '#f2f2f2'; g.beginPath(); const x = w * (0.1 + k * 0.035); g.moveTo(x, h * 0.42); g.lineTo(x + w * 0.03, h * 0.42); g.lineTo(x + w * 0.012, h * 0.58); g.lineTo(x - w * 0.018, h * 0.58); g.fill(); }
    g.fillStyle = '#0d0d0e'; g.fillRect(0, h * 0.7, w, h * 0.3);
  }));
}
// manusa: un pumn usor alungit, care strange manerul
function kartGloveGeo() { const g = new THREE.SphereGeometry(0.045, 12, 10); g.scale(1.15, 1.25, 0.95); return g; }

// mainile se prind de manerele volanului (se rotesc cu el)
function kartUseSteer(vis, src) {
  vis.steerSrc = src; vis.steerSpin = src.steerSpin; vis.wheels = src.wheels;
  vis.arms.forEach((a, i) => { src.steerSpin.add(a.glove); a.glove.position.copy(src.grips[a.z < 0 ? 0 : 1]); });
  kartArms(vis);
}
const _ka = new THREE.Vector3(), _kb = new THREE.Vector3(), _kY = new THREE.Vector3(0, 1, 0), _kX = new THREE.Vector3(1, 0, 0);
function kartArms(vis) {
  const s = vis.steerSrc; if (!s) return;
  for (const a of vis.arms) {
    // pozitia mainii in sistemul kartului: maner -> rotatia volanului -> coloana de directie
    _ka.copy(a.glove.position).applyAxisAngle(_kX, s.steerSpin.rotation.x).applyQuaternion(s.steerG.quaternion).add(s.steerG.position);
    _kb.subVectors(_ka, a.elbow); const len = _kb.length();
    a.fore.position.copy(a.elbow).addScaledVector(_kb, 0.5);
    a.fore.quaternion.setFromUnitVectors(_kY, _kb.multiplyScalar(1 / len));
    a.fore.scale.set(1, len, 1);
  }
}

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
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = 'uniform vec3 uMain; uniform sampler2D uNum; uniform vec4 uRect;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec2 nu = (vMapUv - uRect.xy) / uRect.zw;
        if (nu.x > 0.0 && nu.x < 1.0 && nu.y > 0.0 && nu.y < 1.0) { vec4 nc = texture2D(uNum, nu); diffuseColor.rgb = mix(vec3(0.007, 0.007, 0.008), nc.rgb, nc.a); }
        float red = smoothstep(0.1, 0.3, diffuseColor.r - max(diffuseColor.g, diffuseColor.b) * 1.6);
        diffuseColor.rgb = mix(diffuseColor.rgb, uMain * clamp(diffuseColor.r / 0.73, 0.0, 1.3), red);
      }`);
  };
  m.customProgramCacheKey = () => 'rsx2';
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
  for (const n of ['Wheel_FL', 'Wheel_FR', 'Wheel_RL', 'Wheel_RR']) {
    if (!P[n]) continue;
    const piv = new THREE.Group(), spin = new THREE.Group(); piv.position.copy(P[n].pos); piv.add(spin); model.add(piv);
    mesh(P[n].geo, spin);
    wheels.push({ piv, spin, front: n[6] === 'F' ? 1 : 0 });
  }
  // volanul Tekneex (ca in poza), pe coloana de directie a modelului; se roteste in jurul ei
  const steerG = new THREE.Group(); steerG.position.copy(P.Steering.pos); steerG.quaternion.setFromUnitVectors(_kX, P.axis); model.add(steerG);
  const steerSpin = new THREE.Group(); steerG.add(steerSpin);
  kartSteeringWheel(steerSpin);
  if (vis.ghost) steerSpin.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.32; o.material.depthWrite = false; } });
  steerSpin.traverse(o => { if (o.isMesh) o.castShadow = true; });
  vis.proc.visible = false;
  kartUseSteer(vis, { wheels, steerSpin, steerG, grips: vis.procParts.grips });
}
