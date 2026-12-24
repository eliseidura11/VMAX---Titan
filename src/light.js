// ============================================================ LUMINA HALEI (calculata pe fiecare pixel)
// Tuburile LED suspendate lumineaza TOATE materialele din scena: lumina directa care scade cu distanta,
// plus reflexia fiecarui tub (dungile luminoase de pe parapete, caroserii, casti si asfalt).
// Tuburile stau intr-o grila, deci shaderul se uita doar la cele 9 din jur: costa putin, oricate ar fi.
const LG = { ox: 0, oz: 0, px: 7.5, pz: 9.5, y: 8.4, hl: 0.75, nx: 1, nz: 1, tex: null, cover: null, x0: 0, z0: 0, wx: 1, wz: 1, k: 215 };

function lampGrid(x0, x1, z0, z1, on) {
  LG.nx = Math.floor((x1 - x0) / LG.px); LG.nz = Math.floor((z1 - z0) / LG.pz);
  LG.ox = (x0 + x1) / 2 - (LG.nx - 1) * LG.px / 2; LG.oz = (z0 + z1) / 2 - (LG.nz - 1) * LG.pz / 2;
  // primul rand de texeli = parametri (calitatea), restul = cat de tare arde fiecare tub
  const d = new Float32Array(LG.nx * (LG.nz + 1) * 4), out = [];
  for (let j = 0; j < LG.nz; j++) for (let i = 0; i < LG.nx; i++) {
    const x = LG.ox + i * LG.px, z = LG.oz + j * LG.pz, v = on(x, z, i, j);
    d[((j + 1) * LG.nx + i) * 4] = v; if (v > 0) out.push([x, LG.y, z, v]);
  }
  LG.tex = new THREE.DataTexture(d, LG.nx, LG.nz + 1, THREE.RGBAFormat, THREE.FloatType);
  LG.tex.needsUpdate = true; LG.tex.clone = () => LG.tex;
  return out;
}
function lampQuality(q) { LG.tex.image.data[0] = q; LG.tex.needsUpdate = true; }

// harta de sus a halei: R = sub pod (0..1), G = umbra de contact langa parapete, B = lumina tuburilor verticale
function coverMap(x0, z0, wx, wz, roads, HW, sticks) {
  const w = 256, h = Math.round(256 * wz / wx), d = new Uint8Array(w * h * 4);
  Object.assign(LG, { x0, z0, wx, wz });
  const near = new Float32Array(w * h).fill(99), up = new Float32Array(w * h).fill(99), sx = wx / w, sz = wz / h;
  const splat = (arr, x, z, r) => {
    for (let j = Math.max(0, (z - r - z0) / sz | 0); j < Math.min(h, (z + r - z0) / sz + 1); j++) for (let i = Math.max(0, (x - r - x0) / sx | 0); i < Math.min(w, (x + r - x0) / sx + 1); i++) {
      const D = Math.hypot(x0 + (i + 0.5) * sx - x, z0 + (j + 0.5) * sz - z), o = j * w + i; if (D < arr[o]) arr[o] = D;
    }
  };
  for (const p of roads) splat(p[1] > 2.6 ? up : near, p[0], p[2], HW + 2.5);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const o = j * w + i, x = x0 + (i + 0.5) * sx, z = z0 + (j + 0.5) * sz;
    const cov = 1 - clamp((up[o] - (HW - 0.6)) / 2.0, 0, 1), e = Math.abs(near[o] - HW - 0.1);
    let l = 0; for (const s of sticks) { const q = (s[0] - x) ** 2 + (s[2] - z) ** 2; if (q < 60) l += 1.5 / (1.2 + q); }
    d[o * 4] = cov * cov * (3 - 2 * cov) * 255; d[o * 4 + 1] = near[o] > 90 ? 0 : Math.exp(-((e / 0.45) ** 2)) * 255; d[o * 4 + 2] = Math.min(1, l) * 255; d[o * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; t.clone = () => t;
  LG.cover = t;
}

// injectam lumina in shaderul standard al lui three.js (inainte sa se compileze ceva)
function lampShaders() {
  const f = v => { const s = (+v).toFixed(4); return s; };
  THREE.ShaderLib.physical.uniforms.uLampT = { value: LG.tex }; THREE.ShaderLib.physical.uniforms.uCoverT = { value: LG.cover };
  THREE.ShaderChunk.lights_physical_pars_fragment += `
#ifdef STANDARD
uniform highp sampler2D uLampT; uniform sampler2D uCoverT;
const vec2 LGO = vec2(${f(LG.ox)}, ${f(LG.oz)}); const vec2 LGP = vec2(${f(LG.px)}, ${f(LG.pz)}); const ivec2 LGN = ivec2(${LG.nx}, ${LG.nz});
// tuburile de la marginea ferestrei 3x3 se sting treptat, ca sa nu se vada trepte in lumina
float lampW(vec2 g, ivec2 c) { vec2 q = 1.0 - smoothstep(0.95, 1.5, abs(g - vec2(c))); return q.x * q.y; }
float lampOn(ivec2 c) { return (c.x < 0 || c.y < 0 || c.x >= LGN.x || c.y >= LGN.y) ? 0.0 : texelFetch(uLampT, ivec2(c.x, c.y + 1), 0).r; }
// oglindirea unui tub luminos intr-o suprafata cu rugozitatea data (punctul cel mai apropiat de raza reflectata)
float lampSpec(vec3 wp, vec3 n, vec3 v, float rough, float rings) {
  vec3 r = reflect(-v, n); float a = max(rough * rough, 0.0016), h = ${f(LG.y)} - wp.y;                          // wp.y vine deja comprimat (vezi mai jos)
  vec3 r0 = r;
  #ifndef FLAT_SHADED
    r0 = reflect(-v, normalize(vNormal) * mat3(viewMatrix) * (gl_FrontFacing ? 1.0 : -1.0));   // tubul se alege dupa suprafata neteda: altfel relieful fin ar face puricei
  #endif
  float ry = max(r0.y, 0.10); vec2 hit = wp.xz + r0.xz / ry * h; float nv = clamp(dot(n, v), 0.02, 1.0), sum = 0.0;
  vec2 gc = (hit - LGO) / LGP; ivec2 b = ivec2(floor(gc + 0.5));
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    if (rings < 0.5 && (i != 0 || j != 0)) continue;
    ivec2 c = b + ivec2(i, j); float I = lampOn(c); if (I <= 0.0) continue;
    if (rings > 0.5) I *= lampW(gc, c); else { vec2 e = 1.0 - smoothstep(0.22, 0.5, abs(gc - vec2(c))); I *= e.x * e.y; }
    vec3 L0 = vec3(LGO + vec2(c) * LGP, ${f(LG.y)}).xzy - wp; L0.x -= ${f(LG.hl)}; vec3 Ld = vec3(${f(LG.hl * 2)}, 0.0, 0.0);
    float rl = dot(r, L0), rd = r.x * Ld.x, t = clamp((rl * rd - L0.x * Ld.x) / max(Ld.x * Ld.x - rd * rd, 1e-3), 0.0, 1.0);
    vec3 L = L0 + Ld * t; vec3 cr = dot(L, r) * r - L; L += cr * clamp(0.05 / max(length(cr), 1e-4), 0.0, 1.0);
    float d2 = dot(L, L), id = inversesqrt(d2); vec3 l = L * id; float nl = dot(n, l); if (nl <= 0.0) continue;
    vec3 hv = normalize(l + v); float nh = clamp(dot(n, hv), 0.0, 1.0);
    float a2 = a * a, dd = nh * nh * (a2 - 1.0) + 1.0, D = a2 / (3.14159 * dd * dd);
    float aw = min(1.0, a + ${f(LG.hl)} * 0.5 * id), nrm = a / aw;                          // energia unui tub, nu a unui punct
    float vis = 0.5 / (nl * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(nl * nl * (1.0 - a2) + a2) + 1e-4);
    sum += min(I * D * vis * nl * nrm * max(l.y, 0.0) / d2 * ${f(LG.k * 0.62)}, 5.0);
  }
  return sum;
}
#endif
`;
  THREE.ShaderChunk.lights_fragment_end += `
#if defined( STANDARD ) && defined( RE_Direct )
{
  float lq = texelFetch(uLampT, ivec2(0), 0).r;
  vec3 wp = cameraPosition - vViewPosition * mat3(viewMatrix), wn = geometryNormal * mat3(viewMatrix), wv = geometryViewDir * mat3(viewMatrix);
  vec4 cv = texture2D(uCoverT, (wp.xz - vec2(${f(LG.x0)}, ${f(LG.z0)})) / vec2(${f(LG.wx)}, ${f(LG.wz)}));
  float low = 1.0 - smoothstep(2.4, 3.2, wp.y), under = cv.r * low, open = 1.0 - under * 0.93;
  float y0 = wp.y; wp.y *= 0.35;                 // la etaj tuburile nu ard mai tare decat la parter
  float ao = 1.0 - cv.g * 0.62 * (1.0 - smoothstep(0.0, 0.5, y0));
  vec3 lampC = vec3(0.955, 0.985, 1.0); float dif = 0.0;
  if (y0 < ${f(LG.y - 0.1)}) {
    vec2 gc = (wp.xz - LGO) / LGP; ivec2 b = ivec2(floor(gc + 0.5));
    if (lq < -0.5) dif = 0.021 * (0.25 + 0.75 * max(wn.y, 0.0));            // Scazuta: lumina uniforma, fara bucla
    else for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      ivec2 c = b + ivec2(i, j); float I = lampOn(c); if (I <= 0.0) continue;
      vec2 lp = LGO + vec2(c) * LGP; vec3 L = vec3(lp.x, ${f(LG.y)}, lp.y) - wp; float d2 = dot(L, L); vec3 l = L * inversesqrt(d2);
      dif += I * lampW(gc, c) * max(dot(wn, l), 0.0) * l.y * sqrt(l.y) / d2;
    }
    dif *= ${f(LG.k)}; dif = dif * 1.65 / (1.0 + 0.17 * dif) * open;     // ochiul (si camera) comprima petele foarte luminoase
    float F = material.specularF90; vec3 fr = material.specularColor + (vec3(F) - material.specularColor) * pow(1.0 - clamp(dot(wn, wv), 0.0, 1.0), 5.0);
    reflectedLight.directSpecular += fr * lampC * (lq < -0.5 ? 0.0 : lampSpec(wp, wn, wv, material.roughness, lq)) * open * ao;
    #ifdef USE_CLEARCOAT
      vec3 cn = geometryClearcoatNormal * mat3(viewMatrix);
      clearcoatSpecularDirect += (0.04 + 0.96 * pow(1.0 - clamp(dot(cn, wv), 0.0, 1.0), 5.0)) * lampC * (lq < -0.5 ? 0.0 : lampSpec(wp, cn, wv, material.clearcoatRoughness, lq)) * open;
    #endif
  }
  // lampile de sub pod si tuburile verticale: lumina difuza, aproape fara directie
  float fillL = under * (0.55 + 0.45 * max(wn.y, 0.0)) * 0.75 + cv.b * low * (0.6 + 0.4 * wn.y) * 2.2;
  reflectedLight.directDiffuse += (dif + fillL) * ao * lampC * material.diffuseColor * RECIPROCAL_PI;
  reflectedLight.indirectDiffuse *= ao * (1.0 - under * 0.35); reflectedLight.indirectSpecular *= mix(1.0, ao, 0.8) * (1.0 - under * 0.4);
}
#endif
`;
}
