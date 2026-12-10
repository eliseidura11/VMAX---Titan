// ============================================================ ONLINE (2–10 jucatori)
// Toti pe aceeasi pista, fiecare pe telefonul / calculatorul lui. Doar oameni, fara AI.
// Gazda e "centrul": fiecare jucator ii trimite gazdei pozitia lui, iar gazda le trimite tuturor
// pozitiile celorlalti, de ~20 de ori pe secunda. Fiecare joc isi simuleaza doar propriul kart;
// karturile celorlalti sunt afisate netezit (interpolare cu ~100 ms in urma).
// Legatura: directa (WebRTC prin PeerJS) sau, daca reteaua o blocheaza, printr-un releu public MQTT.
// Fisierul ruleaza in acelasi scope cu main.js (build.mjs le lipeste unul dupa altul).

const NET_PREFIX = 'vmaxtitan-v2-';   // v2 = camere cu pana la 10 jucatori (nu se amesteca cu versiunea veche)
const NET_MAX = 10;                  // cati jucatori incap intr-o camera (cu gazda)
const NET_SEND_DT = 1 / 20;          // cat de des trimitem pozitia (legatura directa)
const NET_SEND_DT_RELAY = 1 / 12;    // prin releu trimitem mai rar (serverele publice limiteaza)
const NET_DELAY = 0.1;               // cat de in urma afisam karturile celorlalti (netezire)
// culori pentru jucatori (dupa numarul jucatorului: 0 = gazda)
const NET_LOOKS = [
  { main: 0xd40d12, accent: 0xffffff, helmet: 0xffffff }, { main: 0xf0f0f0, accent: 0x1d6fff, helmet: 0x1d6fff },
  { main: 0xd7e400, accent: 0x111111, helmet: 0xffcc00 }, { main: 0x22aa55, accent: 0xffffff, helmet: 0x22aa55 },
  { main: 0xff7a00, accent: 0x111111, helmet: 0xff7a00 }, { main: 0x7a2bd8, accent: 0xffffff, helmet: 0xaa33cc },
  { main: 0x00b5c8, accent: 0x111111, helmet: 0x00b5c8 }, { main: 0xff3b6b, accent: 0xffffff, helmet: 0xff3b6b },
  { main: 0x1b1d22, accent: 0xd40d12, helmet: 0x111111 }, { main: 0x9aa0a8, accent: 0x111111, helmet: 0xeeeeee },
];
const netLook = pid => NET_LOOKS[((pid % NET_MAX) + NET_MAX) % NET_MAX];
const NET = {
  peer: null, mq: null, mqTopics: [], gen: 0, isHost: false, code: '', myName: '', myPid: -1, goAt: 6,
  conn: null, welcomed: false, lastRx: 0, rtt: 0.15,               // prieten: legatura cu gazda
  guests: [],                                                        // gazda: legaturile cu prietenii
  players: [],                                                       // toti din camera [{ pid, name }]
  race: [],                                                          // cei din cursa curenta
  snaps: {}, offs: {}, latest: {}, sendAcc: 0, ready: {}, readyInfo: null,
  pingTimer: 0, joinTimer: 0, roomShown: false, reviving: false,
};
// server de conectare: implicit cel public PeerJS; window.VMAX_PEER_OPTS il poate inlocui (teste, server propriu)
const netPeerOpts = () => Object.assign({ debug: 0 }, window.VMAX_PEER_OPTS || {});
const nowS = () => performance.now() / 1000;
const netOpen = () => (NET.isHost ? !!(NET.peer || NET.mq) : !!(NET.conn && NET.conn.open && NET.welcomed));
const netName0 = pid => (NET.players.find(p => p.pid === pid) || {}).name || 'Pilot';
function netSendHost(m) { const c = NET.conn; if (c && c.open) { try { c.send(m); } catch (e) { /* inchis */ } } }
function netSendTo(g, m) { if (g.conn && g.conn.open) { try { g.conn.send(m); } catch (e) { /* inchis */ } } }
// gazda -> toti (prin releu un singur mesaj pe topicul comun al camerei)
function netBroadcast(m, exceptPid = -99) {
  let relay = false;
  for (const g of NET.guests) {
    if (g.pid < 0 || g.pid === exceptPid || !g.conn.open) continue;
    if (g.conn.relay) relay = true; else netSendTo(g, m);
  }
  if (relay && NET.mq) NET.mq.pub(relayTopic(NET.code, 'b'), { f: 'h', m, x: exceptPid });
}

// ---------------- ecranul online
const onEl = id => $(id);
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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
  const host = NET.isHost, n = NET.players.length, canGo = host && n >= 2;
  onEl('onCodeBig').textContent = NET.code || '-----';
  onEl('btnShare').classList.toggle('hide', !host);
  onEl('onHostOpts').classList.toggle('hide', !host);
  onEl('btnOnGo').classList.toggle('hide', !host);
  onEl('btnOnGo').disabled = !canGo;
  onEl('btnOnGo').style.opacity = canGo ? 1 : 0.45;
  onEl('btnOnGo').textContent = n >= 2 ? 'START CURSĂ · ' + n + ' JUCĂTORI' : 'START CURSĂ';
  onEl('onPlayersT').textContent = 'JUCĂTORI ÎN CAMERĂ · ' + n + '/' + NET_MAX;
  onEl('onPlayers').innerHTML = NET.players.map(p => {
    const c = '#' + netLook(p.pid).main.toString(16).padStart(6, '0');
    return `<span class="pl"><i style="background:${c}"></i>${esc(p.name)}${p.pid === 0 ? ' <small>gazdă</small>' : ''}${p.pid === NET.myPid ? ' <small>tu</small>' : ''}</span>`;
  }).join('');
  const o = G.opts;
  onEl('onGuestInfo').classList.toggle('hide', host);
  onEl('onGuestInfo').innerHTML = !host && NET.welcomed
    ? `Gazda alege: <b>${o.mode === 'practice' ? 'Cel mai bun tur' : 'Cursă'}</b> · <b>${o.laps} tururi</b> · <b>${KART_SPECS[o.kart].name}</b><br><span style="color:#999">Așteaptă să pornească cursa…</span>`
    : '';
}
function netOpenScreen() {
  netName();
  const inRoom = NET.isHost ? !!(NET.peer || NET.mq) : NET.welcomed;
  netShowScreen(inRoom ? 'room' : 'start');
  if (!inRoom) netStatus('');
}
$('btnOnline').onclick = () => { initAudio(); AUD.ctx?.resume(); netOpenScreen(); };
$('btnOnBack').onclick = () => { netLeave(); onEl('online').classList.add('hide'); $('menu').classList.remove('hide'); syncMenu(); };
$('btnHost').onclick = () => netHost();
$('btnJoin').onclick = () => netJoin(onEl('onCode').value);
onEl('onCode').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') netJoin(onEl('onCode').value); });
onEl('onName').addEventListener('keydown', e => e.stopPropagation());
onEl('onName').value = LS.get('vmax.name') || '';
$('btnOnGo').onclick = () => { if (NET.isHost && NET.players.length >= 2) netHostStart(); };
$('btnShare').onclick = async () => {
  const url = /^https?:/.test(location.protocol) ? location.origin + location.pathname + '?join=' + NET.code : '';
  const text = 'Hai la o cursă VMAX Karting! Codul camerei: ' + NET.code;
  try {
    if (navigator.share) { await navigator.share({ title: 'VMAX Karting online', text, url: url || undefined }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url ? text + '\n' + url : text); netStatus('Link copiat! Trimite-l prietenilor (WhatsApp, Messenger…).'); }
  catch (e) { netStatus('Trimite-le prietenilor codul: ' + NET.code + (url ? ' sau link-ul ' + url : '')); }
};
// setarile gazdei ajung la toti
onEl('onHostOpts').addEventListener('click', () => setTimeout(() => { netSendOpts(); netSyncRoom(); }, 0));
const netOptsMsg = () => ({ type: 'opts', opts: { mode: G.opts.mode, kart: G.opts.kart, laps: G.opts.laps } });
function netSendOpts() { if (NET.isHost) netBroadcast(netOptsMsg()); }
function netApplyOpts(o) {
  // la prieteni setarile gazdei sunt doar pentru cursa asta (nu le salvam)
  if (!o) return;
  if (o.mode === 'race' || o.mode === 'practice') G.opts.mode = o.mode;
  if (KART_SPECS[o.kart]) G.opts.kart = o.kart;
  if ([3, 5, 10].includes(+o.laps)) G.opts.laps = +o.laps;
}

// ---------------- conexiune: releu MQTT (rezerva)
const NET_RELAYS = () => window.VMAX_MQTT_URLS || ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
const relayTopic = (code, to) => 'vmaxtitan/v2/' + code + '/' + to;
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
// ne conectam la primul releu care raspunde si ascultam pe topicurile noastre
async function netRelayStart(topics) {
  if (NET.mq && NET.mq.open) { for (const t of topics) NET.mq.sub(t); return NET.mq; }
  NET.mqTopics = topics;
  for (const url of NET_RELAYS()) {
    try {
      const gen = NET.gen;
      const mq = await mqttConnect(url, 'vmax-' + rid());
      if (gen !== NET.gen) { mq.close(); return null; }     // intre timp am iesit
      NET.mq = mq;
      mq.onmsg = netRelayMsg;
      mq.onclose = () => { if (NET.mq === mq) { NET.mq = null; netRelayRevive(); } };
      for (const t of topics) mq.sub(t);
      return mq;
    } catch (e) { /* incercam urmatorul */ }
  }
  return null;
}
// releul a cazut (ex. telefonul a stat in fundal): ne reconectam cand se poate
function netRelayRevive() {
  if (!NET.mqTopics.length || NET.mq || document.hidden || NET.reviving) return;
  NET.reviving = true;
  const gen = NET.gen;
  setTimeout(async () => {
    NET.reviving = false;
    if (gen !== NET.gen || NET.mq) return;
    const mq = await netRelayStart(NET.mqTopics);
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
    const g = NET.guests.find(x => x.conn.relay && x.conn.sid === w.f);
    if (g) { g.conn.emit('data', w.m); return; }
    const c = relayConn(w.f, 'g/' + w.f, 'h');     // prieten nou, prin releu
    netHostAddConn(c);
    setTimeout(() => c.emit('data', w.m), 0);
  } else {
    const c = NET.conn;
    if (!c || !c.relay || w.f !== 'h') return;
    if (topic.endsWith('/b') && w.x === NET.myPid) return;   // mesaj comun care nu e pentru noi
    c.emit('data', w.m);
  }
}
function netHasPeerJS() { return typeof window.Peer === 'function'; }

// ================================================================ GAZDA
function netHost() {
  netLeave();
  const gen = NET.gen;
  NET.isHost = true; NET.myName = netName(); NET.myPid = 0;
  NET.players = [{ pid: 0, name: NET.myName }];
  NET.code = String(Math.floor(10000 + Math.random() * 90000));
  netStatus('Se creează camera…');
  let p2pOk = false, relayOk = false, p2pDead = !netHasPeerJS(), relayDead = false;
  const ready = () => {
    if (gen !== NET.gen) return;
    if (p2pOk || relayOk) {
      if (!NET.roomShown) {
        NET.roomShown = true; netShowScreen('room');
        netStatus('Camera e gata. Trimite codul ' + NET.code + ' prietenilor și ține jocul deschis pe ecran până intră toți.');
      }
    } else if (p2pDead && relayDead) { netStatus('Nu am internet sau serverele de conectare nu răspund. Încearcă din nou.', true); netLeave(true); }
  };
  if (!p2pDead) {
    const peer = new window.Peer(NET_PREFIX + NET.code, netPeerOpts());
    NET.peer = peer;
    peer.on('open', () => { if (NET.peer === peer) { p2pOk = true; ready(); } });
    peer.on('connection', c => { if (NET.peer === peer) netHostAddConn(c); });
    peer.on('disconnected', () => netPeerRevive());
    peer.on('error', e => {
      if (NET.peer !== peer) return;
      if (e.type === 'unavailable-id' && !relayOk && NET.players.length === 1) { netHost(); return; }   // cod ocupat: altul
      if (e.type === 'peer-unavailable') return;
      if (!p2pOk) { p2pDead = true; ready(); }
    });
  }
  netRelayStart([relayTopic(NET.code, 'h')]).then(mq => { if (gen !== NET.gen) return; if (mq) relayOk = true; else relayDead = true; ready(); });
  clearInterval(NET.pingTimer);
  NET.pingTimer = setInterval(() => {
    if (gen !== NET.gen) return;
    const t = nowS();
    for (const g of NET.guests.slice()) {
      if (g.pid >= 0 && t - g.lastRx > 20) netHostDrop(g);               // nu mai raspunde
      else if (g.pid < 0 && t - g.born > 30) netHostDrop(g);             // nu s-a prezentat niciodata
    }
    netBroadcast({ type: 'ping', t });
  }, 1500);
}
function netHostAddConn(c) {
  const g = { conn: c, pid: -1, name: '', lastRx: nowS(), born: nowS(), rtt: 0.15 };
  NET.guests.push(g);
  c.on('open', () => {});
  c.on('data', m => { if (m && typeof m === 'object' && NET.guests.includes(g)) { g.lastRx = nowS(); netHostMsg(g, m); } });
  c.on('close', () => netHostDrop(g, true));
  c.on('error', () => { /* urmeaza 'close' */ });
}
function netHostMsg(g, m) {
  switch (m.type) {
    case 'hello': {
      if (g.pid < 0) {
        if (NET.players.length >= NET_MAX) { netSendTo(g, { type: 'full' }); setTimeout(() => netHostDrop(g), 500); return; }
        const used = new Set(NET.players.map(p => p.pid));
        let pid = 1; while (used.has(pid)) pid++;
        g.pid = pid; g.name = String(m.name || 'Pilot').slice(0, 14);
        NET.players.push({ pid, name: g.name });
        netBroadcast({ type: 'lobby', players: NET.players }, pid);
        netSyncRoom(); beep(880, 0.12);
        if (!onEl('online').classList.contains('hide')) netStatus(g.name + ' a intrat în cameră! (' + NET.players.length + ' jucători)');
        else setSub(g.name + ' a intrat în cameră', 2.5);
      }
      netSendTo(g, { type: 'welcome', pid: g.pid, players: NET.players, opts: netOptsMsg().opts, racing: G.online && G.state !== 'results' });
      break;
    }
    case 'ping': if (m.rtt > 0 && m.rtt < 5) g.rtt = +m.rtt; netSendTo(g, { type: 'pong', t: m.t }); break;
    case 's': if (g.pid >= 0 && G.online && NET.race.some(p => p.pid === g.pid)) { m.pid = g.pid; NET.latest[g.pid] = m; netOnState(g.pid, m); } break;
    case 'lap': case 'fin':
      if (g.pid < 0) return;
      m.pid = g.pid; netApplyLapFin(m); netBroadcast(m, g.pid); break;
    case 'ready': if (g.pid >= 0) { NET.ready[g.pid] = true; netHostCheckReady(); } break;
    case 'bye': netHostDrop(g); break;
  }
}
function netHostDrop(g, closed = false) {
  const i = NET.guests.indexOf(g); if (i < 0) return;
  NET.guests.splice(i, 1);
  if (!closed) { try { g.conn.close(); } catch (e) { /* ignore */ } }
  if (g.pid < 0) return;
  NET.players = NET.players.filter(p => p.pid !== g.pid);
  delete NET.ready[g.pid];
  netBroadcast({ type: 'left', pid: g.pid, players: NET.players });
  netRemoteGone(g.pid, g.name);
  netSyncRoom();
  if (!onEl('online').classList.contains('hide')) netStatus(g.name + ' a ieșit. (' + NET.players.length + ' în cameră)');
  netHostCheckReady();
}
function netHostStart() {
  const goAt = 5.4 + Math.random() * 0.9;
  const opts = netOptsMsg().opts;
  // locurile pe grila se amesteca la fiecare cursa
  const race = NET.players.map(p => ({ pid: p.pid, name: p.name }));
  for (let i = race.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [race[i], race[j]] = [race[j], race[i]]; }
  netBroadcast({ type: 'start', opts, goAt, race });
  // pornim si noi cand mesajul ajunge la ceilalti (jumatate din ping-ul obisnuit), ca semafoarele sa fie la fel
  const rtts = NET.guests.filter(g => g.pid >= 0).map(g => g.rtt).sort((a, b) => a - b);
  const mid = rtts.length ? rtts[rtts.length >> 1] : 0.1;
  setTimeout(() => netBegin(opts, goAt, race), Math.min(400, mid * 500));
}
function netHostCheckReady() {
  if (!NET.isHost || !G.online || G.state !== 'results') return;
  // asteptam doar pe cei care au fost in cursa si sunt inca in camera
  const need = NET.race.filter(p => NET.players.some(q => q.pid === p.pid));
  const n = need.filter(p => NET.ready[p.pid]).length;
  NET.readyInfo = { n, total: need.length };
  netBroadcast({ type: 'readyinfo', n, total: need.length });
  netResults();
  if (n === need.length && NET.players.length >= 2) netHostStart();
}

// ================================================================ PRIETEN (intra cu codul)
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
    if (relayStarted || gen !== NET.gen || NET.welcomed) return;
    relayStarted = true;
    netStatus('Mă conectez la camera ' + code + ' (prin server)…');
    const sid = rid();
    netRelayStart([relayTopic(code, 'g/' + sid), relayTopic(code, 'b')]).then(mq => {
      if (gen !== NET.gen || NET.welcomed) return;
      if (!mq) { netStatus('Nu mă pot conecta la internet / server. Încearcă din nou.', true); netLeave(true); return; }
      const old = NET.conn; netGuestUseConn(relayConn(sid, 'h', sid));
      if (old && !old.relay) { try { old.close(); } catch (e) { /* ignore */ } }
    });
  };
  if (netHasPeerJS() && !window.VMAX_FORCE_RELAY) {
    const peer = new window.Peer(netPeerOpts());
    NET.peer = peer;
    peer.on('open', () => {
      if (NET.peer !== peer || relayStarted) return;
      netGuestUseConn(peer.connect(NET_PREFIX + code, { reliable: true, serialization: 'json' }));
    });
    peer.on('disconnected', () => netPeerRevive());
    peer.on('error', () => { if (NET.peer === peer && !NET.welcomed) toRelay(); });
    setTimeout(toRelay, 6000);          // legatura directa nu s-a facut in 6 s: trecem pe releu
  } else toRelay();
  clearTimeout(NET.joinTimer);
  NET.joinTimer = setTimeout(() => {
    if (gen === NET.gen && !NET.welcomed) {
      netStatus('Nu găsesc camera ' + code + '. Verifică codul. Cel care a creat camera trebuie să aibă jocul deschis pe ecran (nu în fundal) și să aibă versiunea nouă (reîncarcă pagina).', true);
      netLeave(true);
    }
  }, 25000);
}
function netGuestUseConn(c) {
  NET.conn = c;
  c.on('open', () => {
    if (NET.conn !== c) return;
    NET.lastRx = nowS();
    netSendHost({ type: 'hello', name: NET.myName, v: 2 });
    clearInterval(NET.pingTimer);
    NET.pingTimer = setInterval(() => {
      if (NET.conn !== c) return;
      // pana ne primeste gazda, repetam salutul (prin releu mesajele se pot pierde)
      if (!NET.welcomed) { netSendHost({ type: 'hello', name: NET.myName, v: 2 }); return; }
      netSendHost({ type: 'ping', t: nowS(), rtt: +NET.rtt.toFixed(3) });
      if (nowS() - NET.lastRx > 20) netHostGone();   // gazda nu mai raspunde de 20 s
    }, 1500);
  });
  c.on('data', m => { if (NET.conn === c && m && typeof m === 'object') { NET.lastRx = nowS(); netGuestMsg(m); } });
  c.on('close', () => { if (NET.conn === c && NET.welcomed) netHostGone(); else if (NET.conn === c) NET.conn = null; });
  c.on('error', () => { /* urmeaza 'close' */ });
}
function netGuestMsg(m) {
  if (!NET.welcomed && !['welcome', 'full'].includes(m.type)) return;
  switch (m.type) {
    case 'welcome':
      NET.myPid = +m.pid; NET.players = m.players || []; netApplyOpts(m.opts);
      if (!NET.welcomed) {
        NET.welcomed = true; clearTimeout(NET.joinTimer); beep(880, 0.12);
        if (!G.online) netShowScreen('room');
        netStatus(m.racing ? 'Ești în cameră. Ceilalți sunt în cursă acum: intri la următoarea.' : 'Ești în cameră!');
      }
      netSyncRoom();
      break;
    case 'full': netStatus('Camera e plină (' + NET_MAX + ' jucători).', true); netLeave(true); break;
    case 'lobby': case 'left':
      NET.players = m.players || NET.players; netSyncRoom();
      if (m.type === 'left') netRemoteGone(m.pid);
      break;
    case 'opts': netApplyOpts(m.opts); netSyncRoom(); break;
    case 'start':
      if (Array.isArray(m.race) && m.race.some(p => p.pid === NET.myPid)) netBegin(m.opts, +m.goAt || 6, m.race);
      break;
    case 'S': if (G.online && Array.isArray(m.list)) for (const st of m.list) if (st.pid !== NET.myPid) netOnState(st.pid, st); break;
    case 'lap': case 'fin': if (m.pid !== NET.myPid) netApplyLapFin(m); break;
    case 'readyinfo': NET.readyInfo = { n: m.n, total: m.total }; netResults(); break;
    case 'ping': netSendHost({ type: 'pong', t: m.t }); break;
    case 'pong': { const r = nowS() - m.t; if (r >= 0 && r < 5) NET.rtt += (r - NET.rtt) * 0.3; break; }
    case 'bye': netHostGone(); break;
  }
}
// gazda a inchis camera / nu mai raspunde
function netHostGone() {
  const c = NET.conn;
  NET.conn = null; NET.welcomed = false; clearInterval(NET.pingTimer);
  if (c) { try { c.close(); } catch (e) { /* ignore */ } }
  if (G.online) {
    for (const r of G.remotes.slice()) netRemoteGone(r.pid, null, true);
    if (G.state === 'results') netResults();
    else flash('Gazda a închis camera', 'Poți termina cursa singur', 3);
    return;
  }
  if (!onEl('online').classList.contains('hide')) { netLeave(true); netShowScreen('start'); netStatus('Gazda a închis camera.', true); }
}

// ---------------- iesire: inchidem tot (keepStatus = lasam mesajul de eroare pe ecran)
function netLeave(keepStatus = false) {
  clearInterval(NET.pingTimer); clearTimeout(NET.joinTimer);
  if (NET.isHost) netBroadcast({ type: 'bye' }); else netSendHost({ type: 'bye' });   // inainte sa inchidem releul
  const { conn, peer, mq, guests } = NET;
  NET.gen++; NET.roomShown = false; NET.mqTopics = [];
  Object.assign(NET, { conn: null, peer: null, mq: null, guests: [], players: [], race: [], welcomed: false, myPid: -1, snaps: {}, offs: {}, latest: {}, ready: {}, readyInfo: null });
  setTimeout(() => {
    for (const c of [conn, ...guests.map(g => g.conn)]) { if (c) { try { c.close(); } catch (e) { /* ignore */ } } }
  }, 150);
  if (peer) setTimeout(() => { try { peer.destroy(); } catch (e) { /* ignore */ } }, 200);
  if (mq) setTimeout(() => { try { mq.close(); } catch (e) { /* ignore */ } }, 250);
  G.online = false;
  const again = $('btnAgain'); again.textContent = 'CURSĂ NOUĂ'; again.disabled = false; again.style.opacity = 1;
  if (!keepStatus && onEl('online').classList.contains('hide')) netStatus('');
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

// ================================================================ CURSA
function netBegin(opts, goAt, race) {
  netApplyOpts(opts);
  G.online = true; NET.goAt = goAt; NET.race = race;
  NET.snaps = {}; NET.offs = {}; NET.latest = {}; NET.sendAcc = 0; NET.ready = {}; NET.readyInfo = null;
  onEl('online').classList.add('hide');
  $('btnAgain').textContent = 'REVANȘĂ';
  if (G.touch) goFullscreen(true);
  initAudio(); AUD.ctx?.resume();
  startRace();
}
// locul pe grila (dupa ordinea din cursa) si karturile celorlalti; apelat din startRace
function netGrid() { return Math.max(0, NET.race.findIndex(p => p.pid === NET.myPid)); }
function netMakeRemotes(type) {
  NET.race.forEach((p, slot) => {
    if (p.pid === NET.myPid) return;
    const lk = netLook(p.pid);
    const r = new Kart({ type, isPlayer: false, remote: true, pid: p.pid, name: p.name, num: String(10 + p.pid), main: lk.main, accent: lk.accent, helmet: lk.helmet, suit: 0x1b1d22 });
    const gs = gridSlot(slot); r.place(gs.idx, gs.lat);
    G.karts.push(r); G.remotes.push(r); netAddTag(r);
  });
}
function netAddTag(k) {
  const tex = textTex(k.name, { w: 512, h: 128, font: 'bold 64px Arial', color: '#fff', stroke: '#000' });
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
  sp.scale.set(1.6, 0.4, 1); sp.position.set(-0.4, 1.6, 0); sp.renderOrder = 10;
  k.vis.group.add(sp);
}
const netLapData = k => ({ laps: k.lapTimes.map(t => +t.toFixed(3)), best: isFinite(k.best) ? +k.best.toFixed(3) : null });
function netLap(k) {
  if (!k.isPlayer) return;
  const m = { type: 'lap', pid: NET.myPid, ...netLapData(k) };
  if (NET.isHost) netBroadcast(m); else netSendHost(m);
}
function netFinish(k) {
  const m = { type: 'fin', pid: NET.myPid, ft: +k.finishTime.toFixed(3), ...netLapData(k) };
  if (NET.isHost) netBroadcast(m); else netSendHost(m);
}
function netApplyLapFin(m) {
  const r = G.remotes.find(k => k.pid === m.pid); if (!G.online || !r) return;
  r.lapTimes = (m.laps || []).map(Number); r.best = m.best == null ? Infinity : +m.best;
  if (m.type !== 'fin' || r.finished) return;
  r.finished = true; r.finishTime = +m.ft; G.finishOrder.push(r);
  if (G.state === 'results') showResults();   // a terminat dupa noi: actualizam clasamentul
  else if (G.state === 'finished') { if (G.remotes.every(k => k.finished || k.gone)) G.resultsAt = Math.min(G.resultsAt, G.time + 4); }
  else setSub(r.name + ' a terminat' + (G.opts.mode === 'race' ? ': ' + fmt(r.finishTime) : ''), 3);
}
// un jucator a iesit: ii scoatem kartul de pe pista
function netRemoteGone(pid, name, quiet = false) {
  const r = G.remotes.find(k => k.pid === pid);
  if (!G.online || !r) return;
  r.gone = true; scene.remove(r.vis.group); rsx2Forget(r.vis);
  G.karts = G.karts.filter(k => k !== r); G.remotes = G.remotes.filter(k => k !== r);
  if (G.state === 'results') { netResults(); return; }
  if (!quiet) flash((name || r.name) + ' a ieșit din joc', '', 2.5);
  if (G.state === 'finished' && G.remotes.every(k => k.finished || k.gone)) G.resultsAt = Math.min(G.resultsAt, G.time + 3);
}
function netOnState(pid, m) {
  if (!G.online) return;
  const t = +m.t; if (!isFinite(t)) return;
  // diferenta dintre ceasuri + intarzierea, pentru fiecare jucator: minimul din ultimele ~3 s
  const offs = NET.offs[pid] ||= [];
  offs.push(nowS() - t); if (offs.length > 60) offs.shift();
  const sn = NET.snaps[pid] ||= [];
  if (sn.length && t <= sn[sn.length - 1].t) return;
  sn.push(m); if (sn.length > 40) sn.shift();
}
function netMyState(p) {
  return {
    type: 's', pid: NET.myPid, t: +nowS().toFixed(3),
    x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3), h: +p.h.toFixed(4),
    vx: +p.vx.toFixed(2), vz: +p.vz.toFixed(2), vF: +(p.vF || 0).toFixed(2),
    st: +(p.inp.steer || 0).toFixed(2), b: p.boosting ? 1 : 0, lap: p.lap, sp: +p.sPos.toFixed(2),
  };
}
function netTick(dt) {
  const p = G.player;
  // 1) trimitem: prietenii catre gazda, gazda catre toti (toate pozitiile intr-un singur mesaj)
  const relay = NET.isHost ? NET.guests.some(g => g.conn.relay) : !!(NET.conn && NET.conn.relay);
  NET.sendAcc += dt;
  if (p && NET.sendAcc >= (relay ? NET_SEND_DT_RELAY : NET_SEND_DT)) {
    NET.sendAcc = 0;
    const me = netMyState(p);
    if (NET.isHost) {
      NET.latest[NET.myPid] = me;
      const list = Object.values(NET.latest); NET.latest = {};
      if (list.length) netBroadcast({ type: 'S', list });
    } else netSendHost(me);
  }
  // 2) afisam karturile celorlalti, netezite
  for (const r of G.remotes) {
    const sn = NET.snaps[r.pid], offs = NET.offs[r.pid];
    if (!sn || !sn.length || !offs || !offs.length) continue;
    const rt = nowS() - Math.min(...offs) - (relay ? 0.18 : NET_DELAY);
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
}

// ---------------- rezultate / revansa
function netResults() {
  if (!G.online || G.state !== 'results') return;
  const btn = $('btnAgain');
  const alive = NET.isHost ? NET.players.length >= 2 : !!(NET.conn && NET.welcomed);
  if (!alive) { btn.textContent = NET.isHost ? 'TOȚI CEILALȚI AU IEȘIT' : 'GAZDA A ÎNCHIS CAMERA'; btn.disabled = true; btn.style.opacity = 0.45; return; }
  btn.disabled = false; btn.style.opacity = 1;
  const ri = NET.readyInfo, cnt = ri ? ' · ' + ri.n + '/' + ri.total + ' gata' : '';
  btn.textContent = (NET.ready[NET.myPid] ? 'AȘTEPT CEILALȚI' : 'REVANȘĂ') + cnt;
}
function netRematch() {
  if (NET.ready[NET.myPid]) return;
  NET.ready[NET.myPid] = true;
  if (NET.isHost) netHostCheckReady();
  else if (NET.conn && NET.welcomed) { netSendHost({ type: 'ready' }); netResults(); }
}

// link de invitatie: ?join=12345
if (QS.has('join')) {
  const code = (QS.get('join') || '').replace(/\D/g, '').slice(0, 5);
  onEl('onCode').value = code;
  netShowScreen('start');
  netStatus(code ? 'Ai fost invitat în camera ' + code + '. Scrie-ți numele și apasă INTRĂ.' : '');
}
