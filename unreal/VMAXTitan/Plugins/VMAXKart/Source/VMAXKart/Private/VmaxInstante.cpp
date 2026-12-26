#include "VmaxInstante.h"
#include "Fizica/VmaxTrackData.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"

AVmaxInstante::AVmaxInstante()
{
	PrimaryActorTick.bCanEverTick = false;
	Baza = CreateDefaultSubobject<USceneComponent>(TEXT("Baza"));
	SetRootComponent(Baza);
	const TCHAR* NumeC[3] = { TEXT("Firimituri_1"), TEXT("Firimituri_2"), TEXT("Firimituri_3") };
	const TCHAR* NumeA[3] = { TEXT("Anvelope_Negre"), TEXT("Anvelope_Rosii"), TEXT("Anvelope_Albe") };
	for (int32 i = 0; i < 6; i++)
	{
		UInstancedStaticMeshComponent* C = CreateDefaultSubobject<UInstancedStaticMeshComponent>(i < 3 ? NumeC[i] : NumeA[i - 3]);
		C->SetupAttachment(Baza);
		C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		C->SetMobility(EComponentMobility::Static);
		if (i < 3)
		{
			C->SetCullDistances(1800, 2600);                 // sub un cm marime: dincolo de 26 m nu se mai vad
			C->SetCastShadow(false);
			Cauciuc.Add(C);
		}
		else Anvelope.Add(C);
	}
	Baza->SetMobility(EComponentMobility::Static);
}

void AVmaxInstante::OnConstruction(const FTransform& Transform)
{
	Super::OnConstruction(Transform);
	for (int32 i = 0; i < 3; i++)
	{
		Cauciuc[i]->ClearInstances();
		Anvelope[i]->ClearInstances();
		if (UStaticMesh* M = LoadObject<UStaticMesh>(nullptr, *FString::Printf(TEXT("/Game/VMAX/Detalii/Firimitura_%d.Firimitura_%d"), i + 1, i + 1))) Cauciuc[i]->SetStaticMesh(M);
		if (UStaticMesh* A = LoadObject<UStaticMesh>(nullptr, TEXT("/Game/VMAX/Detalii/Anvelopa.Anvelopa"))) Anvelope[i]->SetStaticMesh(A);
	}
	const TCHAR* Vopsea[3] = { TEXT("/Game/VMAX/Materiale/M_Cauciuc.M_Cauciuc"), TEXT("/Game/VMAX/Materiale/M_Cauciuc_Rosu.M_Cauciuc_Rosu"), TEXT("/Game/VMAX/Materiale/M_Cauciuc_Alb.M_Cauciuc_Alb") };
	for (int32 i = 0; i < 3; i++)
	{
		if (UMaterialInterface* Mat = LoadObject<UMaterialInterface>(nullptr, Vopsea[i])) Anvelope[i]->SetMaterial(0, Mat);
		if (UMaterialInterface* Negru = LoadObject<UMaterialInterface>(nullptr, Vopsea[0])) Cauciuc[i]->SetMaterial(0, Negru);
	}
	FRandomStream Zar(Samanta);
	ImprastieFirimituri(Zar);
	AseazaAnvelope(Zar);
}

// Cauciucul rupt din pneuri se strange in afara liniei de cursa, mai mult pe exteriorul curbelor
void AVmaxInstante::ImprastieFirimituri(FRandomStream& Zar)
{
	const vmax::World Pista = vmax::MakeWorld();
	TArray<FTransform> Piese[3];
	int32 Incercari = 0, Puse = 0;
	while (Puse < Firimituri && Incercari < Firimituri * 12)
	{
		Incercari++;
		const int32 Loc = Zar.RandRange(0, Pista.N - 1);
		const vmax::Sample& S = Pista.S[Loc];
		const double Margine = Pista.HW - 0.05 - FMath::Abs(Zar.FRandRange(0.f, 1.f) * Zar.FRandRange(0.f, 1.f)) * 1.6;
		const double Parte = Zar.FRand() < 0.5f ? -1.0 : 1.0, D = Margine * Parte;
		if (FMath::Abs(D - Pista.line[Loc]) < 1.1) continue;                                        // pe linie maturam noi, cu rotile
		const double Exterior = -Parte * S.curv;                                                    // pozitiv = partea dinafara a curbei
		if (Zar.FRand() > FMath::Clamp(0.35 + Exterior * 5.0, 0.12, 1.0)) continue;
		const double Dl = Zar.FRandRange(-0.5f, 0.5f) * Pista.DS;
		const FVector P((S.x + S.rx * D + S.tx * Dl) * 100.0, (S.z + S.rz * D + S.tz * Dl) * 100.0, (S.y + S.slope * Dl) * 100.0 + 3.0);
		const double M = FMath::Lerp(0.4, 1.4, FMath::Pow((double)Zar.FRand(), 2.2)) * MarimeFirimituri;
		Piese[Zar.RandRange(0, 2)].Add(FTransform(FRotator(Zar.FRandRange(-14.f, 14.f), Zar.FRandRange(0.f, 360.f), Zar.FRandRange(-14.f, 14.f)), P, FVector(M, M, M)));
		Puse++;
	}
	for (int32 i = 0; i < 3; i++) Cauciuc[i]->AddInstances(Piese[i], false, true);
}

void AVmaxInstante::AseazaAnvelope(FRandomStream& Zar)
{
	TArray<FTransform> Piese[3];
	const double Inaltime = 17.6;
	for (int32 i = 0; i < Stive.Num(); i++)
	{
		const int32 Cate = AnvelopePeStiva - (Zar.FRand() < 0.18f ? 1 : 0);
		for (int32 k = 0; k < Cate; k++)
		{
			const FVector P = Stive[i] + FVector(Zar.FRandRange(-1.6f, 1.6f), Zar.FRandRange(-1.6f, 1.6f), k * Inaltime);
			const int32 Culoare = k == AnvelopePeStiva - 1 ? 1 + (i / 3) % 2 : 0;                   // sus: trei rosii, trei albe
			Piese[Culoare].Add(FTransform(FRotator(Zar.FRandRange(-0.7f, 0.7f), Zar.FRandRange(0.f, 360.f), Zar.FRandRange(-0.7f, 0.7f)), P, FVector(1.0, 1.0, 1.0)));
		}
	}
	for (int32 i = 0; i < 3; i++) Anvelope[i]->AddInstances(Piese[i], false, true);
}
