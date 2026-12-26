// Starea interna a unui kart: fizica (vmax::Kart) si tot ce tine de desenarea lui. O folosesc kartul si modul de joc (coliziuni).
#pragma once
#include "CoreMinimal.h"
#include "Fizica/VmaxTrackData.h"

namespace VmaxIntern
{
	inline const vmax::World& Pista() { static const vmax::World W = vmax::MakeWorld(); return W; }
}

struct FVmaxSim
{
	vmax::Kart K, Inainte;
	vmax::Driver Pilot;
	vmax::Input Comenzi;
	double Rest = 0, Timp = 0, StartTur = 0, SInainte = 0, Volan = 0, Frana = 0;
	int Punct = 0;
	TArray<float> Puncte, PuncteRecord;
	double RotFata = 0, RotSpate = 0, UnghiVolan = 0, YawCamera = 0, Fov = 60;
	bool bCameraNoua = true;
	// bratele: pozitia de repaus din model
	bool bBrate = false;
	FTransform Brat0[2], Antebrat0[2], Mana0[2];
	// sasiul: inclinare din acceleratii (arc + amortizor), in grade
	double Tangaj = 0, TangajV = 0, Ruliu = 0, RuliuV = 0;
	// capul si camera GoPro: arc + amortizor pentru fiecare axa
	FVector CapUnghi = FVector::ZeroVector, CapUnghiV = FVector::ZeroVector;
	double TimpCamera = 0, Lovitura = 0, Vitrina = 0;
	// butonul verde de boost
	double Apasare = 0, Lumina = 0;
	// banda pilotului automat (depasiri)
	double Banda = 0;
};
