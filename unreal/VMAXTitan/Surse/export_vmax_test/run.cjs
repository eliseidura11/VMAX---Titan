const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = __dirname + '/kvr', THREE = __dirname + '/../t185/node_modules/three';
const MIME = { '.js': 'text/javascript', '.html': 'text/html', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.bin': 'application/octet-stream' };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=8000'] });
  const p = await b.newPage({ viewport: { width: 320, height: 200 } });
  p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => m.type() === 'error' && console.log('CERR', m.text().slice(0, 600)));
  await p.route('**/*', r => { const u = new URL(r.request().url()); let f;
    if (u.host === 'cdn.jsdelivr.net') f = THREE + u.pathname.replace(/^\/npm\/three@[^/]+/, ''); else if (u.host === 'vt.local') f = ROOT + (u.pathname === '/' ? '/index.html' : u.pathname); else return r.abort();
    if (!fs.existsSync(f)) return r.fulfill({ status: 404 });
    r.fulfill({ body: fs.readFileSync(f), contentType: MIME[path.extname(f)] || 'application/octet-stream' }); });
  await p.goto('http://vt.local/?test&q=high');
  await p.waitForFunction(() => window.__X, null, { timeout: 500000 });
  console.log('joc incarcat');
  const code = fs.readFileSync(__dirname + "/page.js", "utf8").replace("await import('./src/noise.js')", "await import('http://vt.local/src/noise.js')").replace("await import('./src/track.js')", "await import('http://vt.local/src/track.js')");
  const info = await p.evaluate('(' + code.slice(code.indexOf('async () =>')).trim().replace(/;$/, '') + ')()');
  const fd = fs.openSync(__dirname + '/VMAX_Test.glb', 'w');
  for (let o = 0; o < info.bytes; o += 8e6) { const s = await p.evaluate(([o]) => { const u = window.__glb.subarray(o, o + 8e6); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }, [o]); fs.writeSync(fd, Buffer.from(s, 'base64')); }
  fs.closeSync(fd);
  const { bytes, meshes, tris, materials, ...pos } = info; fs.writeFileSync(__dirname + '/test.json', JSON.stringify(pos));
  console.log({ MB: (bytes / 1e6).toFixed(1), meshes, tris, materials, lamps: pos.lamps.length, under: pos.under.length, park: pos.park.length });
  await b.close();
})();
