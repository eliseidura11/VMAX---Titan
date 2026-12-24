// ============================================================ CONTRA CRONOMETRU
// Clase (ca sesiunile reale), medalii, sectoare, fantome, top 10 local, provocari prin link, reluare instant.
// recordurile se tin separat pe caracterul kartului, ca timpii sa fie comparabili
const fkey = c => c + (G.opts.feel === 'agil' ? '' : '.' + G.opts.feel);
const CLS = {
  junior: { kart: 'lrx', boost: 'normal', name: 'Junior', kmh: 40, info: 'Sodi LRX, fără boost', spec: 'Până la 40 km/h' },
  adult: { kart: 'rsx2', boost: 'normal', name: 'Adult', kmh: 60, info: 'Sodi RSX2, 6 s de boost pe tur', spec: 'Până la 60 km/h, 70 cu boost' },
  vmax: { kart: 'rsx2', boost: 'vmax', name: 'VMAX', kmh: 70, info: 'Sodi RSX2, boost permanent', spec: 'Până la 70 km/h, boost fără limită' },
};
const clsNow = () => (G.opts.kart === 'lrx' ? 'junior' : vmaxMode() ? 'vmax' : 'adult');
const UNLOCK_T = 51;                     // pragul real de la VMAX Titan pentru sesiunile VMAX
const t2 = t => (isFinite(t) && t > 0 ? fmt(t).replace(/^0:/, '') : '--.---');
const dd = d => (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(2);
const jget = (k, d) => { try { return JSON.parse(LS.get(k)) ?? d; } catch (e) { return d; } };
const jset = (k, v) => LS.set(k, JSON.stringify(v));

// ---------------- medalii: Titan e la 11% de turul de referinta al calculatorului; Bronz la Adult = pragul real
const MEDALS = [['titan', 'Titan', 1.11], ['aur', 'Aur', 1.16], ['argint', 'Argint', 1.21], ['bronz', 'Bronz', 1.258]];
function medalTimes(c) {
  const ref = REF_LAPS[c].t;
  return MEDALS.map(([id, name, k]) => ({ id, name, t: c === 'adult' && id === 'bronz' ? UNLOCK_T : Math.ceil(ref * k * 20) / 20 }));
}
const medalFor = (c, t) => medalTimes(c).find(m => t <= m.t) || null;
const nextMedal = (c, t) => medalTimes(c).reverse().find(m => t > m.t) || null;
const board10 = c => jget('vmax.top4.' + fkey(c), []);
const bestOf = c => (board10(c)[0] || { t: Infinity }).t;
const vmaxOpen = () => LS.get('vmax.open') === '1' || bestOf('adult') < UNLOCK_T;
function getRecord() { return bestOf(clsNow()); }

// ---------------- fantome
const GHOST_DT = 0.05;
const ghost = { data: null, pb: null, cur: [], nextT: 0, vis: null, src: '' };
const ghostKey = c => 'vmax.ghost7.' + fkey(c);
// format scurt pentru link si pentru turul de referinta: 10 Hz, 3 octeti pe esantion (dx, dz, dh)
const GQ = 0.0165, GH = 0.0045;
function ghostPack(t, pts) {             // pts: [x, z, h] la fiecare 0,1 s
  const b = [Math.round(t * 1000) >> 8 & 255, Math.round(t * 1000) & 255], i16 = v => { v = Math.round(v) & 0xffff; b.push(v >> 8, v & 255); };
  let [x, z, h] = pts[0]; x = Math.round(x * 100) / 100; z = Math.round(z * 100) / 100; h = Math.round(wrapA(h) * 1000) / 1000;
  i16(x * 100); i16(z * 100); i16(h * 1000);
  for (const p of pts.slice(1)) {
    const q = (v, u) => clamp(Math.round(v / u), -127, 127), a = q(p[0] - x, GQ), c = q(p[1] - z, GQ), e = q(wrapA(p[2] - h), GH);
    x += a * GQ; z += c * GQ; h += e * GH; b.push(a & 255, c & 255, e & 255);
  }
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function ghostUnpack(str) {
  const b = Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), s16 = i => ((b[i] << 8 | b[i + 1]) << 16) >> 16, s8 = i => (b[i] << 24) >> 24;
  if (b.length < 300 || b.length > 4000) return null;
  const t = (b[0] << 8 | b[1]) / 1000; let x = s16(2) / 100, z = s16(4) / 100, h = s16(6) / 1000;
  const d = [], k = { x, z, y: 0, h, idx: 0 }; let last = -1;
  const put = dh => {
    k.x = x; k.z = z; physLocate(PW, k); let s = k.sPos; if (last < 0 && s > LEN / 2) s = 0; if (s < last) s = last; last = s;
    d.push(s, x, k.y, z, h, clamp(dh * 3.2, -1, 1));
  };
  put(0);
  for (let i = 8; i + 2 < b.length; i += 3) { x += s8(i) * GQ; z += s8(i + 1) * GQ; const dh = s8(i + 2) * GH; h += dh; put(dh); }
  return t > 20 && t < 65.5 && last > LEN * 0.9 ? { t, d, dt: 0.1 } : null;
}
let CHALLENGE = null;                    // { cls, name, t, data } dintr-un link #p=
function readChallenge() {
  const m = location.hash.match(/^#p=(junior|adult|vmax)\.([^.]*)\.([\w-]+)$/); if (!m) return;
  try {
    const data = ghostUnpack(m[3]); if (!data) return;
    CHALLENGE = { cls: m[1], name: decodeURIComponent(m[2]).slice(0, 14) || 'Un prieten', t: data.t, data };
    G.opts.mode = 'practice'; G.opts.cls = m[1]; G.opts.ghost = 3; applyCls(true);
  } catch (e) { /* link stricat */ }
}
function challengeLink(c) {
  const g = jget(ghostKey(c), null); if (!g) return null;
  const pts = []; for (let i = 0; i < g.d.length; i += 12) pts.push([g.d[i + 1], g.d[i + 3], g.d[i + 4]]);
  const name = encodeURIComponent((LS.get('vmax.name') || 'Pilot').slice(0, 14)).replace(/\./g, '');
  return location.href.split(/[?#]/)[0] + '#p=' + c + '.' + name + '.' + ghostPack(g.t, pts);
}
function loadGhost() {
  const c = clsNow(), o = G.opts.ghost, g = jget(ghostKey(c), null);
  ghost.pb = g && g.d && g.d.length > 60 ? g : null; ghost.data = null; ghost.src = ''; TA.laps = [];
  if (o === 3 && CHALLENGE && CHALLENGE.cls === c) { ghost.data = CHALLENGE.data; ghost.src = CHALLENGE.name; }
  else if (o === 2) { ghost.data = REF_LAPS[c].data ||= ghostUnpack(REF_LAPS[c].g); ghost.src = 'Referință'; }
  else if (ghost.pb) { ghost.data = ghost.pb; ghost.src = 'Recordul tău'; }
}
function ghostOn() { return G.opts.mode === 'practice' && !split() && !G.online; }   // inregistram mereu; aratam doar daca vrei
{
  const v = makeKart(0x8fb4c4, 0xffffff, 'G', 0x8fb4c4, 0x8fb4c4);
  v.group.traverse(o => {
    if (!o.material) return;
    const ghostM = m => { m = m.clone(); m.transparent = true; m.opacity = 0.32; m.depthWrite = false; return m; };
    o.material = Array.isArray(o.material) ? o.material.map(ghostM) : ghostM(o.material); o.castShadow = false;
  });
  v.ghost = true; v.group.visible = false; scene.add(v.group); ghost.vis = v;
}
function ghostRecord(k) {
  if (!ghostOn() || k.lap < 0) return;
  const t = G.time - k.lapStart;
  if (t + 1e-6 < ghost.nextT) return;
  ghost.nextT += GHOST_DT;
  ghost.cur.push(+k.sPos.toFixed(2), +k.x.toFixed(3), +k.y.toFixed(2), +k.z.toFixed(3), +k.h.toFixed(4), +(k.delta / 0.5).toFixed(2));
}
// timpul fantomei in punctul s de pe pista (pentru diferenta live)
function ghostTimeAt(s, data = ghost.data) {
  const d = data.d, n = d.length / 6, dt = data.dt || GHOST_DT;
  let lo = 0, hi = n - 1;
  if (s <= d[0]) return 0;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (d[m * 6] < s) lo = m; else hi = m; }
  const s0 = d[lo * 6], s1 = d[hi * 6];
  if (s > s1 && s1 > s0) return Math.min(data.t, (hi + (s - s1) / (s1 - s0)) * dt);
  return (lo + clamp((s - s0) / Math.max(1e-3, s1 - s0), 0, 1)) * dt;
}
function updateGhost(dt) {
  const v = ghost.vis, p = G.player, dat = ghost.data;
  if (!ghostOn() || !G.opts.ghost || !dat || !p || p.lap < 0 || !(G.state === 'race' || G.state === 'finished')) { v.group.visible = false; return; }
  const t = G.time - p.lapStart, d = dat.d, n = d.length / 6, f = t / (dat.dt || GHOST_DT), i = Math.floor(f);
  if (i >= n - 1) { v.group.visible = false; return; }
  const a = i * 6, b = a + 6, u = f - i, L = o => d[a + o] + (d[b + o] - d[a + o]) * u;
  const x = L(1), y = L(2), z = L(3), h = d[a + 4] + wrapA(d[b + 4] - d[a + 4]) * u;
  v.group.visible = true; v.group.position.set(x, y + 0.03, z);
  v.group.rotation.order = 'YZX'; v.group.rotation.set(0, -h, 0);
  for (const w of v.wheels) { w.spin.rotation.z -= dt * 90; if (w.front) w.piv.rotation.y = -d[a + 5] * 0.45; }
  const near = Math.hypot(x - p.x, z - p.z), op = clamp((near - 1) / 6, 0.05, 1) * 0.42;
  v.group.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.opacity = op; });
}

// ---------------- pornire si reluare: kartul intra lansat, mereu din acelasi loc si cu aceeasi viteza
const TA = { hold: 0, laps: [], split: null, splitT: 0, bars: [] };
const taMode = () => G.opts.mode === 'practice' && !G.online && !split();
function taStart(hold) {
  const k = G.player, st = flyingStart(PW);
  physReset(k); Object.assign(k, st);
  k.vx = Math.cos(k.h) * st.v; k.vz = Math.sin(k.h) * st.v; k.w = st.v / 0.137; k.vF = st.v; k.warm = 1; k.boost = k.spec.boost; k.boosting = false;
  physLocate(PW, k); k.prevS = k.sPos; k.lap = -1; k.lapStart = 0; k.cpN = 0; k.cpT = []; k.impact = 0; k.hits = 0;
  ghost.cur = []; ghost.nextT = 0; TA.hold = hold; TA.split = null; TA.bars = []; G.humans[0].steerSm = 0; G.humans[0].brkSm = 0;
  G.state = 'race'; $('lights').classList.add('hide'); showMsg(''); setSub(''); loadGhost(); snapCamera(G.humans[0]); lineAid();
}
function retry() { if (taMode() && G.player && !G.paused && G.state === 'race') { taStart(0.25); beep(660, 0.06, 0.12); } }

function compareData() { return ghost.data || ghost.pb; }
function onCheckpoint(k, n, t) {
  if (k !== G.player || split()) return;
  const cmp = ghostOn() ? compareData() : null, s = CPS[n - 1];
  const d = cmp ? t - ghostTimeAt(s, cmp) : null;
  TA.bars[n - 1] = d;
  TA.split = { t, d, sec: n % 2 ? 0 : n / 2 }; TA.splitT = 1.8;
  if (d !== null) beep(d < 0 ? 990 : 620, 0.05, 0.08);
}
function lapDone(k, lt) {
  const cp = k.cpT || [], full = cp.filter(v => v > 0).length === 5;
  const sec = full ? [cp[1], cp[3] - cp[1], lt - cp[3]] : null;
  k.lapsLog.push({ t: lt, s: sec, hits: k.hits || 0 }); k.hits = 0;
  if (G.online || k !== G.player || split()) return;
  const c = clsNow(), top = board10(c), old = bestOf(c), was = vmaxOpen();
  const mOld = medalFor(c, old), m = medalFor(c, lt);
  if (sec) { const b = jget('vmax.sec4.' + fkey(c), [Infinity, Infinity, Infinity]).map(v => v ?? Infinity); sec.forEach((v, i) => { if (v < b[i]) b[i] = v; }); jset('vmax.sec4.' + fkey(c), b); }
  if (top.length < 10 || lt < top[top.length - 1].t) { top.push({ t: +lt.toFixed(4), d: Date.now(), s: sec && sec.map(v => +v.toFixed(3)) }); top.sort((a, b) => a.t - b.t); jset('vmax.top4.' + fkey(c), top.slice(0, 10)); }
  if (taMode() && lt < old && ghost.cur.length > 60) { try { jset(ghostKey(c), { t: +lt.toFixed(4), d: ghost.cur }); } catch (e) { /* plin */ } }
  const cmp = ghostOn() ? compareData() : null;
  TA.split = { t: lt, d: cmp ? lt - cmp.t : null, sec: 'TUR', pb: lt < old }; TA.splitT = 3.2;
  const newMedal = m && (!mOld || MEDALS.findIndex(x => x[0] === m.id) < MEDALS.findIndex(x => x[0] === mOld.id));
  if (c === 'adult' && lt < UNLOCK_T) LS.set('vmax.open', '1');
  if (c === 'adult' && !was && lt < UNLOCK_T) flash('Ai deblocat clasa VMAX', 'Tur sub 51 de secunde, ca în realitate', 4);
  else if (newMedal) flash('Medalia ' + m.name, t2(lt), 3);
    if (lt < old) { beep(1200, 0.12, 0.2); setTimeout(() => beep(1500, 0.2, 0.2), 130); }
  loadGhost(); TA.bars = [];
}

// ---------------- clase
function applyCls(quiet) {
  if (!CLS[G.opts.cls]) G.opts.cls = 'adult';
  if (G.opts.cls === 'vmax' && !vmaxOpen() && !(CHALLENGE && CHALLENGE.cls === 'vmax')) { G.opts.cls = 'adult'; if (!quiet) return false; }
  const c = CLS[G.opts.cls]; G.opts.kart = c.kart; G.opts.boostMode = c.boost; return true;
}

// ---------------- volan si pedale: fiecare axa se invata o data, apoi se citeste direct, fara netezire
const WHEEL = { cfg: jget('vmax.wheel', null), step: 0, base: null, pad: null, raf: 0 };
function wheelRead(pads) {
  const c = WHEEL.cfg; if (!c) return null;
  const gp = pads.find(p => p.id === c.id); if (!gp) return null;
  const pedal = p => { if (!p) return 0; const v = p.btn !== undefined ? (gp.buttons[p.btn]?.value || 0) : gp.axes[p.ax] || 0; return clamp((v - p.rest) / (p.full - p.rest) * 1.04 - 0.02, 0, 1); };
  const a = clamp((gp.axes[c.steer.ax] - c.steer.mid) / (c.steer.right - c.steer.mid), -1.2, 1.2);
  return { gp, steer: clamp(a, -1, 1), thr: pedal(c.gas), brk: pedal(c.brake), boost: !!(c.boost && gp.buttons[c.boost.btn]?.pressed) };
}
const WSTEPS = ['Ține volanul drept și apasă Continuă.', 'Rotește volanul la dreapta, cât la virajul cel mai strâns (cam un sfert de tură), și ține-l așa.', 'Apasă accelerația până la capăt.', 'Apasă frâna până la capăt.', 'Apasă butonul pe care îl vrei pentru boost.'];
function wheelUI(msg) {
  const el = $('wheelBox'), on = WHEEL.step > 0;
  $('wheelTxt').textContent = msg || (on ? WSTEPS[WHEEL.step - 1] : WHEEL.cfg ? 'Volan setat: ' + WHEEL.cfg.id.replace(/\(.*/, '').trim() : 'Conectează volanul, apoi pornește calibrarea.');
  $('btnWheel').textContent = on ? (WHEEL.step === 1 ? 'Continuă' : 'Renunță') : WHEEL.cfg ? 'Calibrează din nou' : 'Calibrează volanul';
  $('btnWheelOff').classList.toggle('hide', !WHEEL.cfg || on); el.classList.toggle('live', on);
}
function wheelSnap() { const p = readPads().find(q => !WHEEL.pad || q.index === WHEEL.pad); return p ? { p, ax: [...p.axes], bt: p.buttons.map(b => b.value) } : null; }
function wheelTick() {
  if (!WHEEL.step) return; WHEEL.raf = requestAnimationFrame(wheelTick);
  const n = wheelSnap(), b = WHEEL.base, w = WHEEL.w; if (!n || !b || WHEEL.step === 1) return;
  const move = n.ax.map((v, i) => [Math.abs(v - b.ax[i]), i]).sort((x, y) => y[0] - x[0])[0], bi = n.bt.findIndex((v, i) => v > 0.8 && b.bt[i] < 0.3);
  const key = JSON.stringify([move && move[0].toFixed(1), bi]); if (key !== WHEEL.key) { WHEEL.key = key; WHEEL.t = performance.now(); return; }
  if (performance.now() - WHEEL.t < 500) return;                    // asteptam sa se opreasca miscarea
  const ped = () => (move && move[0] > 0.5 && move[1] !== w.steer.ax ? { ax: move[1], rest: b.ax[move[1]], full: n.ax[move[1]] } : bi >= 0 ? { btn: bi, rest: 0, full: 1 } : null);
  if (WHEEL.step === 2) { if (!(move && move[0] > 0.04)) return; w.steer = { ax: move[1], mid: b.ax[move[1]], right: n.ax[move[1]] }; WHEEL.step = 3; }
  else if (WHEEL.step === 3) { const p = ped(); if (!p) return; w.gas = p; WHEEL.step = 3.5; }
  else if (WHEEL.step === 3.5 || WHEEL.step === 4.5) { if (move[0] > 0.2 && move[1] !== w.steer.ax || bi >= 0) return; WHEEL.step += 0.5; }
  else if (WHEEL.step === 4) { const p = ped(); if (!p || (p.ax !== undefined && p.ax === w.gas.ax && Math.sign(p.full - p.rest) === Math.sign(w.gas.full - w.gas.rest)) || (p.btn !== undefined && p.btn === w.gas.btn)) return; w.brake = p; WHEEL.step = 4.5; }
  else if (WHEEL.step === 5) { if (bi < 0) return; w.boost = { btn: bi }; WHEEL.cfg = w; jset('vmax.wheel', w); WHEEL.step = 0; G.opts.assist = 0; saveOpts(); syncMenu(); wheelUI('Gata. Am trecut pe pilotaj pur; îl schimbi mai sus.'); return; }
  WHEEL.key = ''; if (WHEEL.step % 1 === 0) wheelUI(); else $('wheelTxt').textContent = 'Bine. Acum ridică piciorul.';
}
$('btnWheel').onclick = () => {
  if (WHEEL.step === 1) { const n = wheelSnap(); if (!n) { wheelUI('Nu văd niciun volan. Apasă un buton de pe el și încearcă din nou.'); return; } WHEEL.pad = n.p.index; WHEEL.base = n; WHEEL.w = { id: n.p.id }; WHEEL.step = 2; WHEEL.key = ''; wheelUI(); cancelAnimationFrame(WHEEL.raf); wheelTick(); return; }
  if (WHEEL.step > 1) { WHEEL.step = 0; WHEEL.pad = null; wheelUI(); return; }
  WHEEL.pad = null; WHEEL.step = 1; wheelUI();
};
$('btnWheelOff').onclick = () => { WHEEL.cfg = null; LS.set('vmax.wheel', 'null'); wheelUI(); };
// vibratie pe controller: borduri, alunecare, parapet
let rumbleT = 0;
function rumble(k, gp, dt) {
  rumbleT -= dt; if (rumbleT > 0 || !gp || !gp.vibrationActuator) return; rumbleT = 0.09;
  const weak = clamp((k.sq - 1) * 0.12, 0, 0.6) + (k.kerb ? 0.25 : 0), strong = clamp((k.wallT || 0) * 6, 0, 1);
  if (weak + strong > 0.05) { try { gp.vibrationActuator.playEffect('dual-rumble', { duration: 100, weakMagnitude: Math.min(1, weak), strongMagnitude: strong })?.catch?.(() => {}); } catch (e) { /* fara vibratii */ } }
}

// ---------------- clasamentul local din meniu
function renderBoard() {
  const c = G.opts.cls, top = board10(c), sec = jget('vmax.sec4.' + fkey(c), null), ideal = sec ? sec.reduce((a, b) => a + (b ?? Infinity), 0) : Infinity;
  const mine = bestOf(c), rows = medalTimes(c).map(m => ({ ...m, k: 'm' })); if (isFinite(mine)) rows.push({ id: 'me', name: 'Tu', t: mine });
  rows.sort((a, b) => a.t - b.t);
  $('targets').innerHTML = rows.map(m => `<li class="${m.id}${m.k && mine <= m.t ? ' got' : ''}"><i></i><span>${m.name}</span><b class="mono">${t2(m.t)}</b></li>`).join('');
  $('topBody').innerHTML = top.length ? `<ol class="top">${top.map((r, i) => { const m = medalFor(c, r.t); return `<li><em>${i + 1}</em><i class="md ${m ? m.id : ''}"></i><b class="mono">${t2(r.t)}</b><span class="mono">${r.s ? r.s.map(v => v.toFixed(2)).join('  ') : ''}</span><small>${new Date(r.d).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' })}</small></li>`; }).join('')}</ol>` : '<p class="note">Niciun tur încă la clasa asta. Primul tur complet apare aici.</p>';
  $('topIdeal').textContent = isFinite(ideal) && isFinite(mine) && mine - ideal > 0.005 ? `Turul tău ideal, din cele mai bune sectoare: ${t2(ideal)}. Mai ai ${Math.max(0, mine - ideal).toFixed(2)} s de câștigat.` : '';
  $('chalBox').classList.toggle('hide', !jget(ghostKey(c), null));
  $('topCls').textContent = CLS[c].name;
}
$('btnChallenge').onclick = async () => {
  const c = G.opts.cls, url = challengeLink(c); if (!url) return;
  const text = `Am făcut ${t2(bestOf(c))} la clasa ${CLS[c].name}. Bate-mi fantoma:`;
  try { if (navigator.share) { await navigator.share({ title: 'Provocare la karting', text, url }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text + ' ' + url); $('chalTxt').textContent = 'Link copiat. Cine îl deschide concurează cu fantoma ta.'; }
  catch (e) { $('chalTxt').textContent = url; }
};
G.ghost = ghost; G.TA = TA; G.retry = retry;
