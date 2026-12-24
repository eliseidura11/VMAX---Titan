// ============================================================ HUD
// Culorile sunt cele de la cronometraj: verde = mai rapid, galben = mai lent, mov = cel mai bun din toate.
const HUDS = { gas: 0, t: 0 };
// cifre de latime egala, ca timpul sa nu tremure
const digs = s => String(s).replace(/\d/g, '<i>$&</i>'), HQ = { cps: [...document.querySelectorAll('#cps b')], sec: [...document.querySelectorAll('#cps em')], cell: [...document.querySelectorAll('#boostBar i')], dFill: document.querySelector('#dBar i') };
const setH = (el, v) => { if (el._v !== v) { el._v = v; el.innerHTML = v; } };
const setT = (el, v) => { if (el._v !== v) { el._v = v; el.textContent = v; } };

function updateHUD(dt) {
  const p = G.player; if (!p) return;
  const st = standings(), practice = G.opts.mode === 'practice' && !G.online, bestDuel = G.online && G.opts.mode === 'practice';
  $('hud').classList.toggle('cock', G.humans[0].camMode === 2);
  const lapTxt = k => { const n = Math.max(1, k.lap + 1); return practice ? String(n) : Math.min(n, G.opts.laps) + '/' + G.opts.laps; };
  const hasB = !!p.spec.boost;
  if (split()) {
    hudT -= dt; if (hudT > 0) return; hudT = 0.06;
    for (const h of G.humans) {
      const k = h.kart, el = $('ph' + h.i);
      setT(el.querySelector('.pp'), practice ? '' : (k.finished ? 'GATA ' : '') + (st.indexOf(k) + 1) + '/' + G.karts.length);
      setT(el.querySelector('.pl'), 'Tur ' + lapTxt(k));
      el.querySelector('.ps').innerHTML = Math.round(Math.abs(k.vF || 0) * 3.6) + ' <small>km/h</small>';
      setT(el.querySelector('.pt'), k.finished ? fmt(k.finishTime) : (curLap(k) > 0 ? fmt(curLap(k)) : '0:00.000') + '  best ' + t2(k.best));
      el.querySelector('.pb div').style.width = (vmaxMode() ? 100 : hasB ? k.boost / k.spec.boost * 100 : 0) + '%';
      el.classList.toggle('on', k.boosting);
      setT(el.querySelector('.pw'), wrongWay(k) ? 'Sens greșit' : '');
    }
    return;
  }
  // ---- pe fiecare cadru: timpul, viteza, comenzile
  const cur = curLap(p), sp = TA.split && TA.splitT > 0 ? TA.split : null; if (TA.splitT > 0) TA.splitT -= dt;
  const live = $('clock'), lapEnd = sp && sp.sec === 'TUR' && G.state === 'race' && practice;
  setH($('hCur'), digs(lapEnd ? t2(sp.t) : cur > 0 ? t2(cur).replace(/^(\d)\./, '0$1.') : p.finished ? fmt(p.finishTime) : '00.000'));
  live.classList.toggle('fin', !!lapEnd);
  setT($('hSpd'), String(Math.round(Math.abs(p.vF || 0) * 3.6)));
  // boost: sase celule, cate una pentru fiecare secunda
  const bw = $('boostWrap'), vm = vmaxMode(), left = vm ? 6 : p.boost / (p.spec.boost || 1) * 6;
  bw.classList.toggle('hide', !hasB); bw.classList.toggle('on', p.boosting); $('dash').classList.toggle('on', p.boosting);
  if (hasB) {
    bw.classList.toggle('low', !vm && left < 1.5 && left > 0.02); bw.classList.toggle('out', !vm && left <= 0.02);
    setT($('hBoost'), vm ? 'nelimitat' : left <= 0.02 ? 'gata, revine la start' : p.boost.toFixed(1) + ' s');
    HQ.cell.forEach((c, i) => { c.style.transform = `scaleX(${clamp(left - i, 0, 1).toFixed(3)})`; });
  }
  $('inG').style.transform = `scaleY(${clamp(p.inp.throttle || 0, 0, 1)})`; $('inB').style.transform = `scaleY(${clamp(p.inp.brake || 0, 0, 1)})`;
  // diferenta fata de fantoma: in direct sau, la punctele de control, timpul oprit pentru o clipa
  const cmp = ghostOn() ? compareData() : null, el = $('hDelta');
  let dv = null; if (sp) dv = sp.d; else if (cmp && cur > 0.7) dv = cur - ghostTimeAt(p.sPos, cmp);
  setT(el, dv === null ? '' : dd(dv));
  el.className = dv === null ? '' : (sp && sp.pb ? 'best' : dv < 0 ? 'neg' : 'pos') + (sp ? ' pop' : '');
  $('delta').className = dv === null ? 'off' : dv < 0 ? 'neg' : 'pos'; HQ.dFill.style.transform = `scaleX(${dv === null ? 0 : clamp(dv, -1, 1)})`;   // capatul barei = o secunda
  setT($('hSplit'), !sp ? '' : sp.sec === 'TUR' ? (sp.pb ? 'Record personal' : '') : '');
  HUDS.t = G.state === 'race' ? HUDS.t + dt : 0; $('help').classList.toggle('gone', HUDS.t > 12);
  hudT -= dt; if (hudT > 0) return; hudT = 0.08;
  // ---- de ~12 ori pe secunda: restul
  const cb = [0, ...CPS, LEN], prev = p.lapsLog[p.lapsLog.length - 1], showPrev = sp && sp.sec === 'TUR' && prev && prev.s;
  HQ.cps.forEach((b, i) => { const d = TA.bars[i], on = p.lap >= 0; b.className = i < p.cpN && on ? (d == null ? 'ok' : d < 0 ? 'neg' : 'pos') : i === p.cpN && on ? 'now' : ''; if (i === p.cpN) b.style.setProperty('--p', clamp((p.sPos - cb[i]) / (cb[i + 1] - cb[i]), 0, 1) * 100 + '%'); });
  const T = p.cpT || [], cs = showPrev ? prev.s : [T[1], T[3] && T[3] - T[1], 0], bsS = [0, 1, 2].map(i => Math.min(...p.lapsLog.map(l => (l.s ? l.s[i] : Infinity))));
  HQ.sec.forEach((e, i) => { const v = p.lap >= 0 && (showPrev || p.cpN >= (i + 1) * 2) ? cs[i] : 0; setT(e, v ? v.toFixed(2) : 'S' + (i + 1)); e.className = !v ? '' : p.lapsLog.length > (showPrev ? 1 : 0) && v <= bsS[i] ? 'best' : 'on'; });
  setT($('hPos'), practice ? '' : String(st.indexOf(p) + 1)); setT($('hOf'), practice ? '' : '/' + G.karts.length);
  { const [n, m] = lapTxt(p).split('/'); setT($('hLap'), n); setT($('hLapN'), m ? '/' + m : ''); }
  const c = clsNow(), rec = getRecord(), nx = nextMedal(c, rec);
  setT($('hLast'), t2(p.lapTimes[p.lapTimes.length - 1])); setT($('hBest'), t2(p.best)); setT($('hRec'), t2(rec));
  setT($('hGoalN'), !practice ? '' : nx ? nx.name : 'Toate medaliile'); setT($('hGoal'), practice && nx ? t2(nx.t) : ''); $('goal').className = 'pl ' + (nx ? nx.id : 'titan') + (practice ? '' : ' hide');
  setT($('hGap'), practice && nx && isFinite(rec) ? `Mai ai ${(rec - nx.t).toFixed(2)} s de câștigat` : '');
  const gh = ghostOn() && G.opts.ghost && ghost.data; $('ghRow').classList.toggle('hide', !gh || ghost.src === 'Recordul tău'); if (gh) { setT($('hGhost'), ghost.src); setT($('hGhostT'), t2(ghost.data.t)); }
  if (practice) {                                                  // turnul cu tururile sesiunii
    const L = p.lapsLog.slice(-6), all = p.lapsLog, bs = [0, 1, 2].map(i => Math.min(...all.map(l => (l.s ? l.s[i] : Infinity))));
    setH($('board'), !L.length ? '' : '<div class="lp hd"><em></em><span>S1</span><span>S2</span><span>S3</span><b>Timp</b></div>' + L.map((l, i) => `<div class="lp${l.t === p.best ? ' b' : ''}"><em>${all.length - L.length + i + 1}</em>${[0, 1, 2].map(j => `<span class="${l.s && l.s[j] === bs[j] ? 'f' : ''}">${l.s ? l.s[j].toFixed(2) : '–'}</span>`).join('')}<b>${t2(l.t)}</b></div>`).reverse().join(''));
  } else {
    const lead = st[0];
    setH($('board'), st.map((k, i) => {
      let gap = '';
      if (bestDuel) gap = t2(k.best);
      else if (i > 0) {
        if (k.finished) gap = '+' + (k.finishTime - lead.finishTime).toFixed(2);
        else { const dl = (lead.progress - k.progress) / LEN; gap = dl >= 1 ? '+' + Math.floor(dl) + ' tur' : '+' + ((lead.progress - k.progress) / Math.max(8, Math.abs(k.vF || 8))).toFixed(1); }
      }
      return `<div class="r${k.isPlayer ? ' me' : ''}"><em>${i + 1}</em><i style="background:${hexCol(k.helmet ?? 0xffffff)}"></i><span>${esc(k.name)}</span><b>${gap}</b></div>`;
    }).join(''));
  }
  if (wrongWay(p) && msgTimer <= 0) showMsg('Sens greșit', 'warn');
  else if (msgTimer <= 0 && $('msg').className === 'warn') showMsg('');
}
