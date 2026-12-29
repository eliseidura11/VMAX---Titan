// VMAX Titan - fizica kartului, aceeasi ca in jocul web (src/physics.js), rescrisa in C++ fara nicio dependenta de Unreal.
// Model pe 4 roti, 480 de pasi pe secunda, determinist: aceleasi comenzi dau mereu acelasi timp.
//  - puntea din spate e rigida (fara diferential), franele sunt doar pe spate
//  - transfer de greutate, aderenta care scade cu sarcina, alunecare combinata, linie cauciucata
// Unitati: metri, secunde, radiani. Axe: x, z = podeaua, y = inaltimea (in Unreal: X = x, Y = z, Z = y, ori 100).
#pragma once
#include <cmath>
#include <vector>
#include <algorithm>

namespace vmax
{
constexpr double Pi = 3.14159265358979323846, PG = 9.81;
constexpr int PHYS_SUB = 4;                          // pasi de fizica la fiecare 1/120 s

// ---------------- reglajele kartului: aici se schimba caracterul lui
struct Spec
{
	double vmax, vboost, boost;                      // m/s, m/s, secunde de boost pe tur
	double m, h, L, wf, tf, tr, Iz;                  // masa cu pilot, centrul de greutate, ampatament, greutate pe fata, ecartamente, inertie
	double Fmax, P, FmaxB, PB, brake, mu;            // forta si putere (B = cu boost), frana, aderenta
};
inline const Spec& SpecRSX2() { static const Spec s{60 / 3.6, 70 / 3.6, 6, 238, 0.27, 1.05, 0.42, 1.02, 1.12, 27, 1650, 8500, 2150, 20000, 2600, 2.0}; return s; }
inline const Spec& SpecLRX()  { static const Spec s{40 / 3.6, 40 / 3.6, 0, 178, 0.25, 0.98, 0.42, 0.95, 1.05, 18, 980, 7600, 980, 7600, 1900, 2.15}; return s; }

struct Feel { double t, g, a, b; };                  // inmultitori: viraj, aderenta, acceleratie, frana
inline const Feel& FeelAgil() { static const Feel f{1, 1, 1, 1}; return f; }
inline const Feel& FeelGreu() { static const Feel f{0.9, 0.85, 0.68, 0.7}; return f; }

constexpr double WHEEL_R = 0.137, AXLE_I = 0.62;
constexpr double AST_G = 0.97, AST_K = 20, AST_BRK = 8.5, BRK_CAP = 0.64;
constexpr double TYRE_C = 1.4, TYRE_PEAK = 0.105, LOAD_SENS = 0.16, ROLL_FRONT = 0.56, JACK = 280, STEER_MAX = 0.5;
inline double TyreMu(double s) { static const double B = std::tan(Pi / 2 / TYRE_C) / TYRE_PEAK; return std::sin(TYRE_C * std::atan(B * s)); }
inline double Clamp(double v, double a, double b) { return std::max(a, std::min(b, v)); }
inline double Sgn(double v) { return v > 0 ? 1 : v < 0 ? -1 : 0; }
inline int Rnd(double v) { return (int)std::floor(v + 0.5); }

// ---------------- pista
struct Sample { double x, y, z, tx, tz, rx, rz, slope, curv, s; };

// intinde valorile de control pe toate esantioanele pistei (Catmull-Rom inchis)
inline std::vector<float> Spread(int N, const double* A, int K, double lo, double hi)
{
	std::vector<float> o(N);
	for (int i = 0; i < N; i++)
	{
		const double u = (double)i / N * K; const int k = (int)std::floor(u); const double t = u - k;
		const double a = A[(k - 1 + K) % K], b = A[k % K], c = A[(k + 1) % K], d = A[(k + 2) % K];
		o[i] = (float)Clamp(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), lo, hi);
	}
	return o;
}

struct World
{
	const Sample* S; int N; double DS, HW, LEN; std::vector<float> line, vcurv;
	World(const Sample* InS, int InN, double InDS, double InHW, double InLen, const double* Offs, int NOffs) : S(InS), N(InN), DS(InDS), HW(InHW), LEN(InLen)
	{
		line = Spread(N, Offs, NOffs, -(HW - 0.8), HW - 0.8);
		vcurv.resize(N); const int r = Rnd(1.5 / DS);   // compresie la baza rampei, usurare in varf
		for (int i = 0; i < N; i++) vcurv[i] = (float)((S[(i + r) % N].slope - S[(i - r + N) % N].slope) / (2 * r * DS));
	}
};

// ---------------- starea unui kart
struct Kart
{
	const Spec* spec = &SpecRSX2(); const Feel* feel = &FeelAgil();
	double x = 0, y = 0, z = 0, h = 0, vx = 0, vz = 0, yawVel = 0, w = 0, ax = 0, ay = 0, delta = 0;
	double vF = 0, slip = 0, warm = 0, sq = 0, d = 0, sPos = 0, boost = 0, power = 1, grip = 1, impact = 0, wallT = 0;
	double sl[4] = {0, 0, 0, 0}, fz[4] = {1, 1, 1, 1}; int kerb = 0, idx = 0; bool boosting = false;
	void Reset() { vx = vz = yawVel = w = ax = ay = delta = vF = slip = warm = sq = impact = wallT = 0; kerb = 0; for (int i = 0; i < 4; i++) { sl[i] = 0; fz[i] = 1; } }
};
struct Input { double throttle = 0, brake = 0, steer = 0; bool boost = false, raw = false, assist = true; };  // raw = volan adevarat

inline void Locate(const World& W, Kart& k)
{
	int best = k.idx; double bd = 1e18;
	for (int o = -14; o <= 14; o++)
	{
		const int i = (k.idx + o + W.N) % W.N; const Sample& s = W.S[i]; const double dy = s.y - k.y;
		const double d = (s.x - k.x) * (s.x - k.x) + (s.z - k.z) * (s.z - k.z) + dy * dy * 6;
		if (d < bd) { bd = d; best = i; }
	}
	k.idx = best;
	const Sample& s = W.S[best]; const double al = (k.x - s.x) * s.tx + (k.z - s.z) * s.tz;
	k.d = (k.x - s.x) * s.rx + (k.z - s.z) * s.rz;
	const double ds = al / std::max(0.35, 1 - k.d * s.curv);
	const Sample& nb = al >= 0 ? W.S[(best + 1) % W.N] : W.S[(best - 1 + W.N) % W.N];
	k.y = s.y + (nb.y - s.y) * std::min(1.0, std::abs(al) / W.DS);
	k.sPos = std::fmod(std::fmod(s.s + ds, W.LEN) + W.LEN, W.LEN);
}

// aderenta suprafetei: cauciuc pe linie, praf la margine, vopsea pe borduri
inline double SurfMu(const World& W, int i, double d)
{
	const double e = (d - W.line[i]) / 1.25;
	return 0.93 + 0.07 * std::exp(-e * e) - (std::abs(d) > W.HW - 0.95 ? 0.035 : 0);
}
// cat volan are sens la viteza asta (tastatura si controller; volanul adevarat merge direct)
inline double SteerLimit(const Spec& sp, double v, double g = 1) { return std::min(STEER_MAX, sp.L * sp.mu * g * PG / std::max(9.0, v * v) + TYRE_PEAK * 1.12); }

// parapetul de plastic: contact pe colturile kartului, cu impuls si frecare
inline void Walls(const World& W, Kart& k)
{
	if (std::abs(k.d) < W.HW - 1.2) return;
	static const double BOX[4][2] = {{0.92, 0.62}, {0.92, -0.62}, {-0.86, 0.68}, {-0.86, -0.68}};
	const double ch = std::cos(k.h), sh = std::sin(k.h), m = k.spec->m, I = k.spec->Iz;
	for (const auto& b : BOX)
	{
		const double ox = b[0] * ch - b[1] * sh, oz = b[0] * sh + b[1] * ch; const Sample& s0 = W.S[k.idx];
		const double al = ox * s0.tx + oz * s0.tz; const Sample& s = W.S[(k.idx + Rnd(al / W.DS) + W.N * 2) % W.N];
		const double d = (k.x + ox - s.x) * s.rx + (k.z + oz - s.z) * s.rz, sg = Sgn(d), pen = std::abs(d) - W.HW;
		if (pen <= 0) continue;
		const double nx = -s.rx * sg, nz = -s.rz * sg;
		k.x += nx * pen; k.z += nz * pen; k.d -= sg * pen;
		const double vx = k.vx - k.yawVel * oz, vz = k.vz + k.yawVel * ox, vn = vx * nx + vz * nz;
		if (vn >= 0) continue;
		const double rn = ox * nz - oz * nx, jn = -1.18 * vn / (1 / m + rn * rn / I);
		const double tx = -nz, tz = nx, vt = vx * tx + vz * tz, rt = ox * tz - oz * tx;
		const double jt = Clamp(-vt / (1 / m + rt * rt / I), -0.22 * jn, 0.22 * jn);
		k.vx += (nx * jn + tx * jt) / m; k.vz += (nz * jn + tz * jt) / m; k.yawVel += (rn * jn + rt * jt) / I;
		k.impact = std::max(k.impact, -vn); k.wallT = 0.15;
	}
}

inline void Step(const World& W, Kart& k, const Input& inp, double dt, bool unlimited = false)
{
	const Feel& fe = *k.feel; const Spec& sp = *k.spec; const double h = dt / PHYS_SUB, grip = sp.mu * fe.g * k.grip;
	for (int n = 0; n < PHYS_SUB; n++)
	{
		const double ch = std::cos(k.h), sh = std::sin(k.h);
		const double u = k.vx * ch + k.vz * sh, v = -k.vx * sh + k.vz * ch, r = k.yawVel;
		const Sample& s = W.S[k.idx]; const double spd = std::hypot(u, v), brk = inp.brake > 0.02 ? inp.brake : 0;
		// ---- volan
		const bool back = brk > 0 && u < 0.6 && inp.throttle < 0.05;          // marsarier: roti mai putin bracate
		const double sLim = back ? 0.36 : inp.raw ? STEER_MAX : SteerLimit(sp, spd, fe.g * fe.t);
		k.delta += Clamp(inp.steer * sLim - k.delta, -16 * h, 16 * h);          // mainile nu se misca instantaneu
		const double dl = k.delta, cd = std::cos(dl), sd = std::sin(dl);
		// ---- sarcina pe roti: 0 fata-stanga, 1 fata-dreapta, 2 spate-stanga, 3 spate-dreapta
		const double gz = std::max(2.5, PG + W.vcurv[k.idx] * u * u), Wt = sp.m * gz;
		const double lon = sp.m * k.ax * sp.h / sp.L, lat = sp.m * k.ay * sp.h;
		const double F = Wt * sp.wf - lon, R = Wt * (1 - sp.wf) + lon;
		const double lf = lat * ROLL_FRONT / sp.tf, lr = lat * (1 - ROLL_FRONT) / sp.tr, jk = JACK * dl;
		double* fz = k.fz;
		fz[0] = F / 2 + lf - jk * 0.5; fz[1] = F / 2 - lf + jk * 0.5; fz[2] = R / 2 + lr + jk; fz[3] = R / 2 - lr - jk;
		for (int a = 0; a < 4; a += 2)
		{
			if (fz[a] < 0) { fz[a + 1] += fz[a]; fz[a] = 0; } if (fz[a + 1] < 0) { fz[a] += fz[a + 1]; fz[a + 1] = 0; }
			fz[a] = std::max(0.0, fz[a]); fz[a + 1] = std::max(0.0, fz[a + 1]);
		}
		const double Lf = sp.L * (1 - sp.wf), Lr = sp.L * sp.wf, warm = 0.955 + 0.045 * k.warm;
		double Fx = 0, Fy = 0, Mz = 0, axleT = 0, sq = 0, rearCap = 0; int kerb = 0;
		const double cosT = ch * s.rx + sh * s.rz, sinT = -sh * s.rx + ch * s.rz;
		for (int w = 0; w < 4; w++)
		{
			const bool front = w < 2; const double sd1 = w % 2 ? 1 : -1, px = front ? Lf : -Lr, py = sd1 * (front ? sp.tf : sp.tr) / 2;
			const double vx = u - r * py, vy = v + r * px, N0 = fz[w];
			if (N0 <= 0) { k.sl[w] = 0; continue; }
			const double dw = k.d + px * cosT + py * sinT;
			const double mu = grip * warm * SurfMu(W, k.idx, dw) * (1 - LOAD_SENS * (N0 / (sp.m * PG / 4) - 1));
			if (std::abs(dw) > W.HW - 0.95) kerb++;
			double lx = vx, ly = vy;
			if (front) { lx = vx * cd + vy * sd; ly = -vx * sd + vy * cd; }
			const double vr = std::max(3.0, std::abs(lx));
			const double sx = front ? 0 : (k.w * WHEEL_R - lx) / vr, sy = -ly / vr, sg = std::hypot(sx, sy);
			k.sl[w] = sg * vr;                                                  // viteza de alunecare, pentru urme si sunet
			const double f = sg > 1e-6 ? mu * N0 * TyreMu(sg) / sg : 0;
			double fx = f * sx, fy = f * sy;
			if (!front) { axleT -= fx * WHEEL_R; rearCap += std::sqrt(std::max(0.0, mu * N0 * mu * N0 - fy * fy)); }
			if (front) { fx -= N0 * 0.012 * Sgn(lx) * std::min(1.0, std::abs(lx)); const double a = fx * cd - fy * sd; fy = fx * sd + fy * cd; fx = a; }
			Fx += fx; Fy += fy; Mz += px * fy - py * fx; sq = std::max(sq, sg * vr * std::min(1.0, N0 / 400));
		}
		// ---- motor electric: cuplu constant jos, putere constanta sus, limitator de viteza, recuperare
		const bool bo = k.boosting; const double vlim = (bo ? sp.vboost : sp.vmax) * k.power, wv = k.w * WHEEL_R;
		double drive = 0;
		if (!brk && inp.throttle > 0) drive = fe.a * inp.throttle * std::min(bo ? sp.FmaxB : sp.Fmax, (bo ? sp.PB : sp.P) / std::max(1.0, wv)) * Clamp((vlim - wv) / 0.5, 0, 1);
		if (wv > 0.5 && !brk && (inp.throttle < 0.05 || wv > vlim + 0.1)) drive -= sp.m * std::min(1.1, wv * 0.5);
		if (inp.assist && drive > 0) drive = std::min(drive, rearCap * 0.97 + 60);
		if (brk && u < 0.6) drive = -brk * Clamp((2.4 + wv) * 650, 0.0, 700.0);   // marsarier: tine cam 7 km/h si cu volanul tras
		k.w += (axleT + drive * WHEEL_R) / AXLE_I * h;
		if (brk && u >= 0.6)
		{
			double bf = brk * std::min(sp.brake, sp.mu * fe.g * R * BRK_CAP); if (inp.assist) bf = std::min(bf, rearCap * 0.93);
			const double dw = bf * WHEEL_R / AXLE_I * h; k.w = std::abs(k.w) <= dw ? 0 : k.w - Sgn(k.w) * dw;
		}
		// ---- sasiu
		Fx -= 0.42 * u * std::abs(u) + sp.m * PG * 0.009 * Sgn(u) * std::min(1.0, std::abs(u) * 2);
		const double gs = -PG * s.slope, gu = gs * (ch * s.tx + sh * s.tz), gv = gs * (-sh * s.tx + ch * s.tz);
		if (inp.assist && u > 1.5)                                              // rotirea urmeaza volanul, in limita aderentei
		{
			const double lim = sp.mu * fe.g * fe.t * AST_G * PG / std::max(3.0, u), want = Clamp(u * std::tan(inp.steer * sLim) / sp.L, -lim, lim);
			Mz += sp.Iz * Clamp((want - r) * AST_K, -60, 60);
			Fy -= sp.m * Clamp((v - r * Lr) * 3, -4, 4);
			if (brk && u > 1) Fx -= brk * sp.m * AST_BRK * fe.b;
		}
		if (!inp.assist && u > 2)                                               // sasiul amortizeaza rasucirea
		{
			const double kin = std::min(sp.mu * fe.g * PG / u, std::abs(u * std::tan(dl) / sp.L)), ex = std::abs(r) - kin * 1.05;
			if (ex > 0) Mz -= sp.Iz * Sgn(r) * std::min(26.0, ex * 9);
		}
		if (inp.assist && back && u < -0.05)                                    // cu spatele, kartul urmeaza volanul fara sa se opinteasca
		{
			const double want = u * std::tan(dl) / sp.L;
			Mz += sp.Iz * Clamp((want - r) * 9, -14, 14);
			Fy -= sp.m * Clamp((v - r * Lr) * 4, -5, 5);
		}
		const double ax = Fx / sp.m, ay = Fy / sp.m, f = std::min(1.0, h * 26);
		k.ax += (ax - k.ax) * f; k.ay += (ay - k.ay) * f;
		const double au = ax + gu, av = ay + gv;
		k.vx += (au * ch - av * sh) * h; k.vz += (au * sh + av * ch) * h;
		k.yawVel += Mz / sp.Iz * h;
		if (spd < 0.25 && inp.throttle <= 0 && !(brk && u < 0.6)) { k.vx *= 0.97; k.vz *= 0.97; k.yawVel *= 0.95; }
		k.x += k.vx * h; k.z += k.vz * h; k.h += k.yawVel * h;
		k.sq = sq; k.kerb = kerb; k.warm = std::min(1.0, k.warm + h * sq * 0.011);
		Locate(W, k); Walls(W, k);
	}
	const double ch = std::cos(k.h), sh = std::sin(k.h);
	k.vF = k.vx * ch + k.vz * sh; k.slip = std::abs(-k.vx * sh + k.vz * ch - k.yawVel * sp.L * sp.wf);
	if (k.boosting && !unlimited) k.boost = std::max(0.0, k.boost - dt);
}

// ---------------- pilotul automat (adversari, fantoma, demonstratie)
inline std::vector<float> Profile(const World& W, const Spec& spec, const std::vector<float>& line, bool boost, double g = 1, double brk = 5)
{
	const int N = W.N, o = 4; std::vector<double> X(N), Z(N), k(N), dl(N); std::vector<float> v(N);
	for (int i = 0; i < N; i++) { X[i] = W.S[i].x + W.S[i].rx * line[i]; Z[i] = W.S[i].z + W.S[i].rz * line[i]; }
	for (int i = 0; i < N; i++)
	{
		const int a = (i - o + N) % N, b = (i + o) % N; const double x1 = X[i] - X[a], z1 = Z[i] - Z[a], x2 = X[b] - X[i], z2 = Z[b] - Z[i];
		k[i] = 2 * (x1 * z2 - z1 * x2) / (std::hypot(x1, z1) * std::hypot(x2, z2) * std::hypot(X[b] - X[a], Z[b] - Z[a]));
		dl[i] = std::hypot(X[(i + 1) % N] - X[i], Z[(i + 1) % N] - Z[i]);
	}
	const double vm = boost ? spec.vboost : spec.vmax, lat = spec.mu * PG * 0.9 * g;
	for (int i = 0; i < N; i++) v[i] = (float)std::min(vm, std::sqrt(std::max(4.0, lat * (1 + W.vcurv[i] * 8.0) / std::max(1e-4, std::abs(k[i])))));
	for (int p = 0; p < 2; p++) for (int i = N - 1; i >= 0; i--)
	{
		const int n = (i + 1) % N; const double vn = v[n], used = std::min(1.0, vn * vn * std::abs(k[n]) / lat), br = brk * g * std::sqrt(1 - used * used * 0.96) + PG * W.S[i].slope;
		v[i] = (float)std::min((double)v[i], std::sqrt(vn * vn + 2 * std::max(0.3, br) * dl[i]));
	}
	return v;
}
struct Driver { std::vector<float> line, prof, profB; double pace = 1, look = 1.5, lk = 0.19, us = 0.0075, yd = 0.02; };

inline Input Drive(const World& W, const Kart& k, const Driver& d, bool boost, double lane = 0)
{
	const double v = std::max(0.0, k.vF); const int look = Rnd((d.look + v * d.lk) / W.DS), ti = (k.idx + look) % W.N; const Sample& t = W.S[ti];
	const double e = Clamp(d.line[ti] + lane, -(W.HW - 0.78), W.HW - 0.78);
	const double tx = t.x + t.rx * e - k.x, tz = t.z + t.rz * e - k.z, ld = std::max(1.5, std::hypot(tx, tz));
	double da = std::atan2(tz, tx) - k.h; da -= std::floor(da / (2 * Pi) + 0.5) * 2 * Pi;
	const double kap = 2 * std::sin(da) / ld, need = std::atan(k.spec->L * kap) + kap * v * v * d.us, err = (kap * v - k.yawVel) * d.yd;
	const int ib = (k.idx + Rnd((0.4 + v * 0.05) / W.DS)) % W.N; const double dv = (boost ? d.profB[ib] : d.prof[ib]) * d.pace - v;
	Input r; r.steer = Clamp((need + err) / SteerLimit(*k.spec, v), -1, 1);
	r.throttle = dv > 0 ? std::min(1.0, 0.25 + dv * 1.6) : (dv > -0.25 ? 0.2 : 0); r.brake = dv < -0.35 ? std::min(0.9, -dv * 0.55) : 0; r.boost = boost; r.assist = true;
	return r;
}

// pune kartul pe linia de cursa, in punctul idx al pistei, deja in miscare
inline void PlaceAt(const World& W, Kart& k, int idx, double v)
{
	idx = ((idx % W.N) + W.N) % W.N; const int j = (idx + 6) % W.N; const Sample &s = W.S[idx], &q = W.S[j]; const double d = W.line[idx];
	k.Reset(); k.idx = idx; k.d = d; k.x = s.x + s.rx * d; k.z = s.z + s.rz * d; k.y = s.y; k.sPos = s.s;
	k.h = std::atan2(q.z + q.rz * W.line[j] - k.z, q.x + q.rx * W.line[j] - k.x);
	k.vx = std::cos(k.h) * v; k.vz = std::sin(k.h) * v; k.w = v / WHEEL_R; k.vF = v; k.warm = 1; k.boost = k.spec->boost;
}
// startul lansat: kartul intra deja rulat pe linia dreapta, mereu identic
inline void FlyingStart(const World& W, Kart& k) { PlaceAt(W, k, W.N - Rnd(30 / W.DS), 11); }

// ---------------- grila de start: kartul sta pe loc, la Metri in spatele liniei, decalat lateral
inline void PlaceGrid(const World& W, Kart& k, double Metri, double Lateral)
{
	const int idx = ((W.N - Rnd(Metri / W.DS)) % W.N + W.N) % W.N; const int j = (idx + 4) % W.N; const Sample &s = W.S[idx], &q = W.S[j];
	k.Reset(); k.idx = idx; k.d = Lateral; k.x = s.x + s.rx * Lateral; k.z = s.z + s.rz * Lateral; k.y = s.y; k.sPos = s.s;
	k.h = std::atan2(q.z + q.rz * Lateral - k.z, q.x + q.rx * Lateral - k.x); k.warm = 0.6; k.boost = k.spec->boost;
	Locate(W, k);
}

// ---------------- doua karturi care se ating: fiecare e doua cercuri (fata, spate), impuls cu rotire si frecare
inline bool CollideKarts(const World& W, Kart& a, Kart& b)
{
	const double dx0 = b.x - a.x, dz0 = b.z - a.z;
	if (dx0 * dx0 + dz0 * dz0 > 3.2 * 3.2 || std::abs(a.y - b.y) > 1.2) return false;
	constexpr double R = 0.58, OFF = 0.46, E = 0.35, MU = 0.2;
	const double ma = a.spec->m, mb = b.spec->m, Ia = a.spec->Iz, Ib = b.spec->Iz;
	bool hit = false;
	for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++)
	{
		const double oa = i ? -OFF : OFF, ob = j ? -OFF : OFF;
		const double pax = a.x + std::cos(a.h) * oa, paz = a.z + std::sin(a.h) * oa, pbx = b.x + std::cos(b.h) * ob, pbz = b.z + std::sin(b.h) * ob;
		double nx = pbx - pax, nz = pbz - paz; const double d = std::hypot(nx, nz);
		if (d >= 2 * R || d < 1e-5) continue;
		nx /= d; nz /= d; const double pen = 2 * R - d;
		a.x -= nx * pen * mb / (ma + mb); a.z -= nz * pen * mb / (ma + mb);
		b.x += nx * pen * ma / (ma + mb); b.z += nz * pen * ma / (ma + mb);
		const double cx = (pax + pbx) / 2, cz = (paz + pbz) / 2;
		const double rax = cx - a.x, raz = cz - a.z, rbx = cx - b.x, rbz = cz - b.z;
		const double vax = a.vx - a.yawVel * raz, vaz = a.vz + a.yawVel * rax, vbx = b.vx - b.yawVel * rbz, vbz = b.vz + b.yawVel * rbx;
		const double rvx = vbx - vax, rvz = vbz - vaz, vn = rvx * nx + rvz * nz;
		hit = true;
		if (vn >= 0) continue;
		const double rna = rax * nz - raz * nx, rnb = rbx * nz - rbz * nx;
		const double jn = -(1 + E) * vn / (1 / ma + 1 / mb + rna * rna / Ia + rnb * rnb / Ib);
		const double tx = -nz, tz = nx, vt = rvx * tx + rvz * tz, rta = rax * tz - raz * tx, rtb = rbx * tz - rbz * tx;
		const double jt = Clamp(-vt / (1 / ma + 1 / mb + rta * rta / Ia + rtb * rtb / Ib), -MU * jn, MU * jn);
		const double Jx = nx * jn + tx * jt, Jz = nz * jn + tz * jt;
		a.vx -= Jx / ma; a.vz -= Jz / ma; a.yawVel -= (rna * jn + rta * jt) / Ia;
		b.vx += Jx / mb; b.vz += Jz / mb; b.yawVel += (rnb * jn + rtb * jt) / Ib;
		a.impact = std::max(a.impact, -vn); b.impact = std::max(b.impact, -vn);
	}
	if (hit)
	{
		Locate(W, a); Locate(W, b);
		for (Kart* k : {&a, &b}) { const double c = std::cos(k->h), s = std::sin(k->h); k->vF = k->vx * c + k->vz * s; }
	}
	return hit;
}
}
