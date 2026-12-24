
// ============================================================ PILOTUL 3D (assets/pilot): modelul lui Elis, cu schelet de 15 oase, plus volanul RSX2
// Un singur fisier binar cu trei niveluri de detaliu, pregatit de tools/pilot/export.py. Culoarea, rugozitatea si felul materialului
// stau in varfuri, deci tot pilotul se deseneaza din trei bucati. Pana se incarca (sau din fisier local) ramane pilotul sculptat.
const P_FILL = { value: 0.5 }, P_AO = { value: 0 };                                           // lumina de umplere pe pilot si volan; mai tare in cockpit
const PILOT = { data: null, busy: false, mats: {}, tex: null };
function pilotLoad() {
  if (PILOT.data || PILOT.busy || (location.protocol === 'file:' && !window.__PILOT)) return; PILOT.busy = true;
  const src = window.__PILOT ? 'data:application/octet-stream;base64,' + window.__PILOT : 'assets/pilot/pilot.bin';
  fetch(src).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => {
    const L = new Uint32Array(b, 0, 1)[0], J = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, L))), o0 = 4 + L, D = { hub: new THREE.Vector3(...J.hub), bones: J.bones, geo: {} };
    for (const m of J.parts) {
      const g = new THREE.BufferGeometry(), c = m.c, A = (T, k, n) => new T(b, o0 + m.o[k], c * n), q = A(Int16Array, 'p', 3), p = new Float32Array(c * 3); for (let i = 0; i < q.length; i++) p[i] = q[i] / 20000;
      const uv = A(Int16Array, 'uv', 2), u = new Float32Array(c * 2); for (let i = 0; i < uv.length; i++) u[i] = uv[i] / 4096;
      const col = A(Uint8Array, 'c', 3), r = A(Uint8Array, 'r', 1), me = A(Uint8Array, 'm', 1), kd = A(Uint8Array, 'k', 1), ao = A(Uint8Array, 'ao', 1), C = new Uint8Array(c * 4), K = new Uint8Array(c * 4);
      for (let i = 0; i < c; i++) { C[i * 4] = col[i * 3]; C[i * 4 + 1] = col[i * 3 + 1]; C[i * 4 + 2] = col[i * 3 + 2]; C[i * 4 + 3] = r[i]; K[i * 4] = me[i]; K[i * 4 + 1] = kd[i] * 16; K[i * 4 + 2] = ao[i]; }
      const at = (n, a, s, z = true) => g.setAttribute(n, new THREE.BufferAttribute(a, s, z));
      at('position', p, 3, false); at('normal', A(Int8Array, 'n', 3), 3); at('uv', u, 2, false); at('aC', C, 4); at('aK', K, 4);
      if (m.o.j !== undefined) { const j = A(Uint8Array, 'j', 4), w = A(Uint8Array, 'w', 4); if (m.n === 'limbs') pilotElbows(J.bones, p, j, w); at('skinIndex', j, 4, false); at('skinWeight', w, 4); }
      g.setIndex(new THREE.BufferAttribute(m.w32 ? new Uint32Array(b, o0 + m.i, m.t) : new Uint16Array(b, o0 + m.i, m.t), 1)); g.computeBoundingSphere(); (D.geo[m.n] ||= [])[m.l] = g;
    }
    return pilotTextures().then(() => { PILOT.data = D; for (const vis of RSX2.list) pilotAttach(vis); });
  }).catch(e => { console.warn('Pilotul 3D nu s-a incarcat', e); PILOT.busy = false; });
}
// la cot, trecerea dintre brat si antebrat se face treptat, dupa planul care imparte unghiul; altfel, cu bratul intins, maneca face un prag
function pilotElbows(bones, p, j, w) {
  const V = a => new THREE.Vector3(...a);
  for (const q of ['L', 'R']) {
    const ia = bones.findIndex(b => b.n === 'Arm.' + q), jf = bones.findIndex(b => b.n === 'Forearm.' + q), E = V(bones[jf].h), n = V(bones[jf].h).sub(V(bones[ia].h)).normalize().add(V(bones[jf].t).sub(E).normalize()).normalize();
    for (let i = 0; i < p.length / 3; i++) {
      const x = p[i * 3] - E.x, y = p[i * 3 + 1] - E.y, z = p[i * 3 + 2] - E.z, d = Math.hypot(x, y, z); if (d > 0.13) continue;
      let arm = 0; for (let k = 0; k < 4; k++) if (j[i * 4 + k] === ia || j[i * 4 + k] === jf) arm += w[i * 4 + k]; if (arm < 200) continue;
      const t = x * n.x + y * n.y + z * n.z, s = lim(t / 0.105 + 0.5, 0, 1), f = Math.round(s * s * (3 - 2 * s) * 255);
      j[i * 4] = ia; j[i * 4 + 1] = jf; w[i * 4] = 255 - f; w[i * 4 + 1] = f; w[i * 4 + 2] = w[i * 4 + 3] = 0;
    }
  }
}
function pilotTextures() {
  const T = PILOT.tex = {}, one = (k, f, srgb) => new Promise((ok, no) => new THREE.TextureLoader().load(window.__PILOT_TEX ? window.__PILOT_TEX[f] : 'assets/pilot/' + f, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = MAX_ANISO; if (srgb) t.colorSpace = THREE.SRGBColorSpace; T[k] = { value: t }; ok(); }, undefined, no));
  return Promise.all([one('uTw', 'twill.jpg', 1), one('uTwN', 'twill_n.jpg'), one('uTwR', 'twill_r.jpg'), one('uWv', 'weave.png'), one('uMk', 'marks.jpg', 1), one('uMkN', 'marks_n.jpg')]);
}
// felul materialului: 0 simplu, 1 panza combinezonului, 2 tesatura tehnica, 3 sigle, 4 vopseaua castii, 5 rosu, 6 viziera, 7 carbon
function pilotMat(kind, color, ghost) {
  const key = kind + (color ?? '') + (ghost ? 'g' : ''); if (PILOT.mats[key]) return PILOT.mats[key];
  const coat = kind !== 'suit', m = coat ? new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.13, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
  if (ghost) { m.transparent = true; m.opacity = 0.32; m.depthWrite = false; m.side = THREE.FrontSide; }
  const hc = { value: new THREE.Color(color ?? 0xffffff) };
  return (PILOT.mats[key] = patchMat(m, 'pilot' + kind, sh => {
    Object.assign(sh.uniforms, PILOT.tex, { uHel: hc, uGrime: PHOTO.grime, uFill: P_FILL, uAo: P_AO });
    sh.vertexShader = 'attribute vec4 aC, aK; varying vec4 vC; varying vec3 vK; varying vec2 vU; varying vec3 vObjP, vObjN; varying mat3 vN3;\n' + sh.vertexShader.replace('#include <begin_vertex>', GL_OBJ_V[1] + '\nvC = vec4(pow(aC.rgb, vec3(2.2)), aC.a); vK = vec3(aK.x, aK.y * 15.9375, aK.z); vU = uv;');
    sh.fragmentShader = `uniform sampler2D uTw, uTwN, uTwR, uWv, uMk, uMkN, uGrime; uniform float uFill, uAo; uniform vec3 uHel; varying vec4 vC; varying vec3 vK; varying vec2 vU; varying vec3 vObjP, vObjN; varying mat3 vN3;
      vec3 gT; float gRo, gMe, gCoat, gCloth;
      ` + sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + GL_PHOTO + `
      vec3 tang(vec3 N, vec3 t) {                                         // relieful din harta, fara tangente salvate in model
        vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vU), s1 = dFdy(vU); vec3 a = cross(q1, N), b = cross(N, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
        float d = max(dot(T, T), dot(B, B)), k = d < 1e-24 ? 0.0 : inversesqrt(d); vec3 r = T * k * t.x + B * k * t.y + N * t.z; return dot(r, r) > 1e-6 ? normalize(r) : N; }
`)
      .replace('#include <map_fragment>', `{
        int k = int(vK.y + 0.5); vec2 gx = dFdx(vU), gy = dFdy(vU); vec3 c = vC.rgb; gRo = vC.a; gMe = vK.x; gT = vec3(0.0, 0.0, 1.0); gCoat = 0.0; gCloth = 0.0;
        if (k == 1) { c = textureGrad(uTw, vU, gx, gy).rgb; gRo = textureGrad(uTwR, vU, gx, gy).g; gT = textureGrad(uTwN, vU, gx, gy).xyz * 2.0 - 1.0; gCloth = 1.0; }
        else if (k == 2) { gT = textureGrad(uWv, vU, gx, gy).xyz * 2.0 - 1.0; gCloth = 0.5; }
        else if (k == 3) { c = textureGrad(uMk, vU, gx, gy).rgb; gCoat = ${coat ? '1.0' : '0.0'}; ${coat ? 'if (c.r > 0.5 && c.g > 0.5) c = uHel;' : ''} }
        else if (k == 4) { c = uHel; gCoat = 1.0; }
        else if (k == 6) { gCoat = 1.0; }
        else if (k == 7) { c = textureGrad(uMk, vU, gx, gy).rgb; gT = textureGrad(uMkN, vU, gx, gy).xyz * 2.0 - 1.0; c *= 1.6; gRo = 0.42; gCoat = 0.55; }
        c = max(c, vec3(0.0135, 0.0135, 0.0145)); if (k == 1 || k == 2) gT.xy *= 1.7;                               // nici cauciucul negru nu inghite toata lumina
        vec4 D = P4(uGrime, vObjP * 2.2, normalize(vObjN + vec3(0.0, 1e-4, 0.0))); float dirt = clamp(1.0 - D.x, 0.0, 1.0);
        c *= mix(1.0, clamp(D.x, 0.5, 1.05), gCloth > 0.0 ? 0.35 : 0.22); gRo = clamp(gRo + dirt * 0.25, 0.06, 1.0); gCoat *= 1.0 - dirt * 0.6; diffuseColor.rgb = c * ${coat ? '0.80' : '0.92'}; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRo;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMe;')
      .replace('#include <normal_fragment_maps>', `${kind === 'suit' ? 'if (uAo > 0.0) { float el = 1.0 - smoothstep(0.045, 0.11, distance(vec3(vObjP.xy, abs(vObjP.z)), vec3(-0.111, 0.51, 0.317))); if (el > 0.0) normal = normalize(mix(normal, normalize(cross(dFdx(-vViewPosition), dFdy(-vViewPosition))), el * 0.85)); }' : ''} if (gT.z < 0.9999) normal = tang(normal, normalize(gT));`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= gCoat;\n#endif')
      .replace('#include <aomap_fragment>', `{ float a = sqrt(clamp(vK.z, 0.0, 1.0)), ai = mix(${kind === 'wheel' ? '0.5' : '0.28'}, 1.0, a), ad = mix(${kind === 'wheel' ? '0.65' : '0.45'}, 1.0, smoothstep(0.05, 0.6, a)), nv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0); ad = mix(ad, 1.0, uAo); ai = mix(ai, 1.0, uAo);
        reflectedLight.directDiffuse *= ad * (1.0 + gCloth * 0.55 * pow(1.0 - nv, 3.0)); reflectedLight.indirectDiffuse *= ai * (1.0 + gCloth * 0.8 * pow(1.0 - nv, 3.0)); reflectedLight.directSpecular *= ad; reflectedLight.indirectSpecular *= ai * ai;
        // o lumina moale, de sus si din fata camerei: formele se citesc si pe negru
        if (vK.y < 3.5 || vK.y > 6.5) { vec3 L1 = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz + vec3(-0.35, 0.25, 0.55)), V1 = normalize(vViewPosition); float nl = max(dot(normal, L1), 0.0), sp = pow(max(dot(normal, normalize(L1 + V1)), 0.0), mix(60.0, 8.0, gRo));
          reflectedLight.directDiffuse += diffuseColor.rgb * uFill * ad * (0.10 + 1.05 * nl * nl); reflectedLight.directSpecular += vec3(0.075) * uFill * ad * sp * (1.15 - gRo); }
        #ifdef USE_CLEARCOAT
          clearcoatSpecularDirect *= gCoat * ad; clearcoatSpecularIndirect *= gCoat * ai;
        #endif
      }`);
  }));
}
const _pA = new THREE.Vector3(0.99982, -0.01914, 0).normalize();            // axa volanului din model
function pilotAttach(vis) {
  const D = PILOT.data, d = vis.drv; if (!D) return;
  if (!d.pil) {
    const G = D.geo, S = pilotMat('suit', undefined, vis.ghost), H = pilotMat('helmet', d.helmet, vis.ghost), bones = D.bones.map(b => { const o = new THREE.Bone(); o.position.set(...b.h); d.group.add(o); return o; }), ix = Object.fromEntries(D.bones.map((b, i) => [b.n, i]));
    const sk = new THREE.Skeleton(bones, D.bones.map(b => new THREE.Matrix4().makeTranslation(-b.h[0], -b.h[1], -b.h[2]))), lods = [[], [], []], s = S, h = H;
    d.group.add(vis.torso); for (const o of [...d.lods, ...d.heads]) o.visible = false;
    const hp = D.bones[ix.Helmet].h; d.head.position.set(...hp);
    for (const l of [0, 1, 2]) {
      for (const [n, par] of [['limbs', d.group], ['torso', vis.torso]]) { const o = new THREE.SkinnedMesh(G[n][l], s); o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 1.0); o.castShadow = !vis.ghost; o.bind(sk, new THREE.Matrix4()); par.add(o); lods[l].push(o); }
      const o = new THREE.Mesh(G.helmet[l], h); o.castShadow = !vis.ghost; d.head.add(o); lods[l].push(o);
    }
    const V = n => new THREE.Vector3(...D.bones[ix[n]].h);
    d.pil = { bones, lods, arms: ['L', 'R'].map(q => ({ S: V('Arm.' + q), E: V('Forearm.' + q), H: V('Hand.' + q), b: [ix['Arm.' + q], ix['Forearm.' + q], ix['Hand.' + q]] })) };
    d.lod = -1; drvLod(d, 1);
  }
  const c = vis.steerSrc; if (c && !c.own) pilotWheel(vis, c); kartArms(vis);
}
// volanul din model, in locul celui de rezerva: acelasi butuc, aceeasi axa pe care stau mainile pilotului
function pilotWheel(vis, c) {
  const D = PILOT.data, d = vis.drv, m = pilotMat('wheel', undefined, vis.ghost);
  c.own = true; c.steerSpin.clear(); for (const l of d.pil.lods) if (l.length > 3) l.length = 3; c.steerG.position.copy(D.hub); c.steerG.rotation.set(0, 0, 0); c.steerG.quaternion.setFromUnitVectors(_kX, _pA);
  for (const l of [0, 1, 2]) { const o = new THREE.Mesh(D.geo.wheel[l], m); o.quaternion.copy(c.steerG.quaternion).invert(); o.castShadow = !vis.ghost; c.steerSpin.add(o); d.pil.lods[l].push(o); o.visible = l === d.lod; }
}
const _pq = new THREE.Quaternion(), _pv = Array.from({ length: 7 }, () => new THREE.Vector3());
// orientarea unui os de la p la q, cu normala planului (umar S, palma H, cot E)
const _bm = new THREE.Matrix4(), _bq = new THREE.Quaternion(), _bx = new THREE.Vector3(), _by = new THREE.Vector3(), _bz = new THREE.Vector3();
function pilotBasis(p, q, S, H, E) { _bx.subVectors(q, p).normalize(); _by.subVectors(E, S); _bz.subVectors(H, S); _by.cross(_bz).normalize(); _bz.crossVectors(_bx, _by).normalize(); _by.crossVectors(_bz, _bx); return _bq.setFromRotationMatrix(_bm.makeBasis(_bx, _by, _bz)); }
// palmele raman prinse de manere si se rotesc cu volanul; coatele ies in afara, umerii stau pe loc
// fp = vederea din cockpit: umerii stau in spatele camerei, bratele vin intinse de jos, coatele cad in jos, nu in lateral
function pilotArms(P, steerG, th, fp) {
  const [T, dir, pole, E, a, b, Sh] = _pv; _pq.setFromAxisAngle(_pA, th);
  for (const m of P.arms) {
    const sg = Math.sign(m.S.z); if (fp) Sh.set(fp.S[0], fp.S[1], fp.S[2] * sg); else Sh.copy(m.S);
    T.subVectors(m.H, steerG.position).applyQuaternion(_pq).add(steerG.position);
    const Lu = m.S.distanceTo(m.E), Lf = m.E.distanceTo(m.H); dir.subVectors(T, Sh); const D = dir.length(); dir.multiplyScalar(1 / D); const Dc = Math.min(D, (Lu + Lf) * 0.995);
    if (fp) pole.set(0, -0.75, 0.65 * sg); else pole.subVectors(m.E, m.S); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const x = (Lu * Lu - Lf * Lf + Dc * Dc) / (2 * Dc), h = Math.sqrt(Math.max(0, Lu * Lu - x * x)); E.copy(Sh).addScaledVector(dir, x).addScaledVector(pole, h);
    const B = P.bones, [u, f, w] = m.b;
    // bratul si antebratul se rotesc impreuna cu planul in care se indoaie cotul, ca maneca sa nu se rasuceasca
    m.r ||= [pilotBasis(m.S, m.E, m.S, m.H, m.E).clone().invert(), pilotBasis(m.E, m.H, m.S, m.H, m.E).clone().invert()];
    B[u].position.copy(Sh); B[u].quaternion.copy(pilotBasis(Sh, E, Sh, T, E)).multiply(m.r[0]);
    B[f].position.copy(E); B[f].quaternion.copy(pilotBasis(E, T, Sh, T, E)).multiply(m.r[1]);
    B[w].position.copy(T); B[w].quaternion.copy(_pq);
  }
}
