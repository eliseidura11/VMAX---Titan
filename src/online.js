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
  snaps: [], offs: [], offset: null, mq: null, mqTopic: null, gen: 0, lastRx: 0, roomShown: false, reviving: false, sendAcc: 0, rtt: 0.15, ready: { me: false, them: false }, pingTimer: 0, joinTimer: 0,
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
// Doua cai, ca sa mearga in orice retea:
//  1) directa (WebRTC prin PeerJS) – cea mai rapida;
//  2) de rezerva, printr-un releu public MQTT (WebSocket) – merge si cand reteaua blocheaza legatura directa.
// Gazda asculta pe amandoua; prietenul incearca intai legatura directa, apoi trece pe releu.
const NET_RELAYS = () => window.VMAX_MQTT_URLS || ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
const relayTopic = (code, to) => 'vmaxtitan/v1/' + code + '/' + to;
const rid = () => Math.random().toString(36).slice(2, 10);

// client MQTT 3.1.1 minimal (QoS 0) peste WebSocket
function mqttConnect(url, clientId) {
  return new Promise((resolve, reject) => {
    let ws;
    try { ws = new WebSocket(url, ['mqtt']); } catch (e) { reject(e); return; }
    ws.binaryType = 'arraybuffer';
    const enc = new TextEncoder(), dec = new TextDecoder();
    const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
    const pkt = (h, body) => {
      const len = []; let n = body.length;
      do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; len.push(d); } while (n > 0);
      return new Uint8Array([h, ...len, ...body]);
    };
    const tx = b => { try { if (ws.readyState === 1) ws.send(b); } catch (e) { /* inchis */ } };
    const cl = {
      open: false, onmsg: null, onclose: null, url,
      sub: topic => tx(pkt(0x82, [0, 1, ...str(topic), 0])),
      pub: (topic, obj) => tx(pkt(0x30, [...str(topic), ...enc.encode(JSON.stringify(obj))])),
      close: () => { cl.onclose = null; tx(new Uint8Array([0xE0, 0])); try { ws.close(); } catch (e) { /* ignore */ } },
    };
    let buf = new Uint8Array(0), ping = 0;
    const to = setTimeout(() => { reject(new Error('timeout')); try { ws.close(); } catch (e) { /* ignore */ } }, 6000);
    ws.onopen = () => tx(pkt(0x10, [...str('MQTT'), 4, 2, 0, 30, ...str(clientId)]));
    ws.onmessage = ev => {
      const add = new Uint8Array(ev.data), nb = new Uint8Array(buf.length + add.length); nb.set(buf); nb.set(add, buf.length); buf = nb;
      for (;;) {
        if (buf.length < 2) return;
        let mul = 1, len = 0, i = 1, d;
        do { if (i >= buf.length) return; d = buf[i++]; len += (d & 127) * mul; mul *= 128; } while (d & 128);
        if (buf.length < i + len) return;
        const h = buf[0], body = buf.slice(i, i + len); buf = buf.slice(i + len);
        const type = h >> 4;
        if (type === 2) {
          clearTimeout(to);
          if (body[1] !== 0) { reject(new Error('refuzat')); try { ws.close(); } catch (e) { /* ignore */ } return; }
          cl.open = true; ping = setInterval(() => tx(new Uint8Array([0xC0, 0])), 15000); resolve(cl);
        } else if (type === 3) {
          const tl = (body[0] << 8) | body[1];
          const topic = dec.decode(body.subarray(2, 2 + tl));
          const p = 2 + tl + (((h >> 1) & 3) ? 2 : 0);
          let m = null; try { m = JSON.parse(dec.decode(body.subarray(p))); } catch (e) { /* ignore */ }
          if (m && cl.onmsg) cl.onmsg(topic, m);
        }
      }
    };
    ws.onerror = () => { /* urmeaza onclose */ };
    ws.onclose = () => {
      clearInterval(ping); clearTimeout(to);
      if (!cl.open) { reject(new Error('inchis')); return; }
      cl.open = false; if (cl.onclose) cl.onclose();
    };
  });
}
// ne conectam la primul releu care raspunde si ascultam pe topicul nostru
async function netRelayStart(topic) {
  if (NET.mq && NET.mq.open) { NET.mq.sub(topic); return NET.mq; }
  NET.mqTopic = topic;
  for (const url of NET_RELAYS()) {
    try {
      const gen = NET.gen;
      const mq = await mqttConnect(url, 'vmax-' + rid());
      if (gen !== NET.gen) { mq.close(); return null; }     // intre timp am iesit
      NET.mq = mq;
      mq.onmsg = netRelayMsg;
      mq.onclose = () => { if (NET.mq === mq) { NET.mq = null; netRelayRevive(); } };
      mq.sub(topic);
      return mq;
    } catch (e) { /* incercam urmatorul */ }
  }
  return null;
}
// releul a cazut (ex. telefonul a stat in fundal): ne reconectam cand se poate
function netRelayRevive() {
  if (!NET.mqTopic || NET.mq || document.hidden || NET.reviving) return;
  NET.reviving = true;
  const gen = NET.gen;
  setTimeout(async () => {
    NET.reviving = false;
    if (gen !== NET.gen || NET.mq) return;
    const mq = await netRelayStart(NET.mqTopic);
    if (!mq && gen === NET.gen) setTimeout(netRelayRevive, 3000);
  }, 500);
}
// o "conexiune" prin releu, cu aceeasi forma ca una PeerJS (open / send / close / on)
function relayConn(sid, to, from) {
  const h = {};
  const c = {
    open: true, relay: true, sid,
    send: m => { if (c.open && NET.mq) NET.mq.pub(relayTopic(NET.code, to), { f: from, m }); },
    close: () => { if (!c.open) return; c.open = false; if (h.close) h.close(); },
    on: (ev, fn) => { h[ev] = fn; if (ev === 'open') setTimeout(() => { if (c.open) fn(); }, 0); },
    emit: (ev, x) => { if (h[ev]) h[ev](x); },
  };
  return c;
}
function netRelayMsg(topic, w) {
  if (!w || typeof w.f !== 'string' || !w.m) return;
  if (NET.isHost) {
    if (topic !== relayTopic(NET.code, 'h')) return;
    const c = NET.conn;
    if (c && c.relay && c.sid === w.f) { c.emit('data', w.m); return; }
    if (c && (c.open || NET.peerName)) { NET.mq.pub(relayTopic(NET.code, 'g/' + w.f), { f: 'h', m: { type: 'full' } }); return; }
    // prieten nou prin releu
    const nc = relayConn(w.f, 'g/' + w.f, 'h');
    netUseConn(nc);
    setTimeout(() => nc.emit('data', w.m), 0);
  } else {
    const c = NET.conn;
    if (c && c.relay && w.f === 'h') c.emit('data', w.m);
  }
}

function netHasPeerJS() { return typeof window.Peer === 'function'; }
function netHost() {
  netLeave();
  const gen = NET.gen;
  NET.isHost = true; NET.myName = netName();
  NET.code = String(Math.floor(10000 + Math.random() * 90000));
  netStatus('Se creează camera…');
  let p2pOk = false, relayOk = false, p2pDead = !netHasPeerJS(), relayDead = false;
  const ready = () => {
    if (gen !== NET.gen) return;
    if (p2pOk || relayOk) {
      if (onEl('onRoom').classList.contains('hide') || !NET.roomShown) {
        NET.roomShown = true; netShowScreen('room');
        netStatus('Camera e gata. Trimite codul ' + NET.code + ' prietenului și ține jocul deschis pe ecran până intră.');
      }
    } else if (p2pDead && relayDead) { netStatus('Nu am internet sau serverele de conectare nu răspund. Încearcă din nou.', true); netLeave(true); }
  };
  if (!p2pDead) {
    const peer = new window.Peer(NET_PREFIX + NET.code, netPeerOpts());
    NET.peer = peer;
    peer.on('open', () => { if (NET.peer === peer) { p2pOk = true; ready(); } });
    peer.on('connection', c => {
      if (NET.peer !== peer) return;
      if (NET.conn && (NET.conn.open || NET.peerName)) { c.on('open', () => { c.send({ type: 'full' }); setTimeout(() => c.close(), 500); }); return; }
      netUseConn(c);
    });
    peer.on('disconnected', () => netPeerRevive());
    peer.on('error', e => {
      if (NET.peer !== peer) return;
      if (e.type === 'unavailable-id' && !relayOk) { netHost(); return; }   // cod ocupat: altul
      if (e.type === 'browser-incompatible' || e.type === 'unavailable-id') { p2pDead = true; ready(); return; }
      if (!p2pOk) { p2pDead = true; ready(); }
    });
  }
  netRelayStart(relayTopic(NET.code, 'h')).then(mq => { if (gen !== NET.gen) return; if (mq) relayOk = true; else relayDead = true; ready(); });
}
function netJoin(code) {
  code = String(code || '').replace(/\D/g, '');
  if (code.length !== 5) { netStatus('Codul are 5 cifre.', true); return; }
  netLeave();
  const gen = NET.gen;
  NET.isHost = false; NET.myName = netName(); NET.code = code;
  netStatus('Mă conectez la camera ' + code + '…');
  let relayStarted = false;
  // calea de rezerva: prin releu
  const toRelay = () => {
    if (relayStarted || gen !== NET.gen || NET.peerName) return;
    relayStarted = true;
    netStatus('Mă conectez la camera ' + code + ' (prin server)…');
    const sid = rid();
    netRelayStart(relayTopic(code, 'g/' + sid)).then(mq => {
      if (gen !== NET.gen || NET.peerName) return;
      if (!mq) { netStatus('Nu mă pot conecta la internet / server. Încearcă din nou.', true); netLeave(true); return; }
      const old = NET.conn; netUseConn(relayConn(sid, 'h', sid));
      if (old && !old.relay) { try { old.close(); } catch (e) { /* ignore */ } }
    });
  };
  if (netHasPeerJS() && !window.VMAX_FORCE_RELAY) {
    const peer = new window.Peer(netPeerOpts());
    NET.peer = peer;
    peer.on('open', () => {
      if (NET.peer !== peer || relayStarted) return;
      netUseConn(peer.connect(NET_PREFIX + code, { reliable: true, serialization: 'json' }));
    });
    peer.on('error', () => { if (NET.peer === peer && !NET.peerName) toRelay(); });
    setTimeout(toRelay, 6000);          // legatura directa nu s-a facut in 6 s: trecem pe releu
  } else toRelay();
  clearTimeout(NET.joinTimer);
  NET.joinTimer = setTimeout(() => {
    if (gen === NET.gen && !NET.peerName) {
      netStatus('Nu găsesc camera ' + code + '. Verifică codul. Cel care a creat camera trebuie să aibă jocul deschis pe ecran (nu în fundal).', true);
      netLeave(true);
    }
  }, 25000);
}
// serverul PeerJS a pierdut legatura (ex. telefon in fundal): ne reconectam
function netPeerRevive() {
  const p = NET.peer;
  if (!p || p.destroyed || !p.disconnected || document.hidden) return;
  setTimeout(() => { if (NET.peer === p && p.disconnected && !p.destroyed) { try { p.reconnect(); } catch (e) { /* ignore */ } } }, 800);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  netPeerRevive(); netRelayRevive();
});
function netUseConn(c) {
  NET.conn = c;
  c.on('open', () => {
    if (NET.conn !== c) return;
    NET.lastRx = nowS();
    netSend({ type: 'hello', name: NET.myName, v: 1 });
    netSendOpts();
    clearInterval(NET.pingTimer);
    NET.pingTimer = setInterval(() => {
      if (NET.conn !== c) return;
      // pana ne raspunde, repetam salutul (prin releu mesajele se pot pierde)
      if (!NET.peerName) { netSend({ type: 'hello', name: NET.myName, v: 1 }); netSendOpts(); return; }
      netSend({ type: 'ping', t: nowS() });
      if (nowS() - NET.lastRx > 20) netPeerGone();   // nu mai primim nimic de 20 s
    }, 1500);
  });
  c.on('data', m => { if (NET.conn === c && m && typeof m === 'object') { NET.lastRx = nowS(); netOnMsg(m); } });
  c.on('close', () => { if (NET.conn === c && NET.peerName) netPeerGone(); else if (NET.conn === c) NET.conn = null; });
  c.on('error', () => { /* urmeaza 'close' */ });
}
// iesire: inchidem tot (keepStatus = lasam mesajul de eroare pe ecran)
function netLeave(keepStatus = false) {
  clearInterval(NET.pingTimer); clearTimeout(NET.joinTimer);
  const { conn, peer, mq } = NET;
  if (conn && conn.open) { try { conn.send({ type: 'bye' }); } catch (e) { /* ignore */ } }   // inainte sa inchidem releul
  NET.gen++; NET.roomShown = false; NET.mqTopic = null;
  NET.conn = null; NET.peer = null; NET.mq = null; NET.peerName = ''; NET.snaps = []; NET.offs = []; NET.offset = null;
  NET.ready = { me: false, them: false };
  if (conn) { setTimeout(() => { try { conn.close(); } catch (e) { /* ignore */ } }, 150); }
  if (peer) setTimeout(() => { try { peer.destroy(); } catch (e) { /* ignore */ } }, 200);
  if (mq) setTimeout(() => { try { mq.close(); } catch (e) { /* ignore */ } }, 250);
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
    if (NET.isHost && (NET.peer || NET.mq)) { netShowScreen('room'); netStatus(name + ' a ieșit. Camera ' + NET.code + ' e încă deschisă.'); }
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
  const rt = nowS() - NET.offset - (NET.conn && NET.conn.relay ? 0.16 : NET_DELAY);   // prin server: putin mai multa netezire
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
