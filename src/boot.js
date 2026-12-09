// pornirea jocului (ultimul fisier: toate modulele sunt deja incarcate)
fxInit();
G.booted = true;
addEventListener('resize', resize); resize();
$('loading').classList.add('hide'); window.__vmaxStarted = true;
syncMenu();
if ((QS.has('autostart') || QS.has('autopilot')) && !QS.has('online')) { startRace(); } else $('menu').classList.remove('hide');
requestAnimationFrame(frame);
