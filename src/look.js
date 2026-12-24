// ============================================================ LOOK: tot ce tine de facelift-ul scenei
// Urma de cauciuc pe linia de cursa, benzi LED pe parapete, poarta de sosire cu ecran de timp, linia ajutatoare, ceata luminata.
const LOOK = { screen: null, sctx: null, sT: 0, line: null, lineKey: '' };

// ---------------- urma de cauciuc: acolo unde aderenta chiar e mai mare (aceeasi linie ca in fizica)
{
  const tex = canvasTex(256, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let k = 0; k < 170; k++) {
      const u = (Math.random() + Math.random() + Math.random()) / 3, ww = 2 + Math.random() * 12;
      g.fillStyle = `rgba(6,6,8,${0.06 + Math.random() * 0.09})`; g.fillRect(u * w - ww / 2, 0, ww, h);
    }
    for (let k = 0; k < 60; k++) { const u = (Math.random() + Math.random()) / 2, y = Math.random() * h, l = 40 + Math.random() * 180; g.fillStyle = 'rgba(4,4,5,.12)'; for (const o of [0, -h]) g.fillRect(u * w, y + o, 3 + Math.random() * 7, l); }
  });
  const qb = new QB(), hw = 1.25;
  for (let i = 0; i < N; i++) {
    const a = PW.line[i], b = PW.line[(i + 1) % N], v0 = i * DS / 6, v1 = (i + 1) * DS / 6;
    qb.quad(P(i, a - hw, 0.034), P(i, a + hw, 0.034), P(i + 1, b + hw, 0.034), P(i + 1, b - hw, 0.034), [0, v0, 1, v0, 1, v1, 0, v1]);
  }
  const m = qb.mesh(new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide }));
  m.renderOrder = 1; scene.add(m);
}

// ---------------- benzi LED pe muchia parapetului: rosu la parter, alb rece la etaj. Se vede din timp incotro coteste pista
{
  const mats = [new THREE.MeshBasicMaterial({ color: 0xff0a06, name: 'hdr:1.7', side: THREE.DoubleSide }), new THREE.MeshBasicMaterial({ color: 0xcfe2ff, name: 'hdr:1.9', side: THREE.DoubleSide })];
  const qs = [new QB(), new QB()];
  for (const side of [-1, 1]) for (let i = 0; i < N; i++) {
    const q = qs[ELEV(i) ? 1 : 0], d = side * (HW + 0.05);
    q.quad(P(i, d, 0.665), P(i + 1, d, 0.665), P(i + 1, d, 0.71), P(i, d, 0.71));
  }
  qs.forEach((q, i) => { if (q.p.length) scene.add(q.mesh(mats[i])); });
}

// ---------------- sageti de franare pe parapetul exterior, inaintea virajelor stranse
{
  const tex = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#f4f4f2'; g.fillRect(0, 0, w, h); g.fillStyle = '#d3150b';
    for (let k = 0; k < 2; k++) { const x = 34 + k * 112; g.beginPath(); g.moveTo(x, 14); g.lineTo(x + 44, 14); g.lineTo(x + 92, h / 2); g.lineTo(x + 44, h - 14); g.lineTo(x, h - 14); g.lineTo(x + 48, h / 2); g.fill(); }
  });
  tex.colorSpace = THREE.SRGBColorSpace;
  const qb = new QB();
  for (let i = 0; i < N; i++) {
    const c = curvSm[i]; if (Math.abs(c) < 0.105) continue;
    if (i % 5) continue;                                            // un panou la 2,5 m
    const side = -Math.sign(c), d = side * (HW + 0.045), fw = side > 0 ? [0, 0, 1, 0, 1, 1, 0, 1] : [0, 0, 1, 0, 1, 1, 0, 1];
    qb.quad(P(i, d, 0.14), P(i + 3, d, 0.14), P(i + 3, d, 0.62), P(i, d, 0.62), fw);
  }
  if (qb.p.length) scene.add(qb.mesh(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.18 })));
}

// ---------------- poarta de la linia de sosire, cu ecran care arata timpul tau in direct
{
  const s = S[0], h = Math.atan2(s.tz, s.tx), g = new THREE.Group(); g.position.set(s.x, s.y, s.z); g.rotation.y = -h; scene.add(g);
  const steel = new THREE.MeshStandardMaterial({ color: 0x22252a, metalness: 0.7, roughness: 0.35 });
  const box = (x, y, z, px, py, pz, m = steel) => { const o = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), m); o.position.set(px, py, pz); o.castShadow = true; g.add(o); return o; };
  for (const z of [-1, 1]) { box(0.2, 4.4, 0.2, 0, 2.2, z * (HW + 0.62)); box(0.5, 0.1, 0.5, 0, 0.05, z * (HW + 0.62)); }
  for (const y of [3.35, 4.35]) box(0.12, 0.12, HW * 2 + 1.4, 0, y, 0);
  box(0.16, 0.92, 5.4, 0.02, 3.85, 0, new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 0.4 }));
  const c = document.createElement('canvas'); c.width = 768; c.height = 128; LOOK.sctx = c.getContext('2d');
  LOOK.screen = new THREE.CanvasTexture(c); LOOK.screen.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.8), new THREE.MeshBasicMaterial({ map: LOOK.screen, name: 'hdr:1.5' }));
  m.rotation.y = -Math.PI / 2; m.position.set(-0.075, 3.85, 0); g.add(m);
}
function screenDraw() {
  const g = LOOK.sctx, k = G.player; if (!g) return;
  g.fillStyle = '#050607'; g.fillRect(0, 0, 768, 128); g.textBaseline = 'middle'; g.font = '800 104px "Saira Condensed", "Arial Narrow", Arial';
  const last = k && k.lapTimes[k.lapTimes.length - 1];
  g.textAlign = 'left'; g.fillStyle = '#ffffff'; g.fillText(k && k.lap >= 0 ? t2(curLap(k)).slice(0, -1) : 'TITAN', 22, 70);
  g.textAlign = 'right'; g.fillStyle = last && last <= k.best ? '#37e07a' : '#ffb52e'; if (last) g.fillText(t2(last), 746, 70);
  g.fillStyle = 'rgba(0,0,0,.35)'; for (let y = 0; y < 128; y += 4) g.fillRect(0, y, 768, 1);
  LOOK.screen.needsUpdate = true;
}

// ---------------- linia ajutatoare: sageti pe asfalt, calculate pentru viteza TA de acum, plus un cuvant pe ecran
// verde = accelerezi, galben = ridici piciorul de pe gaz, rosu = franezi
const AID = { step: 3, n: 26, cue: '', cueT: 0 };
function lineAid() {
  const on = !!G.opts.line && G.player && !split();
  if (on && !LOOK.line) {
    const g = new THREE.BufferGeometry(), v = AID.n * 12;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(v * 4), 4).setUsage(THREE.DynamicDrawUsage));
    LOOK.line = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, side: THREE.DoubleSide }));
    LOOK.line.frustumCulled = false; LOOK.line.renderOrder = 2; scene.add(LOOK.line);
  }
  if (on && LOOK.lineKey !== clsNow()) { LOOK.lineKey = clsNow(); AID.prof = physProfile(PW, G.player.spec, PW.line, vmaxMode(), 0.84); }
  if (LOOK.line) LOOK.line.visible = !!on;
  if (!on) $('cue').className = 'hide';
}
function aidUpdate(dt) {
  if (!LOOK.line || !LOOK.line.visible) return;
  const k = G.player, live = G.state === 'race' && k && !k.finished && !G.paused; LOOK.line.visible = true;
  if (!live) { $('cue').className = 'hide'; return; }
  const pa = LOOK.line.geometry.attributes.position, ca = LOOK.line.geometry.attributes.color, prof = AID.prof, BR = 5.2;
  // cat de tare ar trebui sa incetinesti din punctul i, la viteza v, ca sa prinzi toate virajele din fata
  const need = (i, v) => { let m = 0; for (let o = 2; o < 72; o += 3) { const p = prof[(i + o) % N]; const q = v - 0.7; if (p < q) m = Math.max(m, (q * q - p * p) / (2 * Math.max(3, o * DS))); } return m; };
  let v = Math.max(3, k.vF || 0); const i0 = Math.ceil((k.idx + Math.round((1.6 + v * 0.1) / DS)) / AID.step) * AID.step; let now = need(k.idx + Math.round(v * 0.12 / DS), v);
  for (let q = 0; q < AID.n; q++) {
    const i = (i0 + q * AID.step) % N, a = need(i, v), c = a > 3.4 ? [1, 0.1, 0.06] : a > 1.1 ? [1, 0.7, 0.05] : [0.1, 0.9, 0.42];
    v = Math.sqrt(Math.max(9, v * v + 2 * (a > 3.4 ? -BR : a > 1.1 ? -1.4 : v < k.spec.vmax ? 2.6 : 0) * AID.step * DS));
    const d = PW.line[i], w = 0.3, f = 1.1, al = 0.85 * Math.min(1, (AID.n - q) / 7);
    // sageata: doua brate care se unesc in fata
    const A = P(i, d - w, 0.055), B = P((i + 1) % N, d, 0.055), C = P(i, d + w, 0.055), s = S[i], bk = p => [p[0] - s.tx * f * 0.35, p[1] - s.slope * f * 0.35, p[2] - s.tz * f * 0.35];
    const tri = [A, B, bk(B), A, bk(B), bk(A), C, bk(B), B, C, bk(C), bk(B)];
    tri.forEach((p, j) => { pa.setXYZ(q * 12 + j, p[0], p[1], p[2]); ca.setXYZW(q * 12 + j, c[0], c[1], c[2], al); });
  }
  pa.needsUpdate = ca.needsUpdate = true;
  const cue = now > 3.4 ? 'brk' : now > 1.1 ? 'lift' : 'go';
  if (cue !== AID.cue) { AID.cueT += dt; if (AID.cueT > (cue === 'brk' ? 0.03 : 0.12)) { AID.cue = cue; AID.cueT = 0; } } else AID.cueT = 0;
  $('cue').className = AID.cue; setT($('cue'), { brk: 'Frânează', lift: 'Ia piciorul de pe gaz', go: 'Accelerează' }[AID.cue] || '');
}

// ---------------- conuri de lumina sub lampi (aerul din hala), foarte discrete
const HAZE = (() => {
  const tex = canvasTex(64, 256, (g, w, h) => {
    const im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = (x / w - 0.5) * 2, v = y / h, sp = 0.35 + v * 0.65, a = Math.max(0, 1 - Math.abs(u) / sp) ** 1.5 * (1 - v) ** 1.6; im.data.set([220, 232, 255, a * 255], (y * w + x) * 4); }
    g.putImageData(im, 0, 0);
  }, false);
  const geo = new THREE.PlaneGeometry(9, 11); geo.translate(0, -5.5, 0);
  const im = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), LAMPS.length);
  const m = new THREE.Matrix4(); LAMPS.forEach((l, i) => { m.makeTranslation(l[0], l[1], l[2]); im.setMatrixAt(i, m); });
  im.renderOrder = 3; im.frustumCulled = false; scene.add(im); return im;
})();

function lookUpdate(dt) {
  aidUpdate(dt);
  LOOK.sT -= dt; if (LOOK.sT <= 0) { LOOK.sT = 0.08; screenDraw(); }
  HAZE.visible = FX.q >= 2;
}

// ---------------- meniul: kartul ales sta pe linia de start, camera se plimba incet in jurul lui
const HERO = { k: null, key: '', a: 0.6 };
function heroSync() {
  const key = G.opts.kart; if (HERO.key === key && HERO.k) return;
  heroClear(); HERO.key = key;
  const lk = HUMAN_LOOK[key][0], v = makeKart(lk.main, lk.accent, lk.num, lk.helmet, 0x1b1d22), i = (N - Math.round(5 / DS)) % N, s = S[i];
  v.group.position.set(s.x + s.rx * 0.6, s.y + 0.03, s.z + s.rz * 0.6); v.group.rotation.set(0, -Math.atan2(s.tz, s.tx) , 0); scene.add(v.group);
  for (const w of v.wheels) if (w.front) w.piv.rotation.y = -0.3; v.steerSpin.rotation.x = 1; kartArms(v);
  HERO.k = v; HERO.s = s;
}
function heroClear() { if (HERO.k) { scene.remove(HERO.k.group); rsx2Forget(HERO.k); HERO.k = null; HERO.key = ''; } }
function menuCamera(dt) {
  heroSync(); HERO.a += dt * 0.07;
  const p = HERO.k.group.position, w = innerWidth, h = innerHeight, base = -HERO.k.group.rotation.y, wide = w > 860;
  const a = base + 0.75 + Math.sin(HERO.a) * 0.5, r = wide ? 3.5 : 4.4;
  camera.position.set(p.x + Math.cos(a) * r, p.y + 0.95 + Math.sin(HERO.a * 0.7) * 0.22, p.z + Math.sin(a) * r);
  camera.aspect = w / h; camera.fov = portraitFov(38, camera.aspect);
  if (wide) camera.setViewOffset(w, h, -Math.min(430, w * 0.36) / 2 - 10, h * 0.09, w, h); else camera.setViewOffset(w, h, 0, h * 0.24, w, h);
  camera.updateProjectionMatrix(); camera.lookAt(p.x, p.y + 0.5, p.z);
}
