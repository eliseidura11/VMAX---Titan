// ============================================================ HALA (dupa pozele de la VMAX Titan): tavan si grinzi negre,
// tuburi LED suspendate pe sine, stalpi imbracati in carouri, pereti din tabla, bannere mari, schela de aluminiu la standuri
let BOUNDS;
let LAMPS = [];     // [x, y, z, cat de tare arde]
const STICKS = [];  // tuburile verticale de langa pista
function mergeGeo(list) {
  const p = [], n = [], u = [];
  for (let g of list) { if (g.index) g = g.toNonIndexed(); p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); u.push(...g.attributes.uv.array); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); return o;
}
// grinda de schela (aluminiu), culcata pe axa x
function trussGeo(L, w = 0.29) {
  const out = [], a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), h = w / 2;
  const bar = (p, q, r) => { a.set(...p); b.set(...q); const len = a.distanceTo(b), g = new THREE.CylinderGeometry(r, r, len, 7, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); out.push(g); };
  const c = [[-h, -h], [-h, h], [h, h], [h, -h]], n = Math.max(1, Math.round(L / (w * 1.5))), st = L / n;
  for (const [y, z] of c) bar([0, y, z], [L, y, z], 0.024);
  for (let k = 0; k < n; k++) for (let f = 0; f < 4; f++) { const p = c[f], q = c[(f + 1) % 4], e = (k + f) % 2; bar([k * st, ...(e ? p : q)], [(k + 1) * st, ...(e ? q : p)], 0.011); }
  return mergeGeo(out);
}
{
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const s of S) { x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); z0 = Math.min(z0, s.z); z1 = Math.max(z1, s.z); }
  BOUNDS = { x0, x1, z0, z1 };
  const hx0 = x0 - 12, hx1 = x1 + 12, hz0 = z0 - 12, hz1 = z1 + 26, HH = 11.5;
  const cx = (hx0 + hx1) / 2, cz = (hz0 + hz1) / 2, wx = hx1 - hx0, wz = hz1 - hz0, pz = z1 + 9, px0 = -14;
  const M4 = new THREE.Matrix4();
  const inst = (geo, mat, list) => { const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((p, k) => { if (p.length > 3) M4.makeScale(p[3], p[4], p[5]); else M4.identity(); M4.setPosition(p[0], p[1], p[2]); im.setMatrixAt(k, M4); }); im.computeBoundingSphere(); scene.add(im); return im; };

  // ---- tuburile verticale de langa pista + grila de lampi + harta de umbre: din ele se calculeaza toata lumina
  for (let i = 20, side = 1; i < N; i += 58, side = -side) {
    const s = S[i]; if (s.y > 0.3) continue;
    for (const sd of [side, -side]) { const x = s.x + s.rx * sd * (HW + 0.8), z = s.z + s.rz * sd * (HW + 0.8); if (nearAnyRoad(x, z, HW + 0.25)) continue; STICKS.push([x, 1.75, z]); break; }
  }
  LAMPS = lampGrid(hx0 + 3, hx1 - 3, hz0 + 3, hz1 - 3, (x, z, i, j) => {
    const track = nearAnyRoad(x, z, HW + 5), park = z > z1 + 3 && x > px0 - 4 && x < px0 + 36;
    if (!track && !park) return 0;
    return ((i * 7 + j * 13) % 11 === 0 ? 0.35 : 1) * (0.88 + 0.24 * Math.abs(Math.sin(i * 3.7 + j * 9.1)));
  });
  coverMap(hx0, hz0, wx, wz, ROAD_PTS, HW, STICKS);
  lampShaders();

  // ---- podeaua
  const fl = new THREE.PlaneGeometry(wx, wz), fu = fl.attributes.uv; for (let i = 0; i < fu.count; i++) fu.setXY(i, fu.getX(i) * wx / 7, fu.getY(i) * wz / 9);
  const floorTex = (() => { const n = 512, a = tileFbm(n, n, 6, 6, 5, 61), p = [0, 0, 0]; return dataTex(n, n, (x, y) => { const v = 47 + (a[y * n + x] - 0.5) * 26 + (Math.random() - 0.5) * 12; p[0] = p[1] = v; p[2] = v + 2; return p; }, true); })();
  const floor = new THREE.Mesh(fl, ground(worn(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.68 }), { k: 1.1 })));
  floor.userData.ground = true; floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0, cz); scene.add(floor);

  // ---- peretii: tabla cutata neagra
  const ribN = (() => { const w = 256, H = new Float32Array(w * 8); for (let i = 0; i < H.length; i++) { const u = (i % w) / w * 8 % 1; H[i] = (u < 0.42 ? 1 : u < 0.52 ? 1 - (u - 0.42) * 10 : u < 0.9 ? 0 : (u - 0.9) * 10) * 7; } return normalTex(w, 8, H, 0.5); })();
  const wallM = (w) => { const n = ribN.clone(); n.repeat.set(w / 2.2, 1); n.needsUpdate = true; return photo(new THREE.MeshStandardMaterial({ color: 0x26272a, roughness: 0.55, metalness: 0.2, normalMap: n, side: THREE.DoubleSide }), { t: 'concrete', s: 0.16, k: 1, r: 0.25 }); };
  const addWall = (w, x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, HH), wallM(w)); m.position.set(x, HH / 2, z); m.rotation.y = ry; scene.add(m); };
  addWall(wx, cx, hz0, 0); addWall(wx, cx, hz1, Math.PI); addWall(wz, hx0, cz, Math.PI / 2); addWall(wz, hx1, cz, -Math.PI / 2);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(wx, wz), new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.95 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, HH, cz); scene.add(ceil);

  // ---- bannerele: print mat pe panza, trei desene
  const streaks = (g, w, h, y0, n) => { g.globalCompositeOperation = 'lighter'; for (let k = 0; k < n; k++) { const y = y0 + (Math.random() - 0.5) * h * 0.7, l = Math.random(), gr = g.createLinearGradient(0, 0, w, 0), a = 0.08 + Math.random() * 0.4; gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.25 + l * 0.5, `rgba(${200 + Math.random() * 55 | 0},${Math.random() * 60 | 0},${Math.random() * 30 | 0},${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.strokeStyle = gr; g.lineWidth = 1 + Math.random() ** 3 * 16; g.beginPath(); g.moveTo(0, y + h * 0.18); g.bezierCurveTo(w * 0.3, y, w * 0.65, y - h * 0.05, w, y - h * (0.1 + Math.random() * 0.2)); g.stroke(); } g.globalCompositeOperation = 'source-over'; };
  const flag = (g, x, y, w, h) => { const n = 14, m = 9; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const wv = Math.sin(i * 0.5 + j * 0.2) * h * 0.04, sh = 0.72 + 0.28 * Math.sin(i * 0.75 + j * 0.25); g.fillStyle = (i + j) % 2 ? '#0b0b0c' : `rgb(${215 * sh | 0},${215 * sh | 0},${215 * sh | 0})`; g.fillRect(x + i * w / n, y + j * h / m + wv, w / n + 1, h / m + 1); } };
  const ban = [0, 1, 2].map(kind => canvasTex(1536, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#0b0b0c'); gr.addColorStop(0.6, '#170607'); gr.addColorStop(1, kind === 0 ? '#6b0a08' : '#1b0506'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    streaks(g, w, h, h * 0.45, kind === 2 ? 26 : 60);
    if (kind === 2) flag(g, w * 0.04, h * 0.1, w * 0.36, h * 0.78);
    wordmark(g, kind === 2 ? w * 0.7 : w * 0.5, h * 0.46, kind === 1 ? 210 : 170);
    g.font = '700 34px Arial'; g.fillStyle = '#d8d8d4'; g.textAlign = 'center'; g.fillText('ELECTRIC INDOOR KARTING', kind === 2 ? w * 0.7 : w * 0.5, h * 0.74);
  }, false));
  const bMat = ban.map(t => new THREE.MeshStandardMaterial({ map: t, roughness: 0.62, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.22 })), frameM = new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.6 });
  let bk = 0;
  const addBanner = (x, z, ry, w = 13.5) => { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 3), bMat[bk++ % 3]), f = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, w / 3 + 0.16, 0.08), frameM); m.position.z = 0.05; g.add(m, f); g.position.set(x, 4.1, z); g.rotation.y = ry; scene.add(g); };
  for (let k = 0; k < 4; k++) { addBanner(hx0 + wx * (0.14 + k * 0.24), hz0 + 0.14, 0); addBanner(hx0 + wx * (0.14 + k * 0.24), hz1 - 0.14, Math.PI); }
  for (let k = 0; k < 6; k++) { addBanner(hx0 + 0.14, hz0 + wz * (0.1 + k * 0.16), Math.PI / 2); addBanner(hx1 - 0.14, hz0 + wz * (0.1 + k * 0.16), -Math.PI / 2); }

  // linia rosie de LED de pe pereti, deasupra bannerelor
  { const red = new THREE.MeshBasicMaterial({ color: 0xff1a10, name: 'hdr:3.2' }), L = (w, x, z, ry) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.05), red); m.position.set(x, 6.75, z); m.rotation.y = ry; scene.add(m); };
    L(wx - 1, cx, hz0 + 0.2, 0); L(wx - 1, cx, hz1 - 0.2, 0); L(wz - 1, hx0 + 0.2, cz, Math.PI / 2); L(wz - 1, hx1 - 0.2, cz, Math.PI / 2); }

  // ---- tavanul: grinzi cu nervuri, conducte de ventilatie, sine cu tuburi LED agatate in cabluri
  const beamM = photo(new THREE.MeshStandardMaterial({ color: 0x1b1b1e, roughness: 0.62, metalness: 0.15 }), { t: 'steel', s: 0.4, k: 1, r: 0.25 }), rows = [], ribs = [], cross = [], BZ = 12.5, BX = 11.5, BH = HH - 2.1;
  // grila stalpilor: pas constant pe ambele directii, ca intr-o hala adevarata; decalajul se alege ca sa ramana cat mai multi in picioare
  const colFree = (X, z) => !(nearAnyRoad(X, z, HW + 0.95) || STICKS.some(s => Math.hypot(s[0] - X, s[2] - z) < 1) || (z > z1 + 5 && X > px0 - 1 && X < px0 + 33)), grid = { n: -1, x: 6, z: 7 };
  for (let oz = 3.5; oz < 3.5 + BZ; oz += 0.75) for (let ox = 3; ox < 3 + BX; ox += 0.75) { let n = 0; for (let z = hz0 + oz; z < hz1 - 3; z += BZ) for (let x = hx0 + ox; x < hx1 - 2.5; x += BX) if (colFree(x, z)) n++; if (n > grid.n) { grid.n = n; grid.x = ox; grid.z = oz; } }
  for (let z = hz0 + grid.z; z < hz1 - 3; z += BZ) {
    rows.push(z);
    for (const [dy, h, d] of [[0.55, 1.1, 0.16], [0.03, 0.09, 0.62], [1.1, 0.09, 0.62]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(wx, h, d), beamM); b.position.set(cx, BH + dy, z); scene.add(b); }
    for (let x = hx0 + 0.8; x < hx1; x += 1.6) ribs.push([x, BH + 0.56, z]);
  }
  inst(new THREE.BoxGeometry(0.05, 1.02, 0.56), beamM, ribs);
  for (let x = hx0 + 2; x < hx1; x += 3.4) cross.push([x, HH - 0.32, cz]);
  inst(new THREE.BoxGeometry(0.16, 0.3, wz), beamM, cross);
  const ductM = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.42, metalness: 0.45 }), rings = [];
  for (const x of [hx0 + wx * 0.27, hx0 + wx * 0.74]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, wz - 1, 20, 1, true), ductM); d.rotation.x = Math.PI / 2; d.position.set(x, BH - 0.45, cz); scene.add(d); for (let z = hz0 + 1; z < hz1; z += 2.4) rings.push([x, BH - 0.45, z]); }
  const rg = new THREE.CylinderGeometry(0.45, 0.45, 0.06, 20); rg.rotateX(Math.PI / 2); inst(rg, ductM, rings);

  const lampMat = new THREE.MeshBasicMaterial({ color: 0xf6faff, name: 'hdr:5' });
  const tube = inst(new THREE.BoxGeometry(LG.hl * 2, 0.045, 0.085), lampMat, LAMPS.map(l => [l[0], l[1], l[2]])); tube.userData.lamp = true;
  LAMPS.forEach((l, k) => tube.setColorAt(k, new THREE.Color().setScalar(Math.min(1, l[3]))));
  inst(new THREE.BoxGeometry(LG.hl * 2 + 0.06, 0.05, 0.12), MAT.post, LAMPS.map(l => [l[0], l[1] + 0.05, l[2]]));
  const wires = []; for (let j = 0; j < LG.nz; j++) { const z = LG.oz + j * LG.pz, r = new THREE.Mesh(new THREE.BoxGeometry(wx - 2, 0.055, 0.07), beamM); r.position.set(cx, LG.y + 0.1, z); scene.add(r); for (let x = hx0 + 2; x < hx1; x += 3) wires.push([x, (LG.y + HH) / 2, z]); }
  inst(new THREE.BoxGeometry(0.014, HH - LG.y, 0.014), beamM, wires);

  // ---- stalpii halei: beton vopsit negru, capitel evazat, imbracati in carouri; soclu negru
  const wrap = canvasTex(256, 1024, (g, w, h) => {
    g.fillStyle = '#101012'; g.fillRect(0, 0, w, h); const c = w / 5;
    for (let y = -1; y < 22; y++) for (let x = -1; x < 6; x++) { const v = y * c / h, f = Math.min(1, Math.abs(v - 0.52) * 3.1 - 0.35); if (f <= 0 || (x + y) % 2) continue; const q = 214 * (0.75 + 0.25 * Math.sin(x * 1.7 + y)); g.fillStyle = `rgba(${q | 0},${q * 0.97 | 0},${q * 0.96 | 0},${f})`; g.save(); g.translate((x + 0.5) * c, (y + 0.5) * c); g.rotate(0.1); g.fillRect(-c / 2 - 1, -c / 2 - 1, c + 2, c + 2); g.restore(); }
    g.save(); g.translate(w / 2, h * 0.53); g.rotate(-Math.PI / 2); wordmark(g, 0, 0, 92); g.restore(); scuffs(g, w, h, 0, h, 80);
  }, false);
  const colM = photo(new THREE.MeshStandardMaterial({ color: 0x2a2a2d, roughness: 0.78 }), { t: 'concrete', s: 0.35, k: 1, r: 0.2 }), wrapM = photo(new THREE.MeshStandardMaterial({ map: wrap, color: 0xc8c8c4, roughness: 0.55 }), { t: 'grime', s: 0.5, k: 0.9, r: -0.4 }), cols = [];
  const padM = photo(new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.55 }), { t: 'vinyl', s: 0.9, k: 0.8, n: 1, r: 0.25 }), padR = photo(new THREE.MeshStandardMaterial({ color: 0x9c100c, roughness: 0.5 }), { t: 'vinyl', s: 0.9, k: 0.7, n: 1, r: 0.25 });
  for (const z of rows) for (let x = hx0 + grid.x; x < hx1 - 2.5; x += BX) if (colFree(x, z)) cols.push([x, 0, z]);
  if (cols.length) {
    // prisma cu muchii tesite: a = latura, c = tesitura
    const prism = (a, c, y0, y1, bev = 0) => { const h = a / 2, s = new THREE.Shape(); s.moveTo(-h + c, -h); s.lineTo(h - c, -h); s.lineTo(h, -h + c); s.lineTo(h, h - c); s.lineTo(h - c, h); s.lineTo(-h + c, h); s.lineTo(-h, h - c); s.lineTo(-h, -h + c); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0 - bev * 2, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 3 }); g.rotateX(-Math.PI / 2); g.translate(0, y0 + bev, 0); return g; };
    const cap = new THREE.CylinderGeometry(0.80, 0.44, 0.62, 4, 1); cap.rotateY(Math.PI / 4); cap.translate(0, BH - 0.42, 0);
    inst(mergeGeo([prism(0.6, 0.055, 0, BH - 0.1), cap, prism(1.2, 0.03, BH - 0.11, BH)]), colM, cols);
    inst(mergeGeo([prism(0.92, 0.03, 0, 0.035), prism(0.665, 0.02, 1.47, 1.53), prism(0.665, 0.02, 4.52, 4.58)]), MAT.steel, cols);   // placa de baza si coliere metalice
    inst(new THREE.BoxGeometry(0.625, 3.0, 0.625).translate(0, 3.025, 0), wrapM, cols);
    inst(mergeGeo([prism(0.86, 0.12, 0.05, 0.62, 0.03), prism(0.86, 0.12, 0.63, 1.2, 0.03)]), padM, cols); inst(prism(0.865, 0.12, 1.21, 1.42, 0.025), padR, cols);                 // saltele de protectie, din doua bucati, cu capac rosu
    const strap = new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.7 }); inst(mergeGeo([prism(0.872, 0.12, 0.31, 0.36), prism(0.872, 0.12, 0.89, 0.94)]), strap, cols);
    inst(mergeGeo([0.335, 0.915].map(y => new THREE.BoxGeometry(0.09, 0.065, 0.89).translate(0.18, y, 0))), MAT.steel, cols);        // catarame
    // umbra de contact de la baza
    const sh = canvasTex(128, 128, (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, w * 0.2, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(0,0,0,.85)'); r.addColorStop(0.35, 'rgba(0,0,0,.5)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); }, false);
    const sp = new THREE.PlaneGeometry(2.3, 2.3); sp.rotateX(-Math.PI / 2); const sm = inst(sp, new THREE.MeshBasicMaterial({ map: sh, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), cols.map(c => [c[0], 0.012, c[2]])); sm.castShadow = false; sm.receiveShadow = false;
  }
  window.__hallCols = cols;

  // ---- tuburile verticale
  if (STICKS.length) { inst(new THREE.BoxGeometry(0.07, 2.5, 0.07).translate(0, -0.5, 0), MAT.post, STICKS); inst(new THREE.CylinderGeometry(0.028, 0.028, 1.05, 10), new THREE.MeshBasicMaterial({ color: 0xf4f9ff, name: 'hdr:6' }), STICKS.map(s => [s[0], s[1] + 0.05, s[2]])); }

  // ---- standurile: schela de aluminiu cu proiectoare, benzi rosii vopsite, locuri numerotate
  const T = trussGeo(6), tr = [];
  for (const x of [px0 - 0.6, px0 + 15.6, px0 + 31.8]) { const v = new THREE.Mesh(trussGeo(3.6), MAT.steel); v.rotation.z = Math.PI / 2; v.position.set(x, 0, pz - 2.3); v.castShadow = true; scene.add(v); const b = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.7), MAT.hex); b.position.set(x, 0.15, pz - 2.3); scene.add(b); }
  for (let k = 0; k < 5; k++) tr.push([px0 - 0.6 + k * 6.48, 3.72, pz - 2.3, 1.08, 1, 1]);
  inst(T, MAT.steel, tr);
  const pmat = worn(new THREE.MeshStandardMaterial({ color: 0xc9c9c7, roughness: 0.55 }), { k: 0.5 }), redm = worn(new THREE.MeshStandardMaterial({ color: 0x8f0c08, roughness: 0.55 }), { k: 0.6 });
  for (let r = 0; r < 3; r++) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(12 * 2.6, 0.01, r ? 0.12 : 0.9), redm); strip.position.set(px0 + 6 * 2.6, 0.018, pz - (r ? 1.6 : 2.2) + r * 3.4); scene.add(strip);
    for (let c = 0; c <= 12; c++) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.01, 2.9), pmat); l.position.set(px0 + c * 2.6, 0.02, pz + r * 3.4); scene.add(l); }
  }
  BOUNDS.park = { px0, pz };
}
