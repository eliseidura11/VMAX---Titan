// Construieste un singur fisier HTML (three.js inclus), care merge offline,
// fara module/blob: totul ruleaza ca script clasic, ca sa porneasca in orice browser.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const here = dirname(fileURLToPath(import.meta.url));
let three = readFileSync(process.argv[2], 'utf8');
// PeerJS (jocul online 1 vs 1): node_modules/peerjs/dist/peerjs.min.js, versiunea 1.5.x
if (!process.argv[3]) throw new Error('lipseste calea catre peerjs.min.js (al doilea argument)');
const peer = readFileSync(process.argv[3], 'utf8').replace(/\n\/\/# sourceMappingURL=.*$/, '');
const m = three.match(/export\s*\{([^}]*)\};?\s*$/);
if (!m) throw new Error('nu gasesc lista de export three.js');
const obj = m[1].split(',').map(e => { const [a, b] = e.trim().split(/\s+as\s+/); return `${b || a}:${a}`; }).join(',');
three = '(function(){"use strict";' + three.slice(0, m.index) + `;window.THREE={${obj}};})();`;
// post-procesarea (bloom) vine din three/examples: o impachetam cu esbuild, cu "three" = window.THREE
const nm = join(dirname(process.argv[2]), '..', '..');
const esbuild = createRequire(join(nm, 'x.js'))('esbuild');
const addons = (await esbuild.build({
  entryPoints: [join(here, 'src', 'addons.entry.js')], bundle: true, write: false, minify: true,
  format: 'iife', globalName: 'THREE_ADDONS', nodePaths: [nm], legalComments: 'none',
  plugins: [{ name: 'three-global', setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: 'three', namespace: 'g' }));
    b.onLoad({ filter: /.*/, namespace: 'g' }, () => ({ contents: 'module.exports = window.THREE', loader: 'js' }));
  } }],
})).outputFiles[0].text;
const strip = f => readFileSync(join(here, 'src', f), 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, '');
const tex = readdirSync(join(here, 'assets', 'tex')).filter(f => f.endsWith('.jpg')).map(f => `${f.slice(0, -4)}:"data:image/jpeg;base64,${readFileSync(join(here, 'assets', 'tex', f)).toString('base64')}"`).join(',');
// texturile sunt in fisier; le decodam intai, apoi porneste jocul
const app = `var TX={${tex}};window.__IMG={};Promise.all(Object.keys(TX).map(function(k){return new Promise(function(ok){var i=new Image();i.onload=i.onerror=ok;window.__IMG[k]=i;i.src=TX[k];});})).then(function(){setTimeout(run,0);});\n` + 'function run(){"use strict";const THREE=window.THREE;\n' + strip('trackdata.js') + strip('trackgeom.js') + strip('linedata.js') + strip('physics.js') + strip('reflaps.js') + strip('light.js') + strip('photo.js') + strip('kart.js') + strip('driverdata.js') + strip('driver.js') + strip('pilot.js') + strip('main.js').replace('/*SURFACES*/', () => strip('surfaces.js')).replace('/*HALL*/', () => strip('hall.js')) + strip('ta.js') + strip('look.js') + strip('hud.js') + strip('fx.js') + strip('online.js') + strip('boot.js') + '\n}';
if (/<\/script/i.test(three + addons + peer + app)) throw new Error('</script in source');
const guard = `<script>
window.__vmaxErr = function (msg) {
  var l = document.getElementById('loading'); if (!l) return;
  l.classList.remove('hide');
  l.innerHTML = '<div style="max-width:560px;padding:20px;line-height:1.5;text-align:center"><b style="color:#e10600">Jocul nu a putut porni.</b><br>' + msg + '<br><br><span style="color:#888;font-size:14px">Deschide fișierul în Chrome, Edge sau Firefox pe calculator (dublu-clic pe fișier sau trage-l într-o fereastră de browser). Previzualizările din telefon, email sau aplicații de chat nu rulează jocuri.</span></div>';
};
window.addEventListener('error', function (e) { if (!window.__vmaxStarted) window.__vmaxErr('Eroare: ' + (e.message || e)); });
setTimeout(function () { var l = document.getElementById('loading'); if (l && !l.classList.contains('hide') && !window.__vmaxStarted) window.__vmaxErr('Browserul nu a rulat scriptul jocului.'); }, 20000);
</script>`;
// fonturile (OFL) intra in fisier, ca jocul sa arate la fel si offline
const face = (fam, pkg, w) => ['latin-ext', 'latin'].map(sub => `@font-face{font-family:"${fam}";font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${readFileSync(join(nm, '@fontsource', pkg, 'files', `${pkg}-${sub}-${w}-normal.woff2`)).toString('base64')}) format("woff2");${sub === 'latin' ? 'unicode-range:U+0000-00FF,U+0131,U+2010-2027,U+2032-203A,U+2212;' : 'unicode-range:U+0100-02BA,U+1E00-1EFF;'}}`).join('');
const fonts = face('Saira Condensed', 'saira-condensed', 600) + face('Saira Condensed', 'saira-condensed', 800) + face('Saira', 'saira', 400) + face('Saira', 'saira', 600);
const html = readFileSync(join(here, 'src', 'index.template.html'), 'utf8')
  .replace('/*FONTS*/', () => fonts)
  .replace('<!--THREE-->', () => `${guard}\n<script>${three}</script>\n<script>${addons}</script>\n<script>${peer}</script>`)
  .replace('<!--APP-->', () => `<script>\n${app}\n</script>`);
writeFileSync(join(here, 'index.html'), html);
console.log('ok', (html.length / 1024).toFixed(0) + ' KB');
