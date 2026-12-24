import * as THREE from '/home/claude/nb/node_modules/three/build/three.module.js';import fs from 'fs';
import {buildTrackSamples} from '/home/claude/vt/src/trackgeom.js';import {LINE_OFFS} from '/home/claude/vt/src/linedata.js';import{REF_LAPS}from'/home/claude/vt/src/reflaps.js';
const T=buildTrackSamples(THREE),N=T.samples.length,j=a=>[...a].map(v=>+v).join(', ');
let o=`// Generat din jocul web: pista VMAX Titan (${N} de puncte pe ax, la ${T.ds.toFixed(3)} m) si tururile de referinta. Nu se editeaza de mana.\n#pragma once\n#include "VmaxPhysics.h"\nnamespace vmax\n{\nconstexpr int TRACK_N = ${N}; constexpr double TRACK_DS = ${T.ds}, TRACK_LEN = ${T.length}, TRACK_HW = ${T.width/2};\ninline const Sample TRACK[TRACK_N] = {\n`;
for(const s of T.samples)o+='{'+[s.x,s.y,s.z,s.tx,s.tz,s.rx,s.rz,s.slope,s.curv,s.s].join(',')+'},\n';
o+=`};\ninline const double LINE_OFFS[] = {${j(LINE_OFFS)}};\nconstexpr int LINE_K = ${LINE_OFFS.length};\nstruct BoostZone { double a, l; };\n`;
for(const c of['adult','vmax']){const r=REF_LAPS[c],U=c.toUpperCase();o+=`// turul de referinta ${c}: ${r.t} s\nconstexpr double REF_${U}_T = ${r.t};\ninline const double REF_${U}_E[] = {${j(r.e)}};\ninline const double REF_${U}_P[] = {${j(r.p)}};\ninline const double REF_${U}_C[] = {${j(r.c)}};\ninline const BoostZone REF_${U}_B[] = {${r.b.map(b=>`{${b[0]}, ${b[1]}}`).join(', ')}};\nconstexpr int REF_${U}_EK = ${r.e.length}, REF_${U}_PK = ${r.p.length}, REF_${U}_BK = ${r.b.length};\n`;}
o+=`inline World MakeWorld() { return World(TRACK, TRACK_N, TRACK_DS, TRACK_HW, TRACK_LEN, LINE_OFFS, LINE_K); }
// pilotul turului de referinta; pace < 1 = un adversar mai lent
inline Driver MakeRefDriver(const World& W, const Spec& sp, double pace = 1)
{
	Driver d; const double L = W.HW - 0.95; d.line = Spread(W.N, REF_ADULT_E, REF_ADULT_EK, -L, L); const std::vector<float> pm = Spread(W.N, REF_ADULT_P, REF_ADULT_PK, 0.5, 1.6);
	d.prof = Profile(W, sp, d.line, false); d.profB = Profile(W, sp, d.line, true);
	for (int i = 0; i < W.N; i++) { d.prof[i] = (float)std::min(sp.vmax + 1, (double)d.prof[i] * pm[i]); d.profB[i] = (float)std::min(sp.vboost + 1, (double)d.profB[i] * pm[i]); }
	d.pace = pace; d.look = REF_ADULT_C[0]; d.lk = REF_ADULT_C[1]; d.us = REF_ADULT_C[2]; d.yd = REF_ADULT_C[3]; return d;
}
inline bool RefBoost(const Kart& k) { if (k.boost <= 0) return false; for (const BoostZone& b : REF_ADULT_B) if (k.sPos >= b.a && k.sPos < b.a + b.l) return true; return false; }
}
`;fs.writeFileSync(process.argv[2],o);
