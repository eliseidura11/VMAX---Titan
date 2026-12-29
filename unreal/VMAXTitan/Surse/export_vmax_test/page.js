// ruleaza in pagina VMAX Test: scoate pista si hala intr-un GLB (cu shaderele "coapte" in texturi)
async () => {
  const { GLTFExporter } = await import('https://cdn.jsdelivr.net/npm/three@0.185.0/examples/jsm/exporters/GLTFExporter.js');
  const { GL_NOISE } = await import('./src/noise.js');
  const X = window.__X, T3 = X.THREE, { renderer, S, N, LEN, HW, DS } = X;
  const V3 = T3.Vector3, CELL = 24;
  X.T.group.updateMatrixWorld(true); X.HALL.group.updateMatrixWorld(true);

  // ---------- vopseaua de pe pista: piese separate cu margini adevarate (in textura ramane doar asfaltul)
  {
    const road = X.T.road, o = road.material.userData.opt;
    const A = "c = mix(c, pc * (1.0 - 0.6 * gRub * uW[1]), pt * mix(1.0, wear, 0.85));", B = "c = mix(c, lg.rgb / max(lg.a, 0.01) * 0.55, lg.a * mix(1.0, wear, 0.8));";
    if (!o.col.includes(A) || !o.col.includes(B)) throw new Error('shaderul asfaltului s-a schimbat');
    o.col = o.col.replace(A, '').replace(B, '');
    // fara rosturi si petice (pareau taieturi peste pista); cauciucul de pe linia de cursa, mai discret
    for (const [x, y] of [["tone *= 1.0 - 0.07 * patchL;", ''], ["tone *= 1.0 - 0.28 * joint;", 'joint = 0.0;'], ["tone *= 1.0 - 0.45 * gRub;", 'tone *= 1.0 - 0.22 * gRub;']]) {
      if (!o.col.includes(x)) throw new Error('nu gasesc in shader: ' + x); o.col = o.col.replace(x, y); }
    const aR = road.geometry.attributes.aR, NC = aR.count / (N + 1), KL = i => aR.getZ((i % N) * NC), KR = i => aR.getW((i % N) * NC);
    const sm = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
    const wrap = s => ((s % LEN) + LEN) % LEN;
    const pt = (s, d, lift) => { const u = wrap(s) / DS, i = Math.floor(u) % N, f = u - Math.floor(u), a = S[i], b = S[(i + 1) % N], m = (p, q) => p + (q - p) * f; return [m(a.x, b.x) + m(a.rx, b.rx) * d, m(a.y, b.y) + lift, m(a.z, b.z) + m(a.rz, b.rz) * d]; };
    // uzura usoara a vopselei, repetata la 2 m
    const wearC = document.createElement('canvas'); wearC.width = wearC.height = 1024;
    { const g = wearC.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 1024); let q = 7; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
      for (let k = 0; k < 900; k++) { const x = r() * 1024, y = r() * 1024, R = 8 + r() * r() * 90, gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, `rgba(90,88,84,${0.05 + r() * 0.12})`); gr.addColorStop(1, 'rgba(90,88,84,0)'); g.fillStyle = gr; g.fillRect(x - R, y - R, R * 2, R * 2); }
      for (let k = 0; k < 9000; k++) { g.fillStyle = `rgba(40,40,40,${r() * 0.25})`; g.fillRect(r() * 1024, r() * 1024, 1 + r() * 3, 1 + r() * 3); } }
    const wear = new T3.CanvasTexture(wearC); wear.colorSpace = T3.SRGBColorSpace; wear.flipY = false; wear.wrapS = wear.wrapT = T3.RepeatWrapping;
    const mk = (name, r, g, b, rough) => { const m = new T3.MeshStandardMaterial({ color: new T3.Color(r, g, b), map: wear, roughness: rough, metalness: 0 }); m.userData.opt = { key: name }; return m; };
    const mats = { alb: mk('vopsea_alb', 0.50, 0.49, 0.47, 0.5), rosu: mk('vopsea_rosu', 0.33, 0.012, 0.010, 0.45), negru: mk('vopsea_negru', 0.012, 0.012, 0.013, 0.4) };
    const bags = { alb: [[], []], rosu: [[], []], negru: [[], []] };
    // un patrulater intre s0..s1; d poate diferi la capete. Se taie la fiecare esantion, ca sa urmeze pista.
    function strip(col, s0, s1, a0, b0, a1 = a0, b1 = b0, lift = 0.006) {
      const cuts = [s0]; for (let k = Math.floor(s0 / DS + 1e-6) + 1; k * DS < s1 - 1e-6; k++) cuts.push(k * DS); cuts.push(s1);
      for (let c = 0; c + 1 < cuts.length; c++) {
        const u = cuts[c], v = cuts[c + 1], fu = (u - s0) / (s1 - s0), fv = (v - s0) / (s1 - s0), L = (p, q, f) => p + (q - p) * f;
        const q = [[u, L(a0, a1, fu)], [v, L(a0, a1, fv)], [v, L(b0, b1, fv)], [u, L(b0, b1, fu)]].map(([s, d]) => ({ p: pt(s, d, lift), uv: [s / 2, d / 2] }));
        for (const tri of [[0, 1, 2], [0, 2, 3]]) {
          let [i, j, k] = tri.map(n => q[n]);
          const ny = (j.p[2] - i.p[2]) * (k.p[0] - i.p[0]) - (j.p[0] - i.p[0]) * (k.p[2] - i.p[2]); if (ny < 0) [j, k] = [k, j];
          for (const w of [i, j, k]) { bags[col][0].push(...w.p); bags[col][1].push(...w.uv); }
        }
      }
    }
    // borduri si liniile de margine
    for (const side of [-1, 1]) for (let i = 0; i < N; i++) {
      const K = side < 0 ? KL : KR, shape = k => { const t = sm(0.08, 0.6, k); return { off: 0.30 + (0.10 - 0.30) * t, wide: 0.10 + 0.82 * t }; };
      const a = shape(K(i)), b = shape(K(i + 1)), s0 = i * DS, s1 = (i + 1) * DS, red = (K(i) + K(i + 1)) / 2 > 0.35;
      const cuts = [s0]; if (red) for (let k = Math.floor(s0 / 0.95) + 1; k * 0.95 < s1; k++) cuts.push(k * 0.95); cuts.push(s1);
      for (let c = 0; c + 1 < cuts.length; c++) {
        const u = cuts[c], v = cuts[c + 1], fu = (u - s0) / DS, fv = (v - s0) / DS, L = (p, q, f) => p + (q - p) * f;
        const col = red && ((u + v) / 2 / 1.9) % 1 >= 0.5 ? 'rosu' : 'alb', o0 = L(a.off, b.off, fu), o1 = L(a.off, b.off, fv), w0 = L(a.wide, b.wide, fu), w1 = L(a.wide, b.wide, fv);
        strip(col, u, v, side * (HW - o0), side * (HW - o0 - w0), side * (HW - o1), side * (HW - o1 - w1));
      }
    }
    // linia de sosire in carouri
    { const d0 = -(HW - 0.35), d1 = HW - 0.35;
      for (let i = 0; i < 4; i++) { const sL = -0.5 + i * 0.25;
        for (let j = Math.floor((d0 + 7) / 0.25); j * 0.25 - 7 < d1; j++) { const a = Math.max(d0, j * 0.25 - 7), b = Math.min(d1, (j + 1) * 0.25 - 7); if (b > a) strip((i + j) % 2 ? 'alb' : 'negru', LEN + sL, LEN + sL + 0.25, a, b, a, b, 0.008); } } }
    // grila de start
    for (let gi = 0; gi < 12; gi++) {
      const lane = gi % 2 === 0 ? -1.75 : 1.75, front = LEN - 1.4 - gi * 2.15;
      strip('alb', front - 0.09, front, lane - 0.85, lane + 0.85, lane - 0.85, lane + 0.85, 0.008);
      for (const q of [-1, 1]) strip('alb', front - 0.75, front - 0.09, lane + q * 0.75, lane + q * 0.85, lane + q * 0.75, lane + q * 0.85, 0.008);
    }
    const add = (P, U, m) => { const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(U, 2)); const mesh = new T3.Mesh(g, m); X.T.group.add(mesh); mesh.updateMatrixWorld(true); };
    for (const k in bags) add(bags[k][0], bags[k][1], mats[k]);
    // sigla: un dreptunghi care urmeaza pista, cu textura mare si margini decupate
    const { wordmark } = await import('./src/track.js');
    const lc = document.createElement('canvas'); lc.width = 2048; lc.height = 1024; wordmark(lc.getContext('2d'), 1024, 430, 380, '#efeeea', 'TITAN  ·  INDOOR KARTING');
    const lt = new T3.CanvasTexture(lc); lt.colorSpace = T3.SRGBColorSpace; lt.flipY = false;
    const lm = new T3.MeshStandardMaterial({ map: lt, roughness: 0.45, metalness: 0, alphaTest: 0.5 }); lm.userData.opt = { key: 'sigla' }; lm.userData.png = true;
    const P = [], U = [], NS = 10, ND = 6;
    const v = (i, j) => { const lx = i / NS, ly = j / ND; return { p: pt(5 + 4.6 * lx, (ly - 0.5) * 4.8, 0.008), uv: [ly, 1 - lx] }; };
    for (let i = 0; i < NS; i++) for (let j = 0; j < ND; j++) for (const t of [[[i, j], [i + 1, j], [i + 1, j + 1]], [[i, j], [i + 1, j + 1], [i, j + 1]]]) {
      let [a, b, c] = t.map(([x, y]) => v(x, y)); if ((b.p[2] - a.p[2]) * (c.p[0] - a.p[0]) - (b.p[0] - a.p[0]) * (c.p[2] - a.p[2]) < 0) [b, c] = [c, b];
      for (const w of [a, b, c]) { P.push(...w.p); U.push(...w.uv); }
    }
    add(P, U, lm);
  }

  // ---------- etajul: panouri de sticla in locul grilajului, cu mana curenta de aluminiu sus
  {
    const S = X.T.samples || X.S, N = S.length;
    let rails = null; X.T.group.traverse(o => { if (o.isMesh && o.material && o.material.userData && o.material.userData.opt && o.material.userData.opt.key === 'st2') rails = o; });
    if (!rails) throw new Error('nu gasesc grilajul');
    const HWg = 3.5, d0 = HWg + 0.32, G = [[], [], []], R = [[], [], []];
    const P = (i, d, y) => { const a = S[((i % N) + N) % N]; return [a.x + a.rx * d, a.y + y, a.z + a.rz * d]; };
    const quad = (bag, q0, q1, q2, q3, n) => { for (const v of [q0, q1, q2, q0, q2, q3]) { bag[0].push(...v); bag[1].push(...n); bag[2].push(0, 0); } };
    const lerp = (p, q, f) => p.map((v, k) => v + (q[k] - v) * f);
    for (let i = 735; i < 1183; i++) for (const sd of [-1, 1]) {
      const a = S[i]; if (!(a.y > 0.8)) continue;
      const d = sd * d0, n = [a.rx * sd, 0, a.rz * sd];
      const f0 = i % 5 === 0 ? 0.07 : 0, f1 = i % 5 === 4 ? 0.93 : 1;                  // rost ingust la fiecare stalp
      const bas0 = P(i, d, 0.10), bas1 = P(i + 1, d, 0.10), sus0 = P(i, d, 1.62), sus1 = P(i + 1, d, 1.62);
      quad(G, lerp(bas0, bas1, f0), lerp(bas0, bas1, f1), lerp(sus0, sus1, f1), lerp(sus0, sus1, f0), n);
      quad(R, P(i, d, 1.66), P(i + 1, d, 1.66), P(i + 1, d, 1.74), P(i, d, 1.74), n);        // mana curenta
      quad(R, P(i, d - sd * 0.05, 1.74), P(i + 1, d - sd * 0.05, 1.74), P(i + 1, d, 1.74), P(i, d, 1.74), [0, 1, 0]);
    }
    const add = (bag, m) => { const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(bag[0], 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(bag[1], 3)); g.setAttribute('uv', new T3.Float32BufferAttribute(bag[2], 2)); const mesh = new T3.Mesh(g, m); X.T.group.add(mesh); mesh.updateMatrixWorld(true); };
    const glass = new T3.MeshStandardMaterial({ color: new T3.Color(0.55, 0.68, 0.72), roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, side: T3.DoubleSide }); glass.userData.opt = { key: 'sticla' };
    add(G, glass); add(R, rails.material); rails.visible = false;
  }

  // ---------- adunam triunghiurile fiecarei plase (instantele se desfac)
  const items = [];
  const attrs = (g) => { const n = g.index ? g.toNonIndexed() : g; const a = {}; for (const k in n.attributes) { const s = n.attributes[k], d = new Float32Array(s.count * s.itemSize); for (let i = 0; i < s.count; i++) for (let c = 0; c < s.itemSize; c++) d[i * s.itemSize + c] = s.getComponent(i, c); a[k] = { d, n: s.itemSize }; } return a; };
  for (const root of [X.T.group, X.HALL.group]) root.traverse(o => {
    if (!o.isMesh || !o.geometry.attributes.position) return;
    let vis = true; for (let q = o; q; q = q.parent) vis = vis && q.visible; if (!vis) return;
    const base = attrs(o.geometry), mats = [].concat(o.material)[0];
    const n = o.isInstancedMesh ? o.count : 1, M = new T3.Matrix4(), I = new T3.Matrix4(), C = new T3.Color();
    for (let i = 0; i < n; i++) {
      M.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(i, I); M.multiply(I); }
      let col = null; if (o.isInstancedMesh && o.instanceColor) { o.getColorAt(i, C); col = C.clone(); }
      const nm = new T3.Matrix3().getNormalMatrix(M), p = base.position.d.slice(), nr = base.normal ? base.normal.d.slice() : null, v = new V3();
      for (let k = 0; k < p.length; k += 3) { v.set(p[k], p[k + 1], p[k + 2]).applyMatrix4(M); p.set([v.x, v.y, v.z], k); if (nr) { v.set(nr[k], nr[k + 1], nr[k + 2]).applyMatrix3(nm).normalize(); nr.set([v.x, v.y, v.z], k); } }
      if (M.determinant() < 0) for (let t = 0; t < p.length / 3; t += 3) for (const [arr, s] of [[p, 3], [nr, 3]]) if (arr) { const tmp = arr.slice((t + 1) * s, (t + 2) * s); arr.copyWithin((t + 1) * s, (t + 2) * s, (t + 3) * s); arr.set(tmp, (t + 2) * s); }
      items.push({ mesh: o, mat: mats, col, p, n: nr, uv: base.uv ? base.uv.d.slice() : new Float32Array(p.length / 3 * 2), extra: base, inst: o.isInstancedMesh });
    }
  });

  // ---------- coacerea unui material in spatiul UV
  const rt = (w, h) => new T3.WebGLRenderTarget(w, h, { type: T3.UnsignedByteType, depthBuffer: false });
  function render(geo, mat, w, h) {
    const t = rt(w, h), sc = new T3.Scene(), cam = new T3.OrthographicCamera(-1, 1, 1, -1, 0, 1); const m = new T3.Mesh(geo, mat); m.frustumCulled = false; sc.add(m);
    renderer.setRenderTarget(t); renderer.setClearColor(0x333333, 1); renderer.clear(); renderer.render(sc, cam);
    const px = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(t, 0, 0, w, h, px); renderer.setRenderTarget(null); t.dispose();
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; g.putImageData(im, 0, 0); return c;
  }
  const texOf = (c, srgb, jpeg = true) => { const t = new T3.CanvasTexture(c); t.flipY = false; t.colorSpace = srgb ? T3.SRGBColorSpace : T3.NoColorSpace; t.wrapS = t.wrapT = T3.RepeatWrapping; if (jpeg) t.userData.mimeType = 'image/jpeg'; return t; };
  // geometrie pentru coacere: fiecare triunghi adus in patratul 0..1 (uvBake are v=0 sus, ca in glTF)
  function bakeGeo(list) {
    const P = [], Nn = [], U = [], B = [], E = {};
    for (const it of list) {
      const nv = it.p.length / 3;
      for (let t = 0; t < nv; t += 3) {
        const ou = Math.floor(Math.min(it.bu[t * 2], it.bu[t * 2 + 2], it.bu[t * 2 + 4]) + 1e-4), mu = Math.max(it.bu[t * 2], it.bu[t * 2 + 2], it.bu[t * 2 + 4]) - ou;
        for (const sh of mu > 1.0001 ? [0, 1] : [0]) for (let k = 0; k < 3; k++) {
          const i = t + k; P.push(it.p[i * 3], it.p[i * 3 + 1], it.p[i * 3 + 2]); Nn.push(it.n[i * 3], it.n[i * 3 + 1], it.n[i * 3 + 2]);
          U.push(it.uv[i * 2] - ou - sh, it.uv[i * 2 + 1]); B.push(it.bu[i * 2] - ou - sh, it.bu[i * 2 + 1]);
          for (const a of ['aR', 'aQ', 'aT']) if (it.extra[a]) { const s = it.extra[a].n; (E[a] ||= { n: s, d: [] }).d.push(...it.extra[a].d.subarray(i * s, i * s + s)); }
        }
      }
    }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T3.Float32BufferAttribute(Nn, 3)); g.setAttribute('uvSrc', new T3.Float32BufferAttribute(U, 2)); g.setAttribute('uvBake', new T3.Float32BufferAttribute(B, 2));
    for (const a in E) g.setAttribute(a, new T3.Float32BufferAttribute(E[a].d, E[a].n)); return g;
  }
  function bakeMat(m, what, gain = 1, gloss = 1) {
    const o = m.userData.opt, map = m.map;
    return new T3.ShaderMaterial({ side: T3.DoubleSide, depthTest: false, depthWrite: false,
      uniforms: { ...X.U, ...(o.uni || {}), mapB: { value: map }, uBase: { value: m.color }, uRough: { value: m.roughness } },
      vertexShader: `attribute vec2 uvSrc, uvBake; varying vec2 vMapUv; varying vec3 wp, wn; ${o.vpars || ''}
        void main(){ vec3 transformed = position; wp = position; wn = normal; vMapUv = uvSrc; ${o.vert || ''} gl_Position = vec4(uvBake.x * 2.0 - 1.0, 1.0 - uvBake.y * 2.0, 0.0, 1.0); }`,
      fragmentShader: `uniform float uW[13]; uniform sampler2D mapB; uniform vec3 uBase; uniform float uRough; varying vec2 vMapUv; varying vec3 wp, wn; ${GL_NOISE} ${o.pars || ''}
        vec3 enc(vec3 c){ c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
        void main(){ vec4 diffuseColor = vec4(uBase, 1.0); ${map ? 'diffuseColor *= texture2D(mapB, vMapUv);' : ''} float roughnessFactor = uRough;
          { ${o.col || ''} } ${o.rough || ''}
          gl_FragColor = ${what === 'col' ? `vec4(enc(diffuseColor.rgb * ${gain.toFixed(2)}), 1.0)` : `vec4(1.0, clamp(roughnessFactor * ${gloss.toFixed(2)}, 0.12, 1.0), 0.0, 1.0)`}; }` });
  }
  const BAKE = { road: [8192, 4096, 0.75, 0.42], floor: [4096, 4096, 0.6, 0.9], wall: [2048, 512, 0.55, 1.0], bar: [2048, 1024, 0.9, 0.8] };   // [latime, inaltime, luminozitate, rugozitate]
  const keyOf = m => m.userData.opt && m.userData.opt.key;
  // UV-urile de iesire (v=0 sus). Asfaltul: 8 fasii de cate o optime din tur, una sub alta.
  const L8 = LEN / 8, W2 = HW + 0.06;
  for (const it of items) {
    const k = keyOf(it.mat), nv = it.p.length / 3;
    if (k === 'road') {
      it.bu = new Float32Array(nv * 2);
      for (let t = 0; t < nv; t += 3) {
        const ss = [0, 1, 2].map(j => it.extra.aR.d[(t + j) * 4 + 1]), strip = Math.max(0, Math.min(7, Math.floor(Math.min(...ss) / L8 + 1e-4)));
        for (let j = 0; j < 3; j++) { const d = it.extra.aR.d[(t + j) * 4]; it.bu[(t + j) * 2] = Math.min(1, (ss[j] - strip * L8) / L8); it.bu[(t + j) * 2 + 1] = (strip + 0.002 + 0.996 * (d + W2) / (2 * W2)) / 8; }
      }
    } else { it.bu = new Float32Array(it.uv); for (let i = 1; i < it.bu.length; i += 2) it.bu[i] = 1 - it.bu[i]; }
  }
  const matCache = new Map(), exportMat = [];
  function baked(m, k) {
    if (matCache.has(m.uuid)) return matCache.get(m.uuid);
    const [w, h, gain, gloss] = BAKE[k], geo = bakeGeo(items.filter(i => i.mat === m));
    const col = render(geo, bakeMat(m, 'col', gain), w, h), rm = render(geo, bakeMat(m, 'rough', 1, gloss), w / 2, h / 2);
    const out = new T3.MeshStandardMaterial({ name: 'T_' + k, map: texOf(col, true), roughness: 1, metalness: 0, side: m.side });
    out.roughnessMap = out.metalnessMap = texOf(rm, false); out.metalness = k === 'wall' ? 0 : 0;
    if (k === 'road') {
      const nm = new T3.ShaderMaterial({ depthTest: false, side: T3.DoubleSide, uniforms: { uAsfN: m.userData.opt.uni.uAsfN },
        vertexShader: 'attribute vec2 uvBake; attribute vec4 aR; varying vec3 wp, tg; varying float vD; void main(){ wp = position; vD = aR.x; gl_Position = vec4(uvBake.x * 2.0 - 1.0, 1.0 - uvBake.y * 2.0, 0.0, 1.0); }',
        fragmentShader: `uniform sampler2D uAsfN; varying vec3 wp; varying float vD; vec2 nxy(vec2 u){ return texture2D(uAsfN, u).xy * 2.0 - 1.0; }
          void main(){ vec2 q = wp.xz; mat2 R = mat2(0.819, 0.574, -0.574, 0.819); vec2 t = nxy(q * 0.58) * 0.85 + (nxy(R * q * 1.9) * R) * 0.6;
            vec2 r = normalize(vec2(dFdx(vD), dFdy(vD))); vec2 jx = dFdx(q), jy = dFdy(q); vec2 across = normalize(jx * r.x + jy * r.y); vec2 along = vec2(across.y, -across.x);
            vec3 n = normalize(vec3(dot(t, along) * 0.6, -dot(t, across) * 0.6, 1.0)); gl_FragColor = vec4(n * 0.5 + 0.5, 1.0); }` });
      out.normalMap = texOf(render(geo, nm, w, h), false);
    }
    matCache.set(m.uuid, out); return out;
  }
  function plain(it) {
    const m = it.mat, c = it.col, key = m.uuid + '|' + (c ? c.getHexString() + c.r.toFixed(1) : '');
    if (matCache.has(key)) return matCache.get(key);
    const col = m.color.clone(); if (c) col.multiply(c);
    let out;
    const tex = t => { if (!t || !t.image || t.isDataTexture || t.isRenderTargetTexture) return null; if (!m.userData.png) t.userData.mimeType = 'image/jpeg'; return t; };
    if (m.isMeshBasicMaterial) {
      const peak = Math.max(col.r, col.g, col.b, 1e-3), e = peak > 1 ? col.clone().multiplyScalar(1 / peak) : col.clone();
      out = new T3.MeshStandardMaterial({ name: 'T_lumina_' + matCache.size, color: 0x000000, emissive: e, emissiveIntensity: peak > 3 ? peak * 18 : Math.max(1, peak), emissiveMap: tex(m.map), roughness: 1, side: m.side });
    } else {
      out = new T3.MeshStandardMaterial({ name: 'T_' + (keyOf(m) || 'mat') + '_' + matCache.size, color: col, roughness: m.roughness, metalness: m.metalness, map: tex(m.map), normalMap: tex(m.normalMap), normalScale: m.normalScale && m.normalScale.clone(), emissive: m.emissive, emissiveIntensity: m.emissiveIntensity, side: m.side, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest });
    }
    matCache.set(key, out); return out;
  }
  // ---------- impartim pe materiale si pe zone, ca Unreal (Nanite, Lumen) sa lucreze bine
  const groups = new Map();
  for (const it of items) {
    const k = keyOf(it.mat), m = BAKE[k] && !it.inst && it.n ? baked(it.mat, k) : plain(it);
    const uv = m.name.startsWith('T_' + k) && BAKE[k] && !it.inst ? it.bu : it.uv, nv = it.p.length / 3;
    for (let t = 0; t < nv; t += 3) {
      const cx = (it.p[t * 3] + it.p[t * 3 + 3] + it.p[t * 3 + 6]) / 3, cz = (it.p[t * 3 + 2] + it.p[t * 3 + 5] + it.p[t * 3 + 8]) / 3;
      const gk = m.uuid + '|' + Math.floor(cx / CELL) + ',' + Math.floor(cz / CELL);
      let g = groups.get(gk); if (!g) groups.set(gk, g = { m, p: [], n: [], u: [] });
      for (let j = t; j < t + 3; j++) { g.p.push(it.p[j * 3], it.p[j * 3 + 1], it.p[j * 3 + 2]); if (it.n) g.n.push(it.n[j * 3], it.n[j * 3 + 1], it.n[j * 3 + 2]); else g.n.push(0, 1, 0); g.u.push(uv[j * 2], uv[j * 2 + 1]); }
    }
  }
  const out = new T3.Scene(); let i = 0, tris = 0;
  for (const g of groups.values()) {
    const geo = new T3.BufferGeometry(); geo.setAttribute('position', new T3.Float32BufferAttribute(g.p, 3)); geo.setAttribute('normal', new T3.Float32BufferAttribute(g.n, 3)); geo.setAttribute('uv', new T3.Float32BufferAttribute(g.u, 2));
    const { mergeVertices } = await import('https://cdn.jsdelivr.net/npm/three@0.185.0/examples/jsm/utils/BufferGeometryUtils.js');
    const mesh = new T3.Mesh(mergeVertices(geo, 1e-4), g.m); mesh.name = 'VT_' + String(i++).padStart(3, '0') + '_' + g.m.name; out.add(mesh); tris += g.p.length / 9;
  }
  const glb = await new Promise((ok, no) => new GLTFExporter().parse(out, ok, no, { binary: true, maxTextureSize: 8192 }));
  window.__glb = new Uint8Array(glb);
  const H = X.HALL;
  return { bytes: glb.byteLength, meshes: i, tris, materials: matCache.size,
    lamps: H.lamps.map(l => [+l.x.toFixed(3), +l.y.toFixed(3), +l.z.toFixed(3), +(l.v ?? 1).toFixed(2)]),
    under: H.ul.map(u => [+u.x.toFixed(3), +u.y.toFixed(3), +u.z.toFixed(3), +(u.h || 0).toFixed(3)]),
    park: H.park.map(p => [+p.x.toFixed(3), 0, +p.z.toFixed(3), +(p.h * 180 / Math.PI).toFixed(1)]) };
}
