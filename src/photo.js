// ============================================================ TEXTURI FOTOGRAFICE (assets/tex, incluse in fisier)
// Fiecare fotografie se proiecteaza din trei directii (fara UV si fara intinderi) si da culoare, relief si mat/lucios.
const IMG = window.__IMG || {};
const PHOTO = {};
for (const [k, avg] of Object.entries({ asphalt: 47, wall: 44, red: 0, white: 177, fabric: 31, grime: 185, steel: 42, concrete: 54, folds: 0 })) {
  const t = new THREE.Texture(IMG[k]); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  PHOTO[k] = { value: t }; t.userData.avg = Math.pow(avg / 255, 2.2) || 1;
}
const glf = v => (+v).toFixed(5);
const GL_BUMP = `
vec3 bumpN(vec3 N, float h, float k) {                         // relief din inaltime, prin derivate pe ecran
  vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition); vec3 r1 = cross(sy, N), r2 = cross(N, sx); float det = dot(sx, r1);
  vec2 d = vec2(dFdx(h), dFdy(h)) * k; float far = 1.0 / (1.0 + dot(vViewPosition, vViewPosition) * 0.012);
  vec3 g = sign(det) * (d.x * r1 + d.y * r2) * far; return normalize(max(abs(det), 1e-9) * N + g); }
float tri1(sampler2D t, vec3 p, vec3 n) { vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z + 1e-5; return texture2D(t, p.zy).r * w.x + texture2D(t, p.xz).r * w.y + texture2D(t, p.xy).r * w.z; }
`;
// lipeste cod in shader fara sa piarda ce era deja lipit; cheia include parametrii (altfel three.js ar amesteca variantele)
function patchMat(mat, key, fn) {
  const prev = mat.userData.patch || [], pk = mat.userData.pkey || ''; prev.push(fn); mat.userData.patch = prev; mat.userData.pkey = pk + '|' + key;
  mat.onBeforeCompile = sh => { for (const f of mat.userData.patch) f(sh); };
  mat.customProgramCacheKey = () => mat.userData.pkey; return mat;
}
// o = { t: fotografia, s: repetari pe metru, k: cat de tare modifica culoarea, b: relief (m), r: cat variaza rugozitatea, obj: lipita de obiect (karturi) }
function photo(mat, o) {
  const { t, s = 0.5, k = 1, b = 0.002, r = 0.25, obj = false } = o, avg = PHOTO[t].value.userData.avg;
  return patchMat(mat, JSON.stringify(o), sh => {
    sh.uniforms['uP_' + t] = PHOTO[t];
    if (obj && !sh.vertexShader.includes('vObjP')) sh.vertexShader = 'varying vec3 vObjP, vObjN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjP = position; vObjN = normal;');
    sh.fragmentShader = `uniform sampler2D uP_${t}; ${obj ? 'varying vec3 vObjP, vObjN;' : ''} float gPh;\n` + sh.fragmentShader
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\n' + (sh.fragmentShader.includes('bumpN(') ? '' : GL_BUMP))
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 pp = ${obj ? 'vObjP' : 'cameraPosition - vViewPosition * mat3(viewMatrix)'}, pn = ${obj ? 'normalize(vObjN)' : 'normalize(vNormal) * mat3(viewMatrix)'};
        float a = tri1(uP_${t}, pp * ${glf(s)}, pn) / ${glf(avg)}, c = tri1(uP_${t}, pp.zxy * ${glf(s * 0.37)} + 0.31, pn.zxy) / ${glf(avg)};
        gPh = mix(a, a * c, 0.55); diffuseColor.rgb *= mix(1.0, clamp(gPh, 0.0, 3.5), ${glf(k)}); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = clamp(roughnessFactor + (gPh - 1.0) * ${glf(r)}, 0.12, 1.0);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = bumpN(normal, gPh, ${glf(b)});`);
  });
}
