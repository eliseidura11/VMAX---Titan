// ============================================================ PILOTUL: om sculptat (tools/driver), cu combinezon cutat, manusi, ghete si casca integrala
// Bratele au schelet: mainile stau pe volan si se rotesc cu el, coatele se indoaie firesc.
const DRV = { geo: null, mats: {} };
const DRV_SH = [-0.385, 0.725, 0.19], DRV_EL = [-0.215, 0.545, 0.30], DRV_HD = [0.0676, 0.543, 0.152], DRV_TILT = 0.45;
function drvGeos() {
  if (DRV.geo) return DRV.geo;
  const s = atob(DRV_DATA), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  const B = u.buffer, G0 = {};
  for (const m of DRV_META) {
    const g = new THREE.BufferGeometry(), q = new Int16Array(B, m.p, m.c * 3), p = new Float32Array(m.c * 3); for (let i = 0; i < q.length; i++) p[i] = q[i] / 20000;
    const na = new Int8Array(B, m.m, m.c * 4), n = new Int8Array(m.c * 3), ao = new Uint8Array(m.c); for (let i = 0; i < m.c; i++) { n[i * 3] = na[i * 4]; n[i * 3 + 1] = na[i * 4 + 1]; n[i * 3 + 2] = na[i * 4 + 2]; ao[i] = na[i * 4 + 3] * 2; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true)); g.setAttribute('aAO', new THREE.BufferAttribute(ao, 1, true));
    if (m.s !== undefined) { const w = new Uint8Array(B, m.s, m.c * 6), si = new Uint8Array(m.c * 4), sw = new Uint8Array(m.c * 4); for (let i = 0; i < m.c; i++) for (let k = 0; k < 3; k++) { si[i * 4 + k] = w[i * 6 + k]; sw[i * 4 + k] = w[i * 6 + 3 + k]; } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true)); }
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(B, m.i, m.t), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.55, 0), 1.0);
    (G0[m.n] ||= [])[m.l] = g;
  }
  return (DRV.geo = G0);
}
const DRV_TXT = { value: null };
function drvBackTex() {
  return DRV_TXT.value ||= canvasTex(512, 160, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.save(); g.translate(w / 2, h / 2); g.transform(1, 0, -0.2, 1, 0, 0); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = '900 118px "Arial Black", Arial'; g.fillText('VMAX', 0, 6); g.restore(); }, false);
}
// partea comuna: ocluzie coapta in varfuri + pozitia "de repaus", pe care se deseneaza cusaturile si materialele
function drvPatch(mat, key, tex, body, extra = '') {
  return patchMat(mat, 'drv' + key, sh => {
    sh.uniforms.uFab = PHOTO[tex]; sh.uniforms.uGrime = PHOTO.grime; sh.uniforms.uFold = PHOTO.folds; sh.uniforms.uTxt = DRV_TXT; drvBackTex();
    sh.vertexShader = 'attribute float aAO; varying float vAO; varying vec3 vR, vRN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAO = aAO; vR = position; vRN = normal;');
    sh.fragmentShader = 'varying float vAO; varying vec3 vR, vRN; uniform sampler2D uFab, uGrime, uTxt, uFold; float gH; float gRo;\n' + sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + GL_BUMP + `
      float ln(float d, float w) { float a = fwidth(d) + 1e-6; return 1.0 - smoothstep(w - a * 0.5, w + a, abs(d)); }\n` + extra)
      .replace('#include <map_fragment>', `{ vec3 rn = normalize(vRN); float z = abs(vR.z); gH = 0.0; gRo = 0.0;\n${body}\n}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + gRo, 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = bumpN(normal, gH, 1.0);')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= vAO; reflectedLight.directDiffuse *= mix(1.0, vAO, 0.75); reflectedLight.indirectSpecular *= vAO * vAO; reflectedLight.directSpecular *= smoothstep(0.1, 0.8, vAO);`);
  });
}
function drvMats(suit, helmet) {
  const key = suit + '_' + helmet; if (DRV.mats[key]) return DRV.mats[key];
  const avgF = glf(PHOTO.fabric.value.userData.avg), avgG = glf(PHOTO.grime.value.userData.avg);
  const c0 = DRV.base ||= {
    glove: drvPatch(new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: 0.68 }), 'glove', 'fabric', `
      float f = tri1(uFab, vR * 5.0, rn) / ${avgF}; gH = f * 0.0009; diffuseColor.rgb *= 0.55 + 0.45 * f;
      float back = smoothstep(0.55, 0.75, rn.z * sign(vR.z)); vec3 hd = vec3(${DRV_HD.join(',')}); vec3 d = vec3(vR.xy, z) - hd; float w = dot(d, normalize(vec3(-0.2826, 0.002, 0.148)));
      float red = ln(w - 0.066, 0.0035) + ln(w - 0.112, 0.0022) + back * ln(d.y - 0.004, 0.0028) * step(w, 0.06) + back * ln(d.y + 0.017, 0.0028) * step(w, 0.06);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.38, 0.012, 0.012), clamp(red, 0.0, 1.0)); gRo = red * -0.1;`),
    boot: drvPatch(new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.55 }), 'boot', 'fabric', `
      float f = tri1(uFab, vR * 3.0, rn) / ${avgF}; gH = f * 0.0006; diffuseColor.rgb *= 0.7 + 0.3 * f; vec3 dn = normalize(vec3(0.7219, -0.692, 0.0)); float so = dot(vec3(vR.xy, z) - vec3(0.485, 0.115, 0.112), dn);
      float s = smoothstep(0.0185, 0.0195, so); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16), s); gRo = s * 0.3; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.4, 0.012, 0.012), ln(so - 0.015, 0.0016));`),
    visor: drvPatch(new THREE.MeshPhysicalMaterial({ color: 0x050608, roughness: 0.07, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.5 }), 'visor', 'fabric', `
      float g = tri1(uGrime, vR * 2.3, rn) / ${avgG}; gRo = clamp(1.0 - g, 0.0, 0.5) * 0.7; diffuseColor.rgb += 0.012 * clamp(1.0 - g, 0.0, 1.0);`),
  };
  return (DRV.mats[key] = { ...c0,
    suit: drvPatch(new THREE.MeshStandardMaterial({ color: suit, roughness: 0.9 }), 'suit', 'fabric', `
      float f = tri1(uFab, vR * 3.1, rn) / ${avgF}, g = tri1(uFab, vR.zxy * 0.9 + 0.3, rn.zxy) / ${avgF}; float wr = sqrt(tri1(uFold, vR * vec3(1.25, 1.5, 1.25), rn));
      gH = f * 0.0009 + wr * 0.026; diffuseColor.rgb *= (0.5 + 0.5 * f) * (0.75 + 0.25 * g) * mix(0.8, 1.15, wr);
      if (dot(vViewPosition, vViewPosition) < 0.16 && vR.x < -0.05) discard;                  // in cockpit nu ne vedem propriul piept
      float tor = 1.0 - smoothstep(0.2, 0.225, z), leg = step(vR.y, 0.5) * step(-0.15, vR.x);
      float yoke = vR.y - (0.70 - 1.6 * z * z + (rn.x > 0.0 ? -0.02 : 0.0)), side = z - (0.112 + 0.10 * clamp(vR.y - 0.40, 0.0, 0.3)), arm = vR.x + 0.385 - (0.725 - vR.y) * 0.92 - 0.004;
      float pipe = ln(yoke, 0.0021) * tor * step(0.6, vR.y) + ln(side, 0.0021) * step(vR.y, 0.70) * step(0.345, vR.y) * step(vR.x, -0.2) * step(z, 0.16);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.50), clamp(pipe, 0.0, 1.0)); gH += pipe * 0.0012;
      float seam = ln(vR.z, 0.0011) * step(0.35, vR.y) * step(vR.x, -0.40) * step(vR.y, 0.60) + ln(yoke - 0.007, 0.0008) * tor * step(0.6, vR.y); diffuseColor.rgb *= 1.0 - 0.55 * clamp(seam, 0.0, 1.0); gH -= seam * 0.0008;
      float belt = smoothstep(0.018, 0.0165, abs(vR.y - 0.335)) * step(vR.x, -0.18) * step(z, 0.2); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012), belt); gRo = -0.25 * belt;
      float col = smoothstep(0.826, 0.829, vR.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012), col); 
      vec2 tu = vec2(vR.z / 0.25 + 0.5, (vR.y - 0.545) / 0.078 + 0.5); if (rn.x < -0.25 && tu.x > 0.0 && tu.x < 1.0 && tu.y > 0.0 && tu.y < 1.0) { float a = texture2D(uTxt, tu).r; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42) * (0.7 + 0.3 * f), a); }`),
    helmet: drvPatch(new THREE.MeshPhysicalMaterial({ color: helmet, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.09 }), 'helmet', 'fabric', `
      vec3 q = vR - vec3(-0.372, 0.972, 0.0); float g = tri1(uGrime, vR * 1.9, rn) / ${avgG}; diffuseColor.rgb *= 0.62 * clamp(g, 0.35, 1.08); gRo = clamp(1.0 - g, 0.0, 1.0) * 0.5;
      float az = atan(abs(q.z), q.x + 0.03), yc = 0.012 - 0.0072 * az, hh = 0.047 - 0.010 * smoothstep(0.6, 1.5, az); vec2 e = vec2(abs(q.y - yc) - hh, (az - 1.38) * 0.11) + 0.02;
      float rg = (e.x > 0.0 || e.y > 0.0) ? length(max(e, 0.0)) - 0.02 : max(e.x, e.y) - 0.02;
      float sw = q.y - (-0.012 - 0.30 * (q.x + 0.02) * (q.x + 0.02) * 8.0 + 0.10 * (-q.x)); float back = smoothstep(0.03, -0.02, q.x);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.012, 0.012), ln(sw + 0.030, 0.0045) * back); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012), ln(sw + 0.043, 0.0055) * back);
      float blk = 1.0 - smoothstep(0.0045, 0.0055, rg); blk = max(blk, 1.0 - smoothstep(-0.1185, -0.1175, q.y)); blk = max(blk, 1.0 - smoothstep(0.0225, 0.0235, length(vec2(q.x + 0.014, q.y + 0.002)) + step(z, 0.112)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.010), blk); gRo += blk * 0.25;`),
  });
}
const _dv = Array.from({ length: 8 }, () => new THREE.Vector3()), _dq = new THREE.Quaternion(), _dq0 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), DRV_TILT);   // inversa inclinarii din pozitia de repaus
function makeDriver(suit, helmetColor) {
  const G0 = drvGeos(), M = drvMats(suit, helmetColor), driver = new THREE.Group(), head = new THREE.Group(), lods = [new THREE.Group(), new THREE.Group()], heads = [];
  const J = [[0, 0, 0]]; for (const s of [-1, 1]) for (const j of [DRV_SH, DRV_EL, DRV_HD]) J.push([j[0], j[1], j[2] * s]);
  const bones = J.map(j => { const b = new THREE.Bone(); b.position.set(...j); driver.add(b); return b; });
  const sk = new THREE.Skeleton(bones, J.map(j => new THREE.Matrix4().makeTranslation(-j[0], -j[1], -j[2])));
  for (const l of [0, 1]) {
    for (const [n, m] of [['suit', M.suit], ['hand', M.glove]]) { const o = new THREE.SkinnedMesh(G0[n][l], m); o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.55, 0), 1.1); o.bind(sk, new THREE.Matrix4()); lods[l].add(o); }
    lods[l].add(new THREE.Mesh(G0.boot[l], M.boot)); driver.add(lods[l]);
    const h = new THREE.Group(); h.add(new THREE.Mesh(G0.helmet[l], M.helmet), new THREE.Mesh(G0.visor[l], M.visor)); head.add(h); heads.push(h);
  }
  const pivot = new THREE.Group(); pivot.position.set(-0.385, 0.84, 0); head.position.set(0.385, -0.84, 0); pivot.add(head); driver.add(pivot);
  const d = { group: driver, head: pivot, bones, lods, heads, arms: [-1, 1].map((s, i) => ({ s, i, S: new THREE.Vector3(...J[1 + i * 3]), E: new THREE.Vector3(...J[2 + i * 3]), H: new THREE.Vector3(...J[3 + i * 3]) })) };
  drvLod(d, 0); return d;
}
function drvLod(d, l) { if (d.lod === l) return; d.lod = l; for (const k of [0, 1]) d.lods[k].visible = d.heads[k].visible = k === l; }
// mainile urmeaza volanul (steerG = coloana, th = unghiul); coatele se rezolva din lungimile bratului
function drvArms(d, steerG, th) {
  const [T, dir, pole, E, a, b] = _dv;
  for (const m of d.arms) {
    T.set(0, 0, 0.152 * m.s).applyAxisAngle(_kX, th).applyQuaternion(steerG.quaternion).add(steerG.position);
    const Lu = m.S.distanceTo(m.E), Lf = m.E.distanceTo(m.H); dir.subVectors(T, m.S); let D = dir.length(); dir.multiplyScalar(1 / D); const Dc = Math.min(D, (Lu + Lf) * 0.999);
    pole.subVectors(m.E, m.S); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const x = (Lu * Lu - Lf * Lf + Dc * Dc) / (2 * Dc), h = Math.sqrt(Math.max(0, Lu * Lu - x * x)); E.copy(m.S).addScaledVector(dir, x).addScaledVector(pole, h);
    const B = d.bones, o = 1 + m.i * 3;
    B[o].quaternion.setFromUnitVectors(a.subVectors(m.E, m.S).normalize(), b.subVectors(E, m.S).normalize());
    B[o + 1].position.copy(E); B[o + 1].quaternion.setFromUnitVectors(a.subVectors(m.H, m.E).normalize(), b.subVectors(T, E).normalize());
    B[o + 2].position.copy(T); B[o + 2].quaternion.copy(steerG.quaternion).multiply(_dq.setFromAxisAngle(_kX, th)).multiply(_dq0);
  }
}
