// ============================================================ grafica realista
// Calitate: 0 Scazuta (telefoane vechi) · 1 Medie (reflexii, urme, fum) · 2 Inalta (+ umbre reale, bloom)
// · 3 Ultra (+ umbre fine, rezolutie maxima). Totul e procedural: nu se descarca nimic.
const FX = { q: -1, composer: null, rp: null, bloom: null, env: null, maps: null, karts: new WeakMap(), focus: new THREE.Vector3(), hdr: [] };

// daca jocul nu tine ~50 de cadre pe secunda, coboram rezolutia treptat (controlul fluid conteaza mai mult decat claritatea)
const PERF = { s: 1, t: 0, n: 0, slow: 0 };
function fxPerf(ms) {
  if (document.hidden || ms > 400) { PERF.t = PERF.n = 0; return; }
  PERF.t += ms; PERF.n++; if (PERF.t < 1500) return;
  const avg = PERF.t / PERF.n; PERF.t = PERF.n = 0;
  if (avg > 21 && PERF.s > 0.5) { if (++PERF.slow >= 2) { PERF.s = Math.max(0.5, PERF.s * 0.85); PERF.slow = 0; resize(); } } else PERF.slow = 0;
}
function fxPixelRatio() { return fxBaseRatio() * PERF.s; }
function fxBaseRatio() {
  const q = G.opts.gfx, big = split();
  if (q <= 0) return 1;
  if (q === 1) return big ? 1 : 1.5;
  if (q === 2) return big ? 1.25 : 1.5;
  return big ? 1.5 : 2;
}

// ---------------- mediul reflectat: hala intunecata cu sirurile de lampi, banda LED rosie, bannere
function fxBuildEnv() {
  const es = new THREE.Scene();
  const B = (c, mul = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(mul), side: THREE.DoubleSide });
  const room = new THREE.Mesh(new THREE.BoxGeometry(170, 16, 120), B(0x0d0d10)); room.material.side = THREE.BackSide; room.position.y = 7; es.add(room);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(170, 120), B(0x141416)); fl.rotation.x = -Math.PI / 2; fl.position.y = -0.9; es.add(fl);
  const lamp = B(0xffffff, 7), lg = new THREE.BoxGeometry(6, 0.15, 0.5);
  for (let x = -75; x <= 75; x += 15) for (let z = -52; z <= 52; z += 14) { const m = new THREE.Mesh(lg, lamp); m.position.set(x, 13.2, z); es.add(m); }
  const red = B(0xff1010, 4);
  for (const [w, x, z, ry] of [[170, 0, -59.5, 0], [170, 0, 59.5, 0], [120, -84.5, 0, Math.PI / 2], [120, 84.5, 0, Math.PI / 2]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.25), red); m.position.set(x, 2.3, z); m.rotation.y = ry; es.add(m);
  }
  const ban = B(0x8a0000, 1.6);
  for (let k = 0; k < 4; k++) for (const z of [-59.4, 59.4]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), ban); m.position.set(-60 + k * 40, 6.5, z); es.add(m); }
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(es, 0.02, 0.1, 400);
  pm.dispose();
  es.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return rt.texture;
}

// ---------------- relief si rugozitate pentru asfalt (normal map + roughness map, procedurale)
function fxAsphaltMaps() {
  const w = 256, h = 512, H = new Float32Array(w * h), R = Math.random;
  for (let i = 0; i < H.length; i++) H[i] = R() * 0.5;                       // agregat fin
  for (let k = 0; k < 2600; k++) {                                            // pietricele
    const cx = R() * w, cy = R() * h, r = 0.8 + R() * 1.8, a = 0.6 + R() * 0.8;
    for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) {
      const d = Math.hypot(x, y) / r; if (d > 1) continue;
      const px = ((cx + x) % w + w) % w | 0, py = ((cy + y) % h + h) % h | 0;
      H[py * w + px] += a * (1 - d * d);
    }
  }
  const nc = document.createElement('canvas'); nc.width = w; nc.height = h;
  const rc = document.createElement('canvas'); rc.width = w; rc.height = h;
  const nd = nc.getContext('2d').createImageData(w, h), rd = rc.getContext('2d').createImageData(w, h);
  const at = (x, y) => H[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 1.6, dy = (at(x, y + 1) - at(x, y - 1)) * 1.6;
    const l = Math.hypot(dx, dy, 1), o = (y * w + x) * 4;
    nd.data[o] = (-dx / l * 0.5 + 0.5) * 255; nd.data[o + 1] = (dy / l * 0.5 + 0.5) * 255; nd.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; nd.data[o + 3] = 255;
    // rugozitate: asfalt mat; pe linia ideala cauciucul il lustruieste; vopseaua alba e mai neteda
    const u = x / w, line = Math.exp(-(((u - 0.5) / 0.17) ** 2)), paint = (u > 0.035 && u < 0.049) || (u > 0.951 && u < 0.965);
    let r = 0.92 - line * 0.32 - H[y * w + x] * 0.08 + (R() - 0.5) * 0.06;
    if (paint) r = 0.5;
    rd.data[o] = rd.data[o + 1] = rd.data[o + 2] = clamp(r, 0.3, 1) * 255; rd.data[o + 3] = 255;
  }
  nc.getContext('2d').putImageData(nd, 0, 0); rc.getContext('2d').putImageData(rd, 0, 0);
  const mk = c => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = MAX_ANISO; return t; };
  const normal = mk(nc); normal.repeat.set(3, 3);   // relief fin, repetat des
  return { normal, rough: mk(rc) };
}

// ---------------- urme de cauciuc pe asfalt (buffer circular de dreptunghiuri)
class Skids {
  constructor(max = 5000) {
    this.max = max; this.n = 0; this.head = 0;
    this.pos = new Float32Array(max * 6 * 3); this.col = new Float32Array(max * 6 * 4);
    const g = new THREE.BufferGeometry();
    this.pa = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.ca = new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pa); g.setAttribute('color', this.ca); g.setDrawRange(0, 0);
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; scene.add(this.mesh);
    this.dirty = false;
  }
  add(a0, a1, b0, b1, alA, alB) {
    const i = this.head, p = this.pos, c = this.col, o = i * 18, q = i * 24;
    const V = [a0, a1, b1, a0, b1, b0], A = [alA, alA, alB, alA, alB, alB];
    for (let k = 0; k < 6; k++) { p[o + k * 3] = V[k].x; p[o + k * 3 + 1] = V[k].y; p[o + k * 3 + 2] = V[k].z; c[q + k * 4] = c[q + k * 4 + 1] = c[q + k * 4 + 2] = 0.02; c[q + k * 4 + 3] = A[k]; }
    this.head = (i + 1) % this.max; this.n = Math.min(this.max, this.n + 1); this.dirty = true;
  }
  clear() { this.n = 0; this.head = 0; this.mesh.geometry.setDrawRange(0, 0); }
  flush() {
    if (!this.dirty) return; this.dirty = false;
    this.pa.needsUpdate = true; this.ca.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, this.n * 6);
  }
}

// ---------------- particule (fum, praf, scantei): puncte cu dimensiune in metri
class Particles {
  constructor(max, additive) {
    this.max = max; this.n = 0;
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3); this.life = new Float32Array(max); this.ml = new Float32Array(max);
    this.s0 = new Float32Array(max); this.s1 = new Float32Array(max); this.rgb = new Float32Array(max * 3); this.a0 = new Float32Array(max);
    this.gr = new Float32Array(max); this.dr = new Float32Array(max);
    this.cp = new Float32Array(max * 4); this.sz = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    this.pa = new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage);
    this.ca = new THREE.BufferAttribute(this.cp, 4).setUsage(THREE.DynamicDrawUsage);
    this.sa = new THREE.BufferAttribute(this.sz, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pa); g.setAttribute('pcol', this.ca); g.setAttribute('size', this.sa); g.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 500 } }, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute float size; attribute vec4 pcol; uniform float uScale; varying vec4 vC;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(size * uScale / max(0.05, -mv.z), 0.0, 256.0); vC = pcol; }`,
      fragmentShader: `varying vec4 vC;
        void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = ${additive ? 'pow(max(0.0, 1.0 - r), 1.6)' : 'smoothstep(1.0, 0.15, r) * 0.9'};
          gl_FragColor = vec4(vC.rgb, vC.a * a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 2; scene.add(this.pts);
  }
  spawn(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, grav = 0, drag = 1) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.life[i] = this.ml[i] = life;
    this.s0[i] = s0; this.s1[i] = s1; this.rgb.set([r, g, b], i * 3); this.a0[i] = a; this.gr[i] = grav; this.dr[i] = drag;
  }
  clear() { this.n = 0; this.pts.geometry.setDrawRange(0, 0); }
  update(dt) {
    let i = 0;
    while (i < this.n) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {                     // scoatem particula: o mutam pe ultima in locul ei
        const j = --this.n;
        if (i !== j) {
          for (const [arr, w] of [[this.p, 3], [this.v, 3], [this.rgb, 3]]) for (let c = 0; c < w; c++) arr[i * w + c] = arr[j * w + c];
          for (const arr of [this.life, this.ml, this.s0, this.s1, this.a0, this.gr, this.dr]) arr[i] = arr[j];
        }
        continue;
      }
      const t = 1 - this.life[i] / this.ml[i], o = i * 3, f = Math.exp(-this.dr[i] * dt);
      this.v[o] *= f; this.v[o + 1] = this.v[o + 1] * f - this.gr[i] * dt; this.v[o + 2] *= f;
      this.p[o] += this.v[o] * dt; this.p[o + 1] += this.v[o + 1] * dt; this.p[o + 2] += this.v[o + 2] * dt;
      this.cp[i * 4] = this.rgb[o]; this.cp[i * 4 + 1] = this.rgb[o + 1]; this.cp[i * 4 + 2] = this.rgb[o + 2];
      this.cp[i * 4 + 3] = this.a0[i] * (1 - t) * Math.min(1, t * 8 + 0.2);
      this.sz[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t;
      i++;
    }
    this.pts.geometry.setDrawRange(0, this.n);
    if (this.n) { this.pa.needsUpdate = this.ca.needsUpdate = this.sa.needsUpdate = true; }
  }
}

// ---------------- initializare si aplicarea calitatii
// ---------------- lumina "coapta" a halei: pete de lumina sub lampi + umbra sub podurile pistei de sus
// (se calculeaza o singura data, in culorile varfurilor; nu costa nimic in timpul jocului)
function fxBakeLight() {
  // grila cu punctele pistei, ca sa gasim repede ce e deasupra unui punct
  const C = 4, grid = new Map(), key = (x, z) => Math.floor(x / C) + ',' + Math.floor(z / C);
  for (const p of ROAD_PTS) { const k = key(p[0], p[2]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p); }
  const R = HW + 2.2;
  const cover = (x, y, z) => {           // 0 = liber, 1 = complet sub pod
    let best = 1e9;
    const gx = Math.floor(x / C), gz = Math.floor(z / C), n = Math.ceil(R / C);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const arr = grid.get((gx + i) + ',' + (gz + j)); if (!arr) continue;
      for (const p of arr) { if (p[1] < y + 1.6) continue; const d = Math.hypot(p[0] - x, p[2] - z); if (d < best) best = d; }
    }
    return 1 - clamp((best - (HW - 1.2)) / (R - (HW - 1.2)), 0, 1);
  };
  const lampAt = (x, y, z) => {          // lumina directa de la lampi (cos/d^2, adica h/d^3)
    let L = 0;
    for (const l of LAMPS) { const dx = l[0] - x, dy = l[1] - y, dz = l[2] - z, d2 = dx * dx + dy * dy + dz * dz; L += dy / (d2 * Math.sqrt(d2)); }
    return L;
  };
  // media pe pista, ca sa normalizam
  let avg = 0; for (let i = 0; i < ROAD_PTS.length; i += 7) avg += lampAt(ROAD_PTS[i][0], ROAD_PTS[i][1], ROAD_PTS[i][2]); avg /= Math.ceil(ROAD_PTS.length / 7);
  const targets = new Set([MAT.road, MAT.paint, MAT.wall, MAT.wallTop]);
  const meshes = []; const bad = new Set();
  scene.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material;
    if (targets.has(m) || o.userData.bake) { if (o.isInstancedMesh || !o.geometry.attributes.position) bad.add(m); else meshes.push(o); }
  });
  const v = new THREE.Vector3();
  for (const o of meshes) {
    if (bad.has(o.material)) continue;
    o.updateMatrixWorld(true);
    const pos = o.geometry.attributes.position, n = pos.count;
    let col = o.geometry.attributes.color;
    const had = !!col;
    if (!had) { col = new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3); o.geometry.setAttribute('color', col); }
    const cache = new Map();
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      const ck = (v.x * 4 | 0) + ',' + (v.y * 4 | 0) + ',' + (v.z * 4 | 0);
      let f = cache.get(ck);
      if (f === undefined) {
        const pool = clamp(0.8 + 0.28 * (lampAt(v.x, v.y, v.z) / avg - 1) * 2.2, 0.7, 1.12);
        f = pool * (1 - 0.6 * cover(v.x, v.y, v.z));
        cache.set(ck, f);
      }
      col.setXYZ(i, col.getX(i) * f, col.getY(i) * f, col.getZ(i) * f);
    }
    col.needsUpdate = true;
    o.material.vertexColors = true; o.material.needsUpdate = true;
  }
}

// ---------------- efect de lentila: neclaritate de viteza la margini, aberatie cromatica, nuanta, vigneta, granulatie
const FX_LENS = {
  uniforms: { tDiffuse: { value: null }, uSpeed: { value: 0 }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1280, 720) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSpeed, uTime; uniform vec2 uRes; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5; float r = length(c * vec2(uRes.x / uRes.y, 1.0));
      float bl = uSpeed * smoothstep(0.22, 0.85, r) * 0.05;          // blur radial doar spre margini
      float ca = 0.0035 * r * r;                                       // aberatie cromatica a lentilei
      vec3 col = vec3(0.0);
      for (int i = 0; i < 8; i++) {
        float t = float(i) / 7.0, s = 1.0 - bl * t;
        col.r += texture2D(tDiffuse, 0.5 + c * s * (1.0 + ca)).r;
        col.g += texture2D(tDiffuse, 0.5 + c * s).g;
        col.b += texture2D(tDiffuse, 0.5 + c * s * (1.0 - ca)).b;
      }
      col /= 8.0;
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col *= mix(vec3(0.95, 0.99, 1.05), vec3(1.05, 1.0, 0.95), smoothstep(0.02, 0.5, lum));   // umbre reci, lumini calde
      col *= mix(1.0, 0.7, smoothstep(0.42, 1.0, r));                                           // vigneta
      col += (hash(vUv * uRes + fract(uTime) * 100.0) - 0.5) * 0.02 * (col + 0.015);           // granulatie fina
      gl_FragColor = vec4(col, 1.0);
    }`,
};

function fxInit() {
  scene.add(sun.target); G.fx = FX;
  G.fxStep = dt => { for (const k of G.karts) updateKartVisual(k, dt); fxUpdate(dt); };   // pentru teste automate
  FX.skids = new Skids(G.touch ? 2500 : 5000);
  FX.smoke = new Particles(400, false);
  FX.sparks = new Particles(300, true);
  // ce arunca umbra (parapete, poduri, stalpi, poarta) si ce o primeste (aproape tot)
  const casters = new Set([MAT.wall, MAT.wallTop, MAT.bumper, MAT.post, MAT.deck, MAT.fascia, MAT.pillar, MAT.gate]);
  scene.traverse(o => {
    if (o.material && o.material.name && o.material.name.startsWith('hdr:') && !FX.hdr.some(h => h.m === o.material)) FX.hdr.push({ m: o.material, c: o.material.color.clone(), k: +o.material.name.slice(4) });
    if (!o.isMesh || o === FX.skids.mesh) return;
    if (casters.has(o.material)) o.castShadow = true;
    if (o.material && o.material.isMeshStandardMaterial) o.receiveShadow = true;
  });
  for (const m of [KLED_W, KLED_R, KLED_DOT]) if (!FX.hdr.some(h => h.m === m)) FX.hdr.push({ m, c: m.color.clone(), k: +m.name.slice(4) });
  try { fxBakeLight(); } catch (e) { console.warn('lumina coapta', e); }
  fxApply();
}

function fxApply() {
  const q = G.opts.gfx;
  if (q === FX.q) return;
  const prev = FX.q; FX.q = q;
  rsx2Load(q);   // modelul 3D al kartului, la detaliul potrivit calitatii
  // reflexii + relief pe asfalt
  if (q >= 1 && !FX.env) { FX.env = fxBuildEnv(); FX.maps = fxAsphaltMaps(); }
  scene.environment = q >= 1 ? FX.env : null;
  MAT.road.normalMap = q >= 1 ? FX.maps.normal : null; MAT.road.normalScale.set(0.4, 0.4);
  MAT.road.roughnessMap = q >= 1 ? FX.maps.rough : null; MAT.road.roughness = q >= 1 ? 1 : 0.86;
  MAT.road.envMapIntensity = 0.9;
  hemi.intensity = q >= 1 ? 1.05 : 1.5;
  // umbre reale (lampile din tavan: lumina vine aproape de sus)
  const sh = q >= 2;
  renderer.shadowMap.enabled = sh; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  sun.castShadow = sh;
  if (sh) {
    const size = q >= 3 ? 2048 : 1024, R = q >= 3 ? 30 : 26;
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    sun.shadow.mapSize.set(size, size);
    Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 70 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04; sun.shadow.radius = q >= 3 ? 4 : 3;
  }
  sun.intensity = sh ? 2.1 : 1.6;
  BLOB_MAT.opacity = sh ? 0.55 : 1;
  // post-procesare: bloom pe lampi/LED-uri, culori HDR, MSAA
  const post = q >= 2 && !!window.THREE_ADDONS && renderer.capabilities.isWebGL2;
  if (post && !FX.composer) {
    const A = window.THREE_ADDONS;
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    FX.composer = new A.EffectComposer(renderer, rt);
    FX.rp = new A.RenderPass(scene, camera); FX.composer.addPass(FX.rp);
    FX.bloom = new A.UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.55, 1.0); FX.composer.addPass(FX.bloom);
    FX.lens = new A.ShaderPass(FX_LENS); FX.composer.addPass(FX.lens);
    FX.composer.addPass(new A.OutputPass());
  } else if (!post && FX.composer) { FX.composer.dispose(); FX.composer = null; FX.gtao = null; }
  // ocluzie ambientala (umbre de contact in colturi, sub karturi, la baza parapetelor): doar pe Ultra
  if (FX.composer) {
    const wantAO = q >= 3 && !!window.THREE_ADDONS.GTAOPass;
    if (wantAO && !FX.gtao) {
      FX.gtao = new window.THREE_ADDONS.GTAOPass(scene, camera, innerWidth, innerHeight);
      FX.gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 16, distanceFallOff: 1 });
      FX.gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
      FX.gtao.blendIntensity = 1;
      FX.composer.insertPass(FX.gtao, 1);
    } else if (!wantAO && FX.gtao) { FX.composer.removePass(FX.gtao); FX.gtao.dispose(); FX.gtao = null; }
  }
  for (const h of FX.hdr) h.m.color.copy(h.c).multiplyScalar(FX.composer ? h.k : 1);
  if (prev >= 0) scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
  $('vig').classList.toggle('hide', q < 1 || !!FX.composer);   // cu post-procesare, vigneta e in efectul de lentila
}

function fxResize(w, h) {
  if (!FX.composer) return;
  FX.composer.setPixelRatio(renderer.getPixelRatio()); FX.composer.setSize(w, h);
}

function fxPoints(cam, hCss) {
  const s = hCss * renderer.getPixelRatio() / (2 * Math.tan(cam.fov * Math.PI / 360));
  FX.smoke.mat.uniforms.uScale.value = s; FX.sparks.mat.uniforms.uScale.value = s;
}

function fxRender(cam) {
  fxPoints(cam, innerHeight);
  if (FX.composer) {
    FX.rp.camera = cam; if (FX.gtao) FX.gtao.camera = cam;
    // neclaritatea de viteza creste cu viteza jucatorului (si la boost)
    const k = G.humans[0] && G.humans[0].kart, racing = G.state === 'race' || G.state === 'finished';
    const sp = k && racing && !G.paused ? clamp((Math.hypot(k.vx, k.vz) - 9) / 10, 0, 1) * (k.boosting ? 1 : 0.65) : 0;
    const u = FX.lens.uniforms; u.uSpeed.value += (sp - u.uSpeed.value) * 0.08; u.uTime.value = performance.now() / 1000;
    renderer.getDrawingBufferSize(u.uRes.value);
    FX.composer.render();
  } else renderer.render(scene, cam);
}

// ---------------- pe fiecare cadru: umbra urmareste jucatorul, kartul se inclina, urme, fum, scantei
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const SUN_DIR = new THREE.Vector3(0.28, 1, 0.18).normalize();
function fxUpdate(dt) {
  if (dt <= 0) return;
  // umbra: centrata putin in fata jucatorului (sau pe pista, in meniu)
  if (FX.q >= 2) {
    const hs = G.humans;
    if (hs.length) {
      FX.focus.set(0, 0, 0);
      for (const h of hs) { const k = h.kart; FX.focus.x += k.x + Math.cos(k.h) * 8; FX.focus.y += k.y; FX.focus.z += k.z + Math.sin(k.h) * 8; }
      FX.focus.multiplyScalar(1 / hs.length);
    } else FX.focus.set((BOUNDS.x0 + BOUNDS.x1) / 2, 0, (BOUNDS.z0 + BOUNDS.z1) / 2);
    const R = hs.length ? (FX.q >= 3 ? 30 : 26) * (hs.length > 1 ? 1.5 : 1) : 80;   // in meniu: toata pista
    const c = sun.shadow.camera;
    if (c.right !== R) { Object.assign(c, { left: -R, right: R, top: R, bottom: -R }); c.updateProjectionMatrix(); }
    const tx = 0.25;                                                 // aliniere pe texeli: umbra nu "tremura"
    FX.focus.x = Math.round(FX.focus.x / tx) * tx; FX.focus.z = Math.round(FX.focus.z / tx) * tx;
    sun.target.position.copy(FX.focus); sun.position.copy(FX.focus).addScaledVector(SUN_DIR, 35);
  }
  for (const k of G.karts) fxKart(k, dt);
  if (G.state === 'menu') return;
  if (FX.q >= 1) { FX.smoke.update(dt); FX.sparks.update(dt); }
  FX.skids.flush();
}

function fxReset() { FX.skids.clear(); FX.smoke.clear(); FX.sparks.clear(); FX.karts = new WeakMap(); }

const REAR = [[-0.586, 0.496, 0.1], [-0.586, -0.496, 0.1]], FRONT = [[0.523, 0.496, 0.065], [0.523, -0.496, 0.065]];
function fxKart(k, dt) {
  let st = FX.karts.get(k);
  if (!st) { st = { px: k.x, pz: k.z, vx: 0, vz: 0, lat: 0, lon: 0, roll: 0, pitch: 0, tr: [null, null, null, null], smoke: 0, spark: 0 }; FX.karts.set(k, st); }
  // viteza si acceleratiile reale, din miscarea vizibila (merge si pentru karturile din retea)
  let vx = (k.x - st.px) / dt, vz = (k.z - st.pz) / dt;
  if (Math.hypot(vx, vz) > 40) { vx = st.vx; vz = st.vz; }      // teleport (respawn)
  st.px = k.x; st.pz = k.z;
  const ax = (vx - st.vx) / dt, az = (vz - st.vz) / dt;
  st.vx += (vx - st.vx) * Math.min(1, dt * 20); st.vz += (vz - st.vz) * Math.min(1, dt * 20);
  const ch = Math.cos(k.h), sh = Math.sin(k.h);
  const fwd = st.vx * ch + st.vz * sh, side = -st.vx * sh + st.vz * ch, sp = Math.hypot(st.vx, st.vz);
  st.lon += (clamp(ax * ch + az * sh, -20, 20) - st.lon) * Math.min(1, dt * 6);
  st.lat += (clamp(-ax * sh + az * ch, -25, 25) - st.lat) * Math.min(1, dt * 6);
  const yawLat = fwd * (k.yawVel || 0);                          // acceleratia laterala din viraj
  const latG = Math.abs(yawLat) > 0.01 ? yawLat : st.lat;
  // ruliu si tangaj (sasiul de kart e rigid: unghiuri mici) + pilotul se apleaca in viraj
  st.roll += (clamp(-latG * 0.0045, -0.06, 0.06) - st.roll) * Math.min(1, dt * 8);
  st.pitch += (clamp(st.lon * 0.0035, -0.04, 0.04) - st.pitch) * Math.min(1, dt * 8);
  const g = k.vis.group;
  g.rotation.x = st.roll; g.rotation.z += st.pitch;
  k.vis.head.rotation.x = clamp(-latG * 0.012, -0.2, 0.2);
  if (G.state === 'menu' || k.ghostVis) return;
  // alunecare: viteza laterala; franare puternica: deceleratie mare
  const slip = Math.abs(side), brake = fwd > 4 && st.lon < -7;
  const live = (G.state === 'race' || G.state === 'finished') && sp > 2;
  g.updateMatrixWorld();
  for (let w = 0; w < 4; w++) {
    const [lx, lz, hw] = w < 2 ? REAR[w] : FRONT[w - 2];
    let inten = 0;
    if (live) {
      const sl = k.sl && !k.remote ? k.sl[[3, 2, 1, 0][w]] : -1;      // alunecarea reala a fiecarei roti
      if (sl >= 0) inten = clamp((sl - 0.9) / 3.2, 0, 1) * (w < 2 ? 0.6 : 0.4);
      else if (w < 2) inten = Math.max(clamp((slip - 1.4) / 3, 0, 1) * 0.55, brake ? 0.3 : 0, k.boosting && fwd < 6 ? 0.25 : 0);
      else inten = clamp((slip - 3.2) / 3, 0, 1) * 0.35;
    }
    if (inten > 0.02 && FX.q >= 0) {
      _a.set(lx, 0.012, lz - hw).applyMatrix4(g.matrixWorld); _b.set(lx, 0.012, lz + hw).applyMatrix4(g.matrixWorld);
      const prev = st.tr[w];
      if (prev && Math.hypot(_a.x - prev.a.x, _a.z - prev.a.z) > 0.12) {
        if (Math.hypot(_a.x - prev.a.x, _a.z - prev.a.z) < 2) FX.skids.add(prev.a, prev.b, _a, _b, prev.i, inten);
        st.tr[w] = { a: _a.clone(), b: _b.clone(), i: inten };
      } else if (!prev) st.tr[w] = { a: _a.clone(), b: _b.clone(), i: inten };
    } else st.tr[w] = null;
  }
  if (FX.q < 1) return;
  // fum fin de cauciuc cand derapeaza tare
  const smokeI = clamp(((k.sq !== undefined && !k.remote ? k.sq : slip) - 2.4) / 3.5, 0, 1);
  st.smoke += dt * smokeI * (FX.q >= 2 ? 26 : 14);
  while (st.smoke >= 1) {
    st.smoke -= 1;
    const [lx, lz] = REAR[Math.random() < 0.5 ? 0 : 1];
    _v.set(lx - 0.1, 0.12, lz).applyMatrix4(g.matrixWorld);
    FX.smoke.spawn(_v.x, _v.y, _v.z, st.vx * 0.25 + (Math.random() - 0.5), 0.4 + Math.random() * 0.5, st.vz * 0.25 + (Math.random() - 0.5),
      1.2 + Math.random() * 0.8, 0.35, 1.6 + Math.random(), 0.55, 0.55, 0.57, 0.22 * smokeI + 0.06, -0.15, 1.6);
  }
  // scantei la frecarea de parapet
  const atWall = k.remote ? Math.abs(k.d) >= HW - 0.75 && sp > 4.5 : k.wallT > 0 && sp > 3;
  const hit = k._fxImpact || 0; k._fxImpact = 0;
  if (atWall || hit > 2) {
    st.spark += dt * (atWall ? sp * 3 : 0) + (hit > 2 ? hit * 3 : 0);
    const s0 = S[k.idx], sg = Math.sign(k.d) || 1;
    while (st.spark >= 1) {
      st.spark -= 1;
      const px = k.x + s0.rx * sg * 0.7 + (Math.random() - 0.5) * 0.8 * ch, pz = k.z + s0.rz * sg * 0.7 + (Math.random() - 0.5) * 0.8 * sh;
      const sv = 0.5 + Math.random() * 0.7;
      FX.sparks.spawn(px, k.y + 0.15 + Math.random() * 0.15, pz,
        st.vx * sv - s0.rx * sg * Math.random() * 2, 1 + Math.random() * 2.2, st.vz * sv - s0.rz * sg * Math.random() * 2,
        0.18 + Math.random() * 0.3, 0.05, 0.02, 6, 2.6, 0.7, 1, 9.8, 0.8);
      if (Math.random() < 0.15) FX.smoke.spawn(px, k.y + 0.3, pz, st.vx * 0.2, 0.3, st.vz * 0.2, 0.9, 0.3, 1.2, 0.5, 0.5, 0.52, 0.12, -0.1, 1.5);
    }
  } else st.spark = 0;
}

// ---------------- camera: vibratii la viteza mare si inclinarea capului in viraje (cockpit)
function fxCamera(k, cam, cock, dt) {
  const st = FX.karts.get(k); if (!st) return;
  const sp = Math.hypot(st.vx, st.vz), t = G.time;
  if (cock) {
    const vib = Math.min(1, sp / 16) * 0.004;
    cam.position.y += Math.sin(t * 57) * vib + Math.sin(t * 91) * vib * 0.5;
    cam.rotateZ(clamp(st.roll * 0.8, -0.05, 0.05));
    cam.rotateX(clamp(st.pitch * 0.8, -0.03, 0.03));
  } else {
    cam.rotateZ(clamp(-st.roll * 0.35, -0.02, 0.02));
  }
  void dt;
}
