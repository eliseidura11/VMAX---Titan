// pornirea jocului (ultimul fisier: toate modulele sunt deja incarcate)
readChallenge(); applyCls(true);
fxInit();
pilotLoad();
G.booted = true;
addEventListener('resize', resize); resize();
$('loading').classList.add('hide'); window.__vmaxStarted = true;
document.fonts?.load('800 40px "Saira Condensed"'); syncMenu();
if ((QS.has('autostart') || QS.has('autopilot')) && !QS.has('online')) { startRace(); } else $('menu').classList.remove('hide');
requestAnimationFrame(frame);
