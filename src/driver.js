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
    G0[m.n] = [g, g];
  }
  return (DRV.geo = G0);
}
const DRV_TXT = { value: null };
function drvBackTex() {
  return DRV_TXT.value ||= canvasTex(512, 160, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.save(); g.translate(w / 2, h / 2); g.transform(1, 0, -0.2, 1, 0, 0); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = '900 118px "Arial Black", Arial'; g.fillText('VMAX', 0, 6); g.restore(); }, false);
}
// partea comuna: ocluzie coapta in varfuri + pozitia "de repaus", pe care se deseneaza cusaturile si materialele
// in `body`: vR = pozitia, rn = normala, gG = panta reliefului, gRo = cat se schimba rugozitatea
function drvPatch(mat, key, body) {
  return patchMat(mat, 'drv' + key, sh => {
    for (const [u, t] of [['uFab', 'fabric'], ['uGrime', 'grime'], ['uFold', 'folds'], ['uSue', 'suede'], ['uRub', 'rubber']]) sh.uniforms[u] = PHOTO[t]; sh.uniforms.uTxt = DRV_TXT; drvBackTex();
    sh.vertexShader = 'attribute float aAO; varying float vAO; varying vec3 vR, vRN; varying mat3 vN3;\n' + sh.vertexShader.replace('#include <begin_vertex>', GL_OBJ_V[1].replace('vObjP = position; vObjN = normal;', 'vAO = aAO; vR = position; vRN = normal;'));
    sh.fragmentShader = 'varying float vAO; varying vec3 vR, vRN; varying mat3 vN3; uniform sampler2D uFab, uGrime, uTxt, uFold, uSue, uRub; vec3 gG; float gRo;\n' + sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + GL_PHOTO + `
      float ln(float d, float w) { float a = fwidth(d) + 1e-6; return clamp((w - abs(d)) / a + 0.5, 0.0, 1.0); }            // linie fina, antialiasata
      float st(float d, float at) { float a = fwidth(d) + 1e-6; return clamp((d - at) / a + 0.5, 0.0, 1.0); }
      vec3 PAINT(vec3 c, vec3 p, float a) { return mix(c, p, clamp(a, 0.0, 1.0)); }
      // tighel: impunsaturi mici de-a lungul unei linii
      float stitch(float d, float along) { return ln(d, 0.0006) * step(0.35, fract(along * 260.0)); }\n`)
      .replace('#include <map_fragment>', `{ vec3 rn = normalize(vRN); float z = abs(vR.z), sg = sign(vR.z); gG = vec3(0.0); gRo = 0.0;\n${body}\n}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + gRo, 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = bumpG(normal, vN3 * gG);')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= vAO; reflectedLight.directDiffuse *= mix(1.0, vAO, 0.75); reflectedLight.indirectSpecular *= vAO * vAO; reflectedLight.directSpecular *= smoothstep(0.1, 0.8, vAO);`);
  });
}
const v3 = a => `vec3(${a.map(glf).join(', ')})`;
function drvBase() {
  return DRV.base ||= {
    // manusi: dos din material, palma si degete din piele intoarsa, protectii, tighel rosu, banda cu scai
    glove: drvPatch(new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.78 }), 'glove', `
      vec3 d = vec3(vR.xy, z) - ${v3(DRV_HD)}, AX = ${v3([Math.cos(DRV_TILT), -Math.sin(DRV_TILT), 0])}, UP = ${v3([Math.sin(DRV_TILT), Math.cos(DRV_TILT), 0])};
      float a = dot(d, AX), s = d.z, u = dot(d, UP), w = dot(d, ${v3((() => { const v = DRV_EL.map((e, i) => e - DRV_HD[i]), l = Math.hypot(...v); return v.map(q => q / l); })())}) - 0.086;
      vec3 no = vec3(rn.xy, rn.z * sg); float outw = smoothstep(0.15, 0.55, no.z + dot(no, AX) * 0.35) * step(w, -0.004);
      vec4 S = P4(uSue, vR * 7.0, rn), F = P4(uFab, vR * 8.5, rn);
      float cuff = st(w, -0.004), strap = st(w, 0.0072) * (1.0 - st(w, 0.0248));
      diffuseColor.rgb *= mix(0.55 + 0.45 * S.x, 0.45 + 0.55 * F.x, max(outw, cuff)) * mix(1.0, 1.25, outw); gG = mix(S.yzw * 0.45, F.yzw * 0.55, max(outw, cuff));
      float kn = smoothstep(0.0125, 0.0105, length(vec2(a - 0.0290, s - 0.0445))) * outw; diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.022), kn); gRo -= kn * 0.38;
      float edge = ln(length(vec2(a - 0.0290, s - 0.0445)) - 0.0135, 0.0008) * outw; diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.34, 0.010, 0.010), edge);
      float fing = ln(fract((u + 0.0205) / 0.0216) - 0.5, 0.42); diffuseColor.rgb *= mix(0.5, 1.0, fing);                                      // intre degete
      float seamA = stitch(s - 0.0335 - a * 0.10, a + u) * step(w, -0.01) * outw; diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.30, 0.012, 0.012), seamA);
      diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.013), strap); gRo += strap * 0.12; gG = mix(gG, vec3(0.0), strap * 0.6);
      float tag = strap * step(abs(u), 0.016) * outwT; diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.36, 0.010, 0.010), tag);
      diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.36, 0.010, 0.010), ln(w - 0.0535, 0.0021)); diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.25), stitch(w - 0.0062, u + s) + stitch(w - 0.0258, u + s));`.replace('outwT', 'smoothstep(0.3, 0.6, no.z)')),
    boot: drvPatch(new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.55 }), 'boot', `
      vec4 S = P4(uSue, vR * 4.0, rn); gG = S.yzw * 0.3; diffuseColor.rgb *= 0.6 + 0.4 * S.x; vec3 q = vec3(vR.xy, z) - vec3(0.485, 0.115, 0.112), dn = vec3(0.7219, -0.692, 0.0), f = vec3(0.692, 0.7219, 0.0); float so = dot(q, dn), l = dot(q, f);
      float s = st(so, 0.019); diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.17), s); gRo = s * 0.3; diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.4, 0.012, 0.012), ln(so - 0.015, 0.0014));
      float lace = step(so, -0.012) * step(z, 0.125) * step(0.098, z) * step(0.03, l) * step(l, 0.10); float lc = ln(fract(l / 0.011) - 0.5, 0.16) * lace; diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.045), lc);`),
    visor: drvPatch(new THREE.MeshPhysicalMaterial({ color: 0x050608, roughness: 0.07, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.5 }), 'visor', `
      vec4 g = P4(uGrime, vR * 2.3, rn); gRo = clamp(1.0 - g.x, 0.0, 0.5) * 0.7; diffuseColor.rgb += 0.012 * clamp(1.0 - g.x, 0.0, 1.0);`),
    // volanul: manere de cauciuc / piele intoarsa cu cusatura, placa de carbon
    grip: drvPatch(new THREE.MeshStandardMaterial({ color: 0x161617, roughness: 0.82 }), 'grip', `
      vec4 S = P4(uSue, vR * 6.0, rn); gG = S.yzw * 0.5; diffuseColor.rgb *= 0.6 + 0.4 * S.x; float side = smoothstep(0.118, 0.13, z);
      float ring = ln(z - 0.1215 + abs(vR.y) * 0.02, 0.0016) * step(abs(vR.y), 0.12) * step(0.075, abs(vR.y)); diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.36, 0.010, 0.010), ring); diffuseColor.rgb *= mix(1.25, 1.0, side); gRo -= (1.0 - side) * 0.2;`),
    plate: drvPatch(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.12 }), 'plate', `
      vec2 c = vR.zy / 0.0032; vec2 ic = floor(c); float tw = mod(ic.x + ic.y, 4.0) < 2.0 ? 1.0 : 0.0; vec2 fc = fract(c) - 0.5; float fw = clamp(1.0 - fwidth(c.x) * 0.9, 0.0, 1.0);
      float sh = tw > 0.5 ? 1.0 - fc.x * fc.x * 2.4 : 0.62 - fc.y * fc.y * 1.3; diffuseColor.rgb = vec3(mix(0.020, 0.012 + 0.020 * sh, fw)); gG = vec3(0.0, tw > 0.5 ? 0.0 : fc.y, tw > 0.5 ? fc.x : 0.0) * 0.35 * fw;
      float box = step(abs(vR.z), 0.0415) * step(abs(vR.y - 0.004), 0.024) * step(vR.x, -0.0045); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012), box); gG *= 1.0 - box; gRo += box * 0.15;`),
  };
}
function drvMats(suit, helmet) {
  const key = suit + '_' + helmet; if (DRV.mats[key]) return DRV.mats[key];
  return (DRV.mats[key] = { ...drvBase(),
    // combinezon: panza cu tesatura vizibila, cute, panouri elastice, epoleti, centura, dungi pe maneci, tighel
    suit: drvPatch(new THREE.MeshStandardMaterial({ color: suit, roughness: 0.92 }), 'suit', `
      if (dot(vViewPosition, vViewPosition) < 0.16 && vR.x < -0.05) discard;                  // in cockpit nu ne vedem propriul piept
      vec3 q = vec3(vR.xy, z), no = vec3(rn.xy, rn.z * sg);
      vec4 F = P4(uFab, vR * 4.2, rn), W = P4(uFold, vR * vec3(1.15, 1.45, 1.15), rn), W2 = P4(uFold, vR.yzx * 2.6 + 0.4, rn.yzx);
      float arm = smoothstep(0.205, 0.225, z) * step(0.44, vR.y), leg = step(-0.12, vR.x) * step(vR.y, 0.52), tor = (1.0 - arm) * (1.0 - leg);
      float calm = 1.0 - 0.65 * tor * smoothstep(0.52, 0.66, vR.y) * step(rn.x, 0.0);          // spatele e intins peste umeri
      gG = F.yzw * 0.42 + (W.yzw * 0.62 + W2.wyz * 0.22) * calm; diffuseColor.rgb *= (0.42 + 0.58 * F.x) * mix(1.0, W.x, 0.22);
      vec3 WH = vec3(0.46), RD = vec3(0.36, 0.010, 0.010), GR = vec3(0.075);
      // panouri elastice cu nervuri: sale, subrat, spatele genunchiului
      float rib = tor * step(vR.x, -0.33) * smoothstep(0.012, 0.0, abs(vR.y - 0.415) - 0.045) * step(z, 0.115) + step(0.5, arm) * smoothstep(0.045, 0.030, length(q - ${v3([-0.262, 0.545, 0.262])}));
      rib = clamp(rib, 0.0, 1.0); float rp = (vR.y + z * 0.12) * 6.2832 / 0.0095, rf = clamp(1.0 - fwidth(rp) * 0.35, 0.0, 1.0); gG.y += cos(rp) * 0.55 * rib * rf; diffuseColor.rgb *= 1.0 - rib * (0.25 + 0.2 * sin(rp) * rf);
      // platca + panouri laterale, cu paspoal alb si tighel
      float yoke = vR.y - (0.70 - 1.6 * z * z + (rn.x > 0.0 ? -0.02 : 0.0)), side = z - (0.112 + 0.10 * clamp(vR.y - 0.40, 0.0, 0.3));
      float pipe = ln(yoke, 0.0017) * tor * step(0.6, vR.y) + ln(side, 0.0017) * tor * step(vR.y, 0.70) * step(0.356, vR.y) * step(vR.x, -0.2) * step(z, 0.17);
      float panel = tor * st(side, 0.0) * step(0.356, vR.y) * step(yoke, 0.0); diffuseColor.rgb *= 1.0 + panel * 0.9;
      // dunga de pe maneca: gri cu margini albe si un fir rosu
      vec3 SH = ${v3(DRV_SH)}, EL = ${v3(DRV_EL)}, HD = ${v3(DRV_HD)}; vec3 pU = normalize(cross(EL - SH, vec3(0.0, 0.0, 1.0))), pF = normalize(cross(HD - EL, vec3(0.0, 0.0, 1.0)));
      float up = step(dot(q - EL, normalize(normalize(EL - SH) + normalize(HD - EL))), 0.0), ds = mix(dot(q - EL, pF), dot(q - EL, pU), up), ar = step(0.215, z) * step(0.15, no.z) * step(vR.y, 0.715) * step(0.47, vR.y) * step(vR.x, 0.03);
      float band = ar * (1.0 - st(abs(ds), 0.0155)); diffuseColor.rgb = PAINT(diffuseColor.rgb, GR * (0.6 + 0.4 * F.x), band); pipe += ar * ln(abs(ds) - 0.0165, 0.0013); diffuseColor.rgb = PAINT(diffuseColor.rgb, RD, ar * ln(ds, 0.0016));
      // dunga de pe picior
      vec3 HP = vec3(-0.31, 0.21, 0.095), KN = vec3(0.13, 0.43, 0.165), AN = vec3(0.475, 0.185, 0.115); vec3 qU = normalize(cross(KN - HP, vec3(0.0, 0.0, 1.0))), qF = normalize(cross(AN - KN, vec3(0.0, 0.0, 1.0)));
      float lu = step(vR.x, KN.x), dl = mix(dot(q - KN, qF), dot(q - KN, qU), lu), lr = leg * step(0.35, no.z); diffuseColor.rgb = PAINT(diffuseColor.rgb, GR * (0.6 + 0.4 * F.x), lr * (1.0 - st(abs(dl), 0.0155))); pipe += lr * ln(abs(dl) - 0.0165, 0.0013);
      diffuseColor.rgb = PAINT(diffuseColor.rgb, WH * (0.75 + 0.25 * F.x), pipe);
      diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.11), tor * (stitch(yoke - 0.0062, z + vR.x) * step(0.6, vR.y) + stitch(side - 0.0062, vR.y) * step(0.36, vR.y) * step(vR.y, 0.69)) * 0.8);
      // fermoar, centura, epoleti, guler
      float zip = step(-0.32, vR.x) * tor * step(0.36, vR.y); diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.10), zip * (stitch(vR.z - 0.0115, vR.y) + stitch(vR.z + 0.0115, vR.y)));
      float belt = (1.0 - st(abs(vR.y - 0.335), 0.0185)) * step(vR.x, -0.17) * step(z, 0.205); diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.017) * (0.5 + 0.5 * F.x), belt); gG = mix(gG, F.yzw * 0.5, belt); diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.13), belt * stitch(abs(vR.y - 0.335) - 0.0155, z + vR.x)); gRo -= 0.12 * belt;
      float ep = (1.0 - st(max(abs(vR.x + 0.392 + 0.10 * (z - 0.10)) - 0.021, abs(z - 0.143) - 0.040), 0.0)) * step(0.72, vR.y); diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.017), ep); gG = mix(gG, F.yzw * 0.5, ep); diffuseColor.rgb = PAINT(diffuseColor.rgb, RD, ep * ln(vR.x + 0.392 + 0.10 * (z - 0.10), 0.0035));
      float col = st(vR.y, 0.826) * (1.0 - arm); diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.012), col); diffuseColor.rgb = PAINT(diffuseColor.rgb, RD, ln(vR.y - 0.8285, 0.0014) * (1.0 - arm));
      vec2 tu = vec2(vR.z / 0.27 + 0.5, (vR.y - 0.56) / 0.084 + 0.5); if (rn.x < -0.25 && tu.x > 0.0 && tu.x < 1.0 && tu.y > 0.0 && tu.y < 1.0) { float a = texture2D(uTxt, tu).r; diffuseColor.rgb = mix(diffuseColor.rgb, WH * (0.6 + 0.4 * F.x), a); }`),
    helmet: drvPatch(new THREE.MeshPhysicalMaterial({ color: helmet, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.09 }), 'helmet', `
      vec3 q = vR - vec3(-0.372, 0.972, 0.0); vec4 g = P4(uGrime, vR * 1.9, rn); diffuseColor.rgb *= 0.62 * clamp(g.x, 0.35, 1.08); gRo = clamp(1.0 - g.x, 0.0, 1.0) * 0.5;
      float az = atan(abs(q.z), q.x + 0.03), yc = 0.012 - 0.0072 * az, hh = 0.047 - 0.010 * smoothstep(0.6, 1.5, az); vec2 e = vec2(abs(q.y - yc) - hh, (az - 1.38) * 0.11) + 0.02;
      float rg = (e.x > 0.0 || e.y > 0.0) ? length(max(e, 0.0)) - 0.02 : max(e.x, e.y) - 0.02;
      float sw = q.y - (-0.012 - 0.30 * (q.x + 0.02) * (q.x + 0.02) * 8.0 + 0.10 * (-q.x)), back = smoothstep(0.03, -0.02, q.x);
      diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.40, 0.010, 0.010), ln(sw + 0.030, 0.0045) * back); diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.012), ln(sw + 0.043, 0.0055) * back);
      float top = abs(q.z) - 0.016 - 0.03 * clamp(-q.x, 0.0, 0.2); float ts = step(0.06, q.y); diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.012), ts * ln(top, 0.0022)); diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.40, 0.010, 0.010), ts * ln(top - 0.0055, 0.0012));
      float blk = 1.0 - st(rg, 0.005); blk = max(blk, 1.0 - st(q.y, -0.118)); blk = max(blk, 1.0 - st(length(vec2(q.x + 0.014, q.y + 0.002)) + step(z, 0.112), 0.023));
      diffuseColor.rgb = PAINT(diffuseColor.rgb, vec3(0.010), blk); gRo += blk * 0.25;`),
  });
}
const _dv = Array.from({ length: 8 }, () => new THREE.Vector3()), _dq = new THREE.Quaternion(), _dq0 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), DRV_TILT);   // inversa inclinarii din pozitia de repaus
function makeDriver(suit, helmetColor) {
  const G0 = drvGeos(), M = drvMats(suit, helmetColor), driver = new THREE.Group(), head = new THREE.Group(), lods = [new THREE.Group()], heads = [];
  const J = [[0, 0, 0]]; for (const s of [-1, 1]) for (const j of [DRV_SH, DRV_EL, DRV_HD]) J.push([j[0], j[1], j[2] * s]);
  const bones = J.map(j => { const b = new THREE.Bone(); b.position.set(...j); driver.add(b); return b; });
  const sk = new THREE.Skeleton(bones, J.map(j => new THREE.Matrix4().makeTranslation(-j[0], -j[1], -j[2])));
  for (const l of [0]) {
    for (const [n, m] of [['suit', M.suit], ['hand', M.glove]]) { const o = new THREE.SkinnedMesh(G0[n][l], m); o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.55, 0), 1.1); o.bind(sk, new THREE.Matrix4()); lods[l].add(o); }
    lods[l].add(new THREE.Mesh(G0.boot[l], M.boot)); driver.add(lods[l]);
    const h = new THREE.Group(); h.add(new THREE.Mesh(G0.helmet[l], M.helmet), new THREE.Mesh(G0.visor[l], M.visor)); head.add(h); heads.push(h);
  }
  const pivot = new THREE.Group(); pivot.position.set(-0.385, 0.84, 0); head.position.set(0.385, -0.84, 0); pivot.add(head); driver.add(pivot);
  const d = { group: driver, helmet: helmetColor, head: pivot, bones, lods, heads, arms: [-1, 1].map((s, i) => ({ s, i, S: new THREE.Vector3(...J[1 + i * 3]), E: new THREE.Vector3(...J[2 + i * 3]), H: new THREE.Vector3(...J[3 + i * 3]) })) };
  drvLod(d, 0); return d;
}
// l = nivelul de detaliu al pilotului (0 = de aproape, 2 = departe); rezerva sculptata are unul singur
function drvLod(d, l) { if (d.lod === l || !d.pil) return; d.lod = l; for (const k of [0, 1, 2]) for (const o of d.pil.lods[k]) o.visible = k === l; }
// mainile urmeaza volanul (steerG = coloana, th = unghiul); coatele se rezolva din lungimile bratului
function drvArms(d, steerG, th) {
  if (d.pil) { pilotArms(d.pil, steerG, th, d.fp); return; }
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
