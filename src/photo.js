// ============================================================ TEXTURI FOTOGRAFICE (assets/tex, incluse in fisier)
// La pornire, fiecare fotografie devine o textura "impachetata": R = cat de deschis e materialul fata de media lui,
// G,B = panta reliefului (harta de normale). Asa relieful e filtrat corect la orice distanta: fara pixeli si fara sclipiri.
// Se proiecteaza din trei directii: fara UV si fara intinderi.
const IMG = window.__IMG || {}, lim = (v, a, b) => Math.max(a, Math.min(b, v));
const PHOTO = {}, PHOTO_RGB = {};
// cat de adanc e relieful fiecarui material
const RELIEF = { asphalt: 0.85, wall: 0.3, red: 0.6, white: 0.5, fabric: 0.55, grime: 0.1, steel: 0.32, concrete: 0.5, folds: 1, suede: 0.45, rubber: 0.45, vinyl: 0.5 };
{
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true }), small = matchMedia('(pointer: coarse)').matches;
  for (const k of Object.keys(RELIEF)) {
    const im = IMG[k], w = Math.min(im?.width || 4, small ? 384 : 1024), h = Math.min(im?.height || 4, small ? 384 : 1024); cv.width = w; cv.height = h; if (im?.width) cx.drawImage(im, 0, 0, w, h);
    const s = cx.getImageData(0, 0, w, h).data, n = w * h, L = new Float32Array(n), B = new Float32Array(n), out = new Uint8Array(n * 4); let m = 0, ml = 0;
    for (let i = 0; i < n; i++) { L[i] = (s[i * 4] * 0.3 + s[i * 4 + 1] * 0.59 + s[i * 4 + 2] * 0.11) / 255; m += L[i]; ml += L[i] ** 2.2; } m = m / n || 1; ml = ml / n || 1;
    const X = x => (x + w) % w, Y = y => ((y + h) % h) * w; let rms = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) B[Y(y) + x] = (L[Y(y) + x] * 2 + L[Y(y) + X(x + 1)] + L[Y(y) + X(x - 1)] + L[Y(y + 1) + x] + L[Y(y - 1) + x]) / 6 / m;
    const gx = new Float32Array(n), gy = new Float32Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; gx[i] = B[Y(y) + X(x + 1)] - B[Y(y) + X(x - 1)]; gy[i] = B[Y(y + 1) + x] - B[Y(y - 1) + x]; rms += gx[i] ** 2 + gy[i] ** 2; }
    const q = 0.25 / (Math.sqrt(rms / n) || 1);
    for (let i = 0; i < n; i++) { out[i * 4] = Math.min(255, Math.sqrt(L[i] ** 2.2 / ml / 4) * 255); out[i * 4 + 1] = lim(gx[i] * q * 0.5 + 0.5, 0, 1) * 255; out[i * 4 + 2] = lim(gy[i] * q * 0.5 + 0.5, 0, 1) * 255; out[i * 4 + 3] = lim(B[i] * 0.5, 0, 1) * 255; }
    const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; PHOTO[k] = { value: t };
  }
  for (const k of ['red', 'white']) { const t = new THREE.Texture(IMG[k]); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; PHOTO_RGB[k] = { value: t }; }
}
const glf = v => (+v).toFixed(5);
const GL_PHOTO = `
#ifndef GLP
#define GLP
// x = culoarea fata de medie, yzw = panta in spatiul in care e data pozitia
vec4 P4(sampler2D t, vec3 p, vec3 n) {
  vec3 w = pow(abs(n), vec3(6.0)); w /= w.x + w.y + w.z + 1e-5;
  vec3 a = texture2D(t, p.zy).rgb, b = texture2D(t, p.xz).rgb, c = texture2D(t, p.xy).rgb;
  vec3 l = vec3(a.r, b.r, c.r); l = l * l * 4.0; vec2 A = a.gb * 2.0 - 1.0, B = b.gb * 2.0 - 1.0, C = c.gb * 2.0 - 1.0;
  return vec4(dot(l, w), vec3(0.0, A.y, A.x) * w.x + vec3(B.x, 0.0, B.y) * w.y + vec3(C.x, C.y, 0.0) * w.z);
}
vec4 P2(sampler2D t, vec2 u) { vec3 a = texture2D(t, u).rgb; return vec4(a.r * a.r * 4.0, a.g * 2.0 - 1.0, 0.0, a.b * 2.0 - 1.0); }
vec3 bumpG(vec3 N, vec3 g) { return normalize(N - (g - N * dot(g, N))); }
#endif
`;
const GL_OBJ_V = ['varying vec3 vObjP, vObjN; varying mat3 vN3;\n', '#include <begin_vertex>\nvObjP = position; vObjN = normal;\n#ifdef USE_SKINNING\nvN3 = normalMatrix * mat3(skinMatrix);\n#else\nvN3 = normalMatrix;\n#endif'];
// lipeste cod in shader fara sa piarda ce era deja lipit; cheia include parametrii (altfel three.js ar amesteca variantele)
function patchMat(mat, key, fn) {
  const prev = mat.userData.patch || [], pk = mat.userData.pkey || ''; prev.push(fn); mat.userData.patch = prev; mat.userData.pkey = pk + '|' + key;
  mat.onBeforeCompile = sh => { for (const f of mat.userData.patch) f(sh); };
  mat.customProgramCacheKey = () => mat.userData.pkey; return mat;
}
// o = { t: fotografia, s: repetari pe metru, k: cat modifica culoarea, n: cat relief, r: cat variaza rugozitatea, obj: lipita de obiect (karturi) }
function photo(mat, o) {
  const { t, s = 0.5, k = 1, n = 1, r = 0.25, obj = false } = o, nk = glf(RELIEF[t] * n);
  return patchMat(mat, JSON.stringify(o), sh => {
    sh.uniforms['uP_' + t] = PHOTO[t];
    if (obj) sh.vertexShader = GL_OBJ_V[0] + sh.vertexShader.replace('#include <begin_vertex>', GL_OBJ_V[1]);
    sh.fragmentShader = `uniform sampler2D uP_${t}; ${obj ? 'varying vec3 vObjP, vObjN; varying mat3 vN3;' : ''} float gPh; vec3 gPg;\n` + sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + GL_PHOTO)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 pp = ${obj ? 'vObjP' : 'cameraPosition - vViewPosition * mat3(viewMatrix)'}, pn = ${obj ? 'normalize(vObjN)' : 'normalize(vNormal) * mat3(viewMatrix)'};
        vec4 a = P4(uP_${t}, pp * ${glf(s)}, pn), c = P4(uP_${t}, pp.zxy * ${glf(s * 0.37)} + 0.31, pn.zxy);
        gPh = mix(a.x, a.x * c.x, 0.55); gPg = (a.yzw + c.zwy * 0.5) * ${nk}; diffuseColor.rgb *= mix(1.0, clamp(gPh, 0.0, 3.5), ${glf(k)}); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + (gPh - 1.0) * ${glf(r)}, 0.12, 1.0);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = bumpG(normal, ${obj ? 'vN3 * gPg' : '(viewMatrix * vec4(gPg, 0.0)).xyz'});`);
  });
}
