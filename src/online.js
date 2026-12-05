// ============================================================ ONLINE 1 vs 1
// Doi jucatori pe aceeasi pista, fiecare pe telefonul / calculatorul lui.
// Conexiune directa intre ei (WebRTC prin PeerJS); serverul public PeerJS doar ii "prezinta".
// Fiecare joc isi simuleaza propriul kart si trimite pozitia de 20 de ori pe secunda;
// kartul prietenului e afisat netezit (interpolare cu ~100 ms in urma).
// Fisierul ruleaza in acelasi scope cu main.js (build.mjs le lipeste unul dupa altul).

const NET_PREFIX = 'vmaxtitan-v1-';
const NET_SEND_DT = 1 / 20;          // cat de des trimitem pozitia
const NET_DELAY = 0.1;               // cat de in urma afisam kartul prietenului (netezire)
const NET = {
  peer: null, conn: null, isHost: false, code: '', myName: '', peerName: '', goAt: 6,
  snaps: [], offs: [], offset: null, sendAcc: 0, rtt: 0.15, ready: { me: false, them: false }, pingTimer: 0, joinTimer: 0,
};
// server de conectare: implicit cel public PeerJS; window.VMAX_PEER_OPTS il poate inlocui (teste, server propriu)
const netPeerOpts = () => Object.assign({ debug: 0 }, window.VMAX_PEER_OPTS || {});
const nowS = () => performance.now() / 1000;
const netOpen = () => !!(NET.conn && NET.conn.open);
function netSend(m) { if (netOpen()) { try { NET.conn.send(m); } catch (e) { /* conexiune inchisa */ } } }

// ---------------- ecranul online
const onEl = id => $(id);
function netStatus(t, bad = false) { const el = onEl('onStatus'); el.textContent = t; el.style.color = bad ? '#ff6a5a' : '#ccc'; }
function netName() {
  const n = (onEl('onName').value || '').trim().slice(0, 14) || 'Pilot';
  LS.set('vmax.name', n); return n;
}
function netShowScreen(view) {
  // view: 'start' (alege creeaza / intra), 'room' (in camera)
  $('menu').classList.add('hide'); $('results').classList.add('hide');
  onEl('online').classList.remove('hide');
  onEl('onStart').classList.toggle('hide', view !== 'start');
  onEl('onRoom').classList.toggle('hide', view !== 'room');
  netSyncRoom();
}
function netSyncRoom() {
  const host = NET.isHost, conn = netOpen();
  onEl('onCodeBig').textContent = NET.code || '-----';
  onEl('onCodeWrap').classList.toggle('hide', !host);
  onEl('btnShare').classList.toggle('hide', !host);
  onEl('onHostOpts').classList.toggle('hide', !host);
  onEl('btnOnGo').classList.toggle('hide', !host);
  onEl('btnOnGo').disabled = !conn;
  onEl('btnOnGo').style.opacity = conn ? 1 : 0.45;
  const o = G.opts;
  onEl('onGuestInfo').classList.toggle('hide', host);
  onEl('onGuestInfo').innerHTML = conn
    ? `Conectat cu <b>${esc(NET.peerName)}</b>.<br>Gazda alege: <b>${o.mode === 'practice' ? 'Duel: cel mai bun tur' : 'Cursă'}</b> · <b>${o.laps} tururi</b> · <b>${KART_SPECS[o.kart].name}</b><br><span style="color:#999">Așteaptă să pornească cursa…</span>`
    : '';
}
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function netOpenScreen() {
  netName();
  netShowScreen(NET.peer ? 'room' : 'start');
  if (!NET.peer) netStatus('');
}
$('btnOnline').onclick = () => { initAudio(); AUD.ctx?.resume(); netOpenScreen(); };
$('btnOnBack').onclick = () => { netLeave(); onEl('online').classList.add('hide'); $('menu').classList.remove('hide'); syncMenu(); };
$('btnHost').onclick = () => netHost();
$('btnJoin').onclick = () => netJoin(onEl('onCode').value);
onEl('onCode').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') netJoin(onEl('onCode').value); });
onEl('onName').addEventListener('keydown', e => e.stopPropagation());
onEl('onName').value = LS.get('vmax.name') || '';
$('btnOnGo').onclick = () => { if (netOpen() && NET.isHost) netHostStart(); };
$('btnShare').onclick = async () => {
  const url = /^https?:/.test(location.protocol) ? location.origin + location.pathname + '?join=' + NET.code : '';
  const text = 'Hai la o cursă VMAX Karting! Codul camerei: ' + NET.code;
  try {
    if (navigator.share) { await navigator.share({ title: 'VMAX Karting online', text, url: url || undefined }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url ? text + '\n' + url : text); netStatus('Link copiat! Trimite-l prietenului (WhatsApp, Messenger…).'); }
  catch (e) { netStatus('Trimite-i prietenului codul: ' + NET.code + (url ? ' sau link-ul ' + url : '')); }
};
// setarile gazdei ajung si la prieten
onEl('onHostOpts').addEventListener('click', () => setTimeout(() => { netSendOpts(); netSyncRoom(); }, 0));
function netSendOpts() { if (NET.isHost) netSend({ type: 'opts', opts: { mode: G.opts.mode, kart: G.opts.kart, laps: G.opts.laps } }); }

// ---------------- conexiune
function netHasPeerJS() {
  if (typeof window.Peer === 'function') return true;
  netStatus('Modulul online nu s-a încărcat. Reîncarcă pagina.', true); return false;
}
function netHost() {
  if (!netHasPeerJS()) return;
  netLeave();
  NET.isHost = true; NET.myName = netName();
  NET.code = String(Math.floor(10000 + Math.random() * 90000));
  netStatus('Se creează camera…');
  const peer = new window.Peer(NET_PREFIX + NET.code, netPeerOpts());
  NET.peer = peer;
  peer.on('open', () => {
    if (NET.peer !== peer) return;
    netShowScreen('room');
    netStatus('Camera e gata. Așteaptă prietenul să intre cu codul ' + NET.code + '…');
  });
  peer.on('connection', c => {
    if (NET.peer !== peer) return;
    if (netOpen()) { c.on('open', () => { c.send({ type: 'full' }); setTimeout(() => c.close(), 500); }); return; }
    netUseConn(c);
  });
  peer.on('error', e => {
    if (NET.peer !== peer) return;
    if (e.type === 'unavailable-id') { netHost(); return; }   // cod ocupat: altul
    netPeerError(e);
  });
}
function netJoin(code) {
  code = String(code || '').replace(/\D/g, '');
  if (code.length !== 5) { netStatus('Codul are 5 cifre.', true); return; }
  if (!netHasPeerJS()) return;
  netLeave();
  NET.isHost = false; NET.myName = netName(); NET.code = code;
  netStatus('Mă conectez la camera ' + code + '…');
  const peer = new window.Peer(netPeerOpts());
  NET.peer = peer;
  peer.on('open', () => {
    if (NET.peer !== peer) return;
    const c = peer.connect(NET_PREFIX + code, { reliable: true, serialization: 'json' });
    netUseConn(c);
    clearTimeout(NET.joinTimer);
    NET.joinTimer = setTimeout(() => {
      if (NET.peer === peer && !netOpen()) { netStatus('Nu mă pot conecta. Verifică codul și internetul, apoi încearcă din nou.', true); netLeave(); }
    }, 15000);
  });
  peer.on('error', e => {
    if (NET.peer !== peer) return;
    if (e.type === 'peer-unavailable') { netStatus('Nu există nicio cameră cu codul ' + code + '. Verifică codul.', true); netLeave(); return; }
    netPeerError(e);
  });
}
function netPeerError(e) {
  const t = e && e.type;
  if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed') {
    // daca suntem deja conectati, legatura directa merge mai departe fara server
    if (netOpen()) return;
    netStatus('Nu am internet sau serverul de conectare nu răspunde. Încearcă din nou.', true);
  } else if (t === 'browser-incompatible') netStatus('Browserul ăsta nu suportă jocul online. Încearcă Chrome sau Safari actualizat.', true);
  else if (!netOpen()) netStatus('Eroare de conexiune' + (t ? ' (' + t + ')' : '') + '. Încearcă din nou.', true);
  if (!netOpen()) netLeave(true);
}
function netUseConn(c) {
  NET.conn = c;
  c.on('open', () => {
    if (NET.conn !== c) return;
    clearTimeout(NET.joinTimer);
    netSend({ type: 'hello', name: NET.myName, v: 1 });
    netSendOpts();
    clearInterval(NET.pingTimer);
    NET.pingTimer = setInterval(() => netSend({ type: 'ping', t: nowS() }), 2000);
  });
  c.on('data', m => { if (NET.conn === c && m && typeof m === 'object') netOnMsg(m); });
  c.on('close', () => { if (NET.conn === c) netPeerGone(); });
  c.on('error', () => { /* urmeaza 'close' */ });
}
// iesire: inchidem tot (keepStatus = lasam mesajul de eroare pe ecran)
function netLeave(keepStatus = false) {
  clearInterval(NET.pingTimer); clearTimeout(NET.joinTimer);
  const { conn, peer } = NET;
  NET.conn = null; NET.peer = null; NET.peerName = ''; NET.snaps = []; NET.offs = []; NET.offset = null;
  NET.ready = { me: false, them: false };
  if (conn) { try { if (conn.open) conn.send({ type: 'bye' }); } catch (e) { /* ignore */ } setTimeout(() => { try { conn.close(); } catch (e) { /* ignore */ } }, 150); }
  if (peer) setTimeout(() => { try { peer.destroy(); } catch (e) { /* ignore */ } }, 200);
  G.online = false;
  const again = $('btnAgain'); again.textContent = 'CURSĂ NOUĂ'; again.disabled = false; again.style.opacity = 1;
  if (!keepStatus && onEl('online').classList.contains('hide')) netStatus('');
}
function netPeerGone() {
  const name = NET.peerName || 'Prietenul';
  NET.conn = null; NET.peerName = ''; NET.ready = { me: false, them: false };
  clearInterval(NET.pingTimer);
  if (G.online && G.remote) {
    const r = G.remote; r.gone = true; scene.remove(r.vis.group);
    G.karts = G.karts.filter(k => k !== r);
    G.remote = null;
    if (G.state === 'results') netResults();
    else {
      flash(name + ' a ieșit din joc', '', 3);
      if (G.state === 'finished') G.resultsAt = Math.min(G.resultsAt, G.time + 3);
    }
    return;
  }
  if (!onEl('online').classList.contains('hide')) {
    if (NET.isHost && NET.peer) { netShowScreen('room'); netStatus(name + ' a ieșit. Camera ' + NET.code + ' e încă deschisă.'); }
    else { netLeave(true); netShowScreen('start'); netStatus(name + ' a închis camera.', true); }
  }
}

// ---------------- mesaje
function netOnMsg(m) {
  switch (m.type) {
    case 'hello':
      NET.peerName = String(m.name || 'Prieten').slice(0, 14);
      if (!onEl('online').classList.contains('hide')) netShowScreen('room'); else netSyncRoom();
      if (!onEl('online').classList.contains('hide')) netStatus(NET.isHost ? NET.peerName + ' a intrat în cameră! Apasă START când sunteți gata.' : 'Conectat!');
      beep(880, 0.12);
      break;
    case 'full': netStatus('Camera e plină (sunt deja 2 jucători).', true); netLeave(true); break;
    case 'opts': if (!NET.isHost && m.opts) { netApplyOpts(m.opts); netSyncRoom(); } break;
    case 'start': if (!NET.isHost && m.opts) netBegin(m.opts, +m.goAt || 6); break;
    case 'ready':
      NET.ready.them = true; netResults();
      if (NET.isHost && NET.ready.me) netHostStart();
      break;
    case 'ping': netSend({ type: 'pong', t: m.t }); break;
    case 'pong': { const r = nowS() - m.t; if (r >= 0 && r < 5) NET.rtt += (r - NET.rtt) * 0.3; break; }
    case 's': netOnState(m); break;
    case 'lap': if (G.online && G.remote) { G.remote.lapTimes = (m.laps || []).map(Number); G.remote.best = m.best == null ? Infinity : +m.best; } break;
    case 'fin': {
      const r = G.remote; if (!G.online || !r || r.finished) break;
      r.lapTimes = (m.laps || []).map(Number); r.best = m.best == null ? Infinity : +m.best;
      r.finished = true; r.finishTime = +m.ft; G.finishOrder.push(r);
      if (G.state === 'results') showResults();   // a terminat dupa noi: actualizam clasamentul
      else if (G.state === 'finished') G.resultsAt = Math.min(G.resultsAt, G.time + 4);
      else setSub(r.name + ' a terminat' + (G.opts.mode === 'race' ? ': ' + fmt(r.finishTime) : ''), 3);
      break;
    }
    case 'bye': if (NET.conn) { const c = NET.conn; netPeerGone(); try { c.close(); } catch (e) { /* ignore */ } } break;
  }
}
function netApplyOpts(o) {
  // la prieten setarile gazdei sunt doar pentru cursa asta (nu le salvam)
  if (o.mode === 'race' || o.mode === 'practice') G.opts.mode = o.mode;
  if (KART_SPECS[o.kart]) G.opts.kart = o.kart;
  if ([3, 5, 10].includes(+o.laps)) G.opts.laps = +o.laps;
}
function netHostStart() {
  const goAt = 5.4 + Math.random() * 0.9;
  const opts = { mode: G.opts.mode, kart: G.opts.kart, laps: G.opts.laps };
  netSend({ type: 'start', opts, goAt });
  // pornim si noi cand mesajul ajunge la prieten (jumatate din ping), ca semafoarele sa fie la fel
  setTimeout(() => netBegin(opts, goAt), Math.min(400, NET.rtt * 500));
}
function netBegin(opts, goAt) {
  netApplyOpts(opts);
  G.online = true; NET.goAt = goAt;
  NET.snaps = []; NET.offs = []; NET.offset = null; NET.sendAcc = 0; NET.ready = { me: false, them: false };
  onEl('online').classList.add('hide');
  $('btnAgain').textContent = 'REVANȘĂ';
  if (G.touch) goFullscreen(true);
  initAudio(); AUD.ctx?.resume();
  startRace();
  if (!netOpen()) netPeerGone();
}

// ---------------- in cursa
function netAddTag(k) {
  const tex = textTex(k.name, { w: 512, h: 128, font: 'bold 64px Arial', color: '#fff', stroke: '#000' });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
  sp.scale.set(1.6, 0.4, 1); sp.position.set(-0.4, 1.6, 0); sp.renderOrder = 10;
  k.vis.group.add(sp);
}
function netLap(k) {
  if (!k.isPlayer) return;
  netSend({ type: 'lap', laps: k.lapTimes.map(t => +t.toFixed(3)), best: isFinite(k.best) ? +k.best.toFixed(3) : null });
}
function netFinish(k) {
  netSend({ type: 'fin', ft: +k.finishTime.toFixed(3), laps: k.lapTimes.map(t => +t.toFixed(3)), best: isFinite(k.best) ? +k.best.toFixed(3) : null });
}
function netOnState(m) {
  if (!G.online) return;
  const t = +m.t; if (!isFinite(t)) return;
  // diferenta dintre ceasuri + intarzierea: pastram minimul din ultimele ~3 s
  NET.offs.push(nowS() - t); if (NET.offs.length > 60) NET.offs.shift();
  NET.offset = Math.min(...NET.offs);
  const sn = NET.snaps;
  if (sn.length && t <= sn[sn.length - 1].t) return;
  sn.push(m); if (sn.length > 40) sn.shift();
}
function netTick(dt) {
  const p = G.player;
  // 1) trimitem kartul nostru
  NET.sendAcc += dt;
  if (p && NET.sendAcc >= NET_SEND_DT && netOpen()) {
    NET.sendAcc = 0;
    netSend({
      type: 's', t: +nowS().toFixed(3),
      x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3), h: +p.h.toFixed(4),
      vx: +p.vx.toFixed(2), vz: +p.vz.toFixed(2), vF: +(p.vF || 0).toFixed(2),
      st: +(p.inp.steer || 0).toFixed(2), b: p.boosting ? 1 : 0, lap: p.lap, sp: +p.sPos.toFixed(2),
    });
  }
  // 2) afisam kartul prietenului, netezit
  const r = G.remote, sn = NET.snaps;
  if (!r || !sn.length || NET.offset == null) return;
  const rt = nowS() - NET.offset - NET_DELAY;
  let a = sn[0], b = null;
  for (let i = sn.length - 1; i >= 0; i--) { if (sn[i].t <= rt) { a = sn[i]; b = sn[i + 1] || null; break; } }
  while (sn.length > 2 && sn[1].t < rt - 1) sn.shift();
  let x, y, z, h, u = 0;
  if (b) {
    u = clamp((rt - a.t) / Math.max(1e-3, b.t - a.t), 0, 1);
    x = a.x + (b.x - a.x) * u; y = a.y + (b.y - a.y) * u; z = a.z + (b.z - a.z) * u; h = a.h + wrapA(b.h - a.h) * u;
  } else {
    const ex = clamp(rt - a.t, 0, 0.25);   // pachete intarziate: continuam putin pe directia de mers
    x = a.x + a.vx * ex; y = a.y; z = a.z + a.vz * ex; h = a.h;
  }
  const c = b && u > 0.5 ? b : a;
  r.x = x; r.z = z; r.y = y; r.h = h;
  r.vx = c.vx; r.vz = c.vz; r.vF = c.vF; r.boosting = !!c.b;
  r.inp = { throttle: 0, brake: 0, steer: c.st || 0, boost: !!c.b };
  locate(r);
  r.lap = c.lap; r.sPos = c.sp; r.prevS = c.sp; r.progress = c.lap * LEN + c.sp;
}

// ---------------- rezultate / revansa
function netResults() {
  if (!G.online || G.state !== 'results') return;
  const btn = $('btnAgain');
  if (!netOpen()) { btn.textContent = 'PRIETENUL A IEȘIT'; btn.disabled = true; btn.style.opacity = 0.45; return; }
  btn.disabled = false; btn.style.opacity = 1;
  btn.textContent = NET.ready.me ? 'AȘTEPT PE ' + NET.peerName.toUpperCase() + '…' : (NET.ready.them ? 'REVANȘĂ (' + NET.peerName + ' e gata!)' : 'REVANȘĂ');
}
function netRematch() {
  if (!netOpen() || NET.ready.me) return;
  NET.ready.me = true; netSend({ type: 'ready' }); netResults();
  if (NET.isHost && NET.ready.them) netHostStart();
}

// link de invitatie: ?join=12345
if (QS.has('join')) {
  const code = (QS.get('join') || '').replace(/\D/g, '').slice(0, 5);
  onEl('onCode').value = code;
  netShowScreen('start');
  netStatus(code ? 'Ai fost invitat în camera ' + code + '. Scrie-ți numele și apasă INTRĂ.' : '');
}
