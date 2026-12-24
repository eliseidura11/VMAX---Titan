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
  const m = qb.mesh(new THREE.MeshStandardMaterial({ map: tex, transparent: true, opacity: 0.55, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide }));
  m.renderOrder = 1; scene.add(m);
}

// ---------------- poarta de la linia de sosire, cu ecran care arata timpul tau in direct
{
  const s = S[0], h = Math.atan2(s.tz, s.tx), g = new THREE.Group(); g.position.set(s.x, s.y, s.z); g.rotation.y = -h; scene.add(g);
  const box = (x, y, z, px, py, pz, m = MAT.hex) => { const o = new THREE.Mesh(new THREE.BoxGeometry(x, y, z), m); o.position.set(px, py, pz); o.castShadow = true; g.add(o); return o; };
  for (const z of [-1, 1]) { const v = new THREE.Mesh(trussGeo(4.5), MAT.steel); v.rotation.z = Math.PI / 2; v.position.set(0, 0, z * (HW + 0.62)); v.castShadow = true; g.add(v); box(0.55, 0.3, 0.55, 0, 0.15, z * (HW + 0.62)); }
  { const L = HW * 2 + 1.6, v = new THREE.Mesh(trussGeo(L), MAT.steel); v.rotation.y = -Math.PI / 2; v.position.set(0, 4.5, -L / 2); v.castShadow = true; g.add(v); }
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
// verde = accelerezi, albastru = aici merita boost-ul, galben = ridici piciorul de pe gaz, rosu = franezi
const AID = { step: 3, n: 30, cue: '', cueT: 0 }, AID_COL = { go: [0.1, 0.9, 0.42], boost: [0.16, 0.72, 1], lift: [1, 0.7, 0.05], brk: [1, 0.1, 0.06] };
// zonele de boost din turul de referinta: [metrul de start, lungimea]
const boostZones = () => (vmaxMode() ? [[0, LEN]] : (REF_LAPS[clsNow()].b || []));
const inBoostZone = s => boostZones().some(([a, l]) => { const d = (s - a + LEN) % LEN; return d < l; });
function lineAid() {
  const on = !!G.opts.line && G.player && !split();
  if (on && !LOOK.line) {
    const g = new THREE.BufferGeometry(), v = AID.n * 12;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(v * 4), 4).setUsage(THREE.DynamicDrawUsage));
    LOOK.line = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, side: THREE.DoubleSide }));
    LOOK.line.frustumCulled = false; LOOK.line.renderOrder = 2; scene.add(LOOK.line);
  }
  // profilul e limitat doar de aderenta si de viteza maxima CU boost; pe drept nu cere niciodata frana doar pentru ca esti pe boost
  if (on && LOOK.lineKey !== clsNow()) { LOOK.lineKey = clsNow(); AID.prof = physProfile(PW, G.player.spec, PW.line, !!G.player.spec.boost, 1.0, 60); }      // doar limita virajelor; franarea o socotim mai jos, din viteza ta
  if (LOOK.line) LOOK.line.visible = !!on;
  if (!on) $('cue').className = 'hide';
}
// ce ai de facut in fiecare punct din fata; merge si fara desen, ca sa poata fi testat
function aidPlan(k) {
  const prof = AID.prof, sp = k.spec, st = AID.step * DS, BR = 6.8, vm = vmaxMode(), out = [];
  // cat de tare ar trebui sa incetinesti din punctul i, la viteza v, ca sa prinzi toate virajele din fata
  const need = (i, v) => { let m = 0; for (let o = 2; o < Math.ceil(42 / DS); o += 3) { const p = prof[(i + o) % N], q = v - 0.8; if (p < q) m = Math.max(m, (q * q - p * p) / (2 * Math.max(3, o * DS))); } return m; };
  // kartul franeaza cu ~7 m/s2: rosu cand mai ai doar rezerva mica pana acolo, galben chiar inainte
  const kind = a => (a > 5.6 ? 'brk' : a > 4.3 ? 'lift' : 'go');
  let v = Math.max(3, k.vF || 0), left = vm ? 99 : k.boost || 0; const i0 = Math.ceil((k.idx + Math.round((1.6 + v * 0.1) / DS)) / AID.step) * AID.step;
  const now = need(k.idx + Math.round(v * 0.12 / DS), v), can = sp.boost && left > 0.05 && k.lap >= 0;
  let cue = kind(now); if (cue === 'go' && can && !k.boosting && inBoostZone(S[k.idx].s)) cue = 'boost';
  for (let q = 0; q < AID.n; q++) {
    const i = (i0 + q * AID.step) % N; let c = kind(need(i, v)); const b = c === 'go' && sp.boost && left > 0.05 && k.lap >= 0 && (inBoostZone(S[i].s) || (k.boosting && q < 3));
    if (b) { c = 'boost'; left -= vm ? 0 : st / v; }
    // viteza cu care vei ajunge in punctul urmator: aceleasi forte ca in fizica, cu sau fara boost
    const F = Math.min(b ? sp.FmaxB : sp.Fmax, (b ? sp.PB : sp.P) / v) / sp.m - 0.35, top = b ? sp.vboost : sp.vmax, a = c === 'brk' ? -BR : c === 'lift' ? -1.4 : v < top ? F : -0.9;
    v = Math.sqrt(Math.max(9, v * v + 2 * a * st)); if (a > 0) v = Math.min(v, top); out.push([i, c, v]);
  }
  return { cue, out };
}
function aidUpdate(dt) {
  if (!LOOK.line || !LOOK.line.visible) return;
  const k = G.player, live = G.state === 'race' && k && !k.finished && !G.paused; LOOK.line.visible = true;
  if (!live) { $('cue').className = 'hide'; return; }
  const pa = LOOK.line.geometry.attributes.position, ca = LOOK.line.geometry.attributes.color, { cue, out } = aidPlan(k);
  out.forEach(([i, kind], q) => {
    const c = AID_COL[kind], d = PW.line[i], w = 0.27, f = 1.0, al = 0.8 * Math.min(1, (AID.n - q) / 9);
    // sageata: doua brate care se unesc in fata
    const A = P(i, d - w, 0.055), B = P((i + 1) % N, d, 0.055), C = P(i, d + w, 0.055), s = S[i], bk = p => [p[0] - s.tx * f * 0.35, p[1] - s.slope * f * 0.35, p[2] - s.tz * f * 0.35];
    const tri = [A, B, bk(B), A, bk(B), bk(A), C, bk(B), B, C, bk(C), bk(B)];
    tri.forEach((p, j) => { pa.setXYZ(q * 12 + j, p[0], p[1], p[2]); ca.setXYZW(q * 12 + j, c[0], c[1], c[2], al); });
  });
  pa.needsUpdate = ca.needsUpdate = true;
  if (cue !== AID.cue) { AID.cueT += dt; if (AID.cueT > (cue === 'brk' ? 0.03 : 0.12)) { AID.cue = cue; AID.cueT = 0; } } else AID.cueT = 0;
  $('cue').className = AID.cue; setT($('cue'), { brk: 'Frânează', lift: 'Ia piciorul de pe gaz', go: 'Accelerează', boost: 'Boost' }[AID.cue] || '');
}
G.aidPlan = aidPlan; G.kartArms = kartArms;

function lookUpdate(dt) {
  aidUpdate(dt);
  LOOK.sT -= dt; if (LOOK.sT <= 0) { LOOK.sT = 0.08; screenDraw(); }
}

// ---------------- meniul: kartul ales sta pe linia de start, camera se plimba incet in jurul lui
const HERO = { k: null, key: '', a: 0.6 };
function heroSync() {
  const key = G.opts.kart; if (HERO.key === key && HERO.k) return;
  heroClear(); HERO.key = key;
  const lk = HUMAN_LOOK[key][0], v = makeKart(lk.main, lk.accent, lk.num, lk.helmet, 0x1a1a1c), i = (N - Math.round(5 / DS)) % N, s = S[i];
  v.group.position.set(s.x + s.rx * 0.6, s.y + 0.03, s.z + s.rz * 0.6); v.group.rotation.set(0, -Math.atan2(s.tz, s.tx) , 0); scene.add(v.group);
  for (const w of v.wheels) if (w.front) w.piv.rotation.y = -0.3; v.steerSpin.rotation.x = 0.55; kartArms(v);
  HERO.k = v; HERO.s = s;
}
function heroClear() { if (HERO.k) { scene.remove(HERO.k.group); rsx2Forget(HERO.k); HERO.k = null; HERO.key = ''; } }
function menuCamera(dt) {
  heroSync(); HERO.a += dt * 0.07; HERO.k.steerSpin.rotation.x = 0.55; drvLod(HERO.k.drv, FX.q >= 2 ? 0 : 1);
  const p = HERO.k.group.position, w = innerWidth, h = innerHeight, base = -HERO.k.group.rotation.y, wide = w > 860;
  const a = base + 0.75 + Math.sin(HERO.a) * 0.5, r = wide ? 3.75 : 4.4;
  camera.position.set(p.x + Math.cos(a) * r, p.y + 0.95 + Math.sin(HERO.a * 0.7) * 0.22, p.z + Math.sin(a) * r);
  camera.aspect = w / h; camera.fov = portraitFov(38, camera.aspect);
  if (wide) camera.setViewOffset(w, h, -Math.min(430, w * 0.36) / 2 + 14, h * 0.13, w, h); else camera.setViewOffset(w, h, 0, h * 0.24, w, h);
  camera.updateProjectionMatrix(); camera.lookAt(p.x, p.y + 0.5, p.z);
}
