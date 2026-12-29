#include "VmaxGameMode.h"
#include "VmaxKartPawn.h"
#include "VmaxSim.h"
#include "SVmaxMeniu.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Engine/PlanarReflection.h"
#include "Components/PlanarReflectionComponent.h"
#include "GameFramework/GameUserSettings.h"
#include "GameFramework/PlayerController.h"
#include "HAL/IConsoleManager.h"
#include "Kismet/GameplayStatics.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Widgets/SWeakWidget.h"
#include "Framework/Application/SlateApplication.h"

namespace VmaxJoc
{
	const TCHAR* const FisierSetari = TEXT("VMAX_Setari");
	const TCHAR* const Nume[] = { TEXT("Andrei"), TEXT("Mara"), TEXT("Vlad"), TEXT("Ioana"), TEXT("Radu"), TEXT("Elena"), TEXT("Tudor"), TEXT("Sara"), TEXT("Matei"), TEXT("Daria"), TEXT("Luca") };
	const double RitmDificultate[] = { 0.84, 0.9, 0.95, 1.0 };
	const double LuminiPana = 5.0;              // cinci lumini rosii, una pe secunda
}

AVmaxGameMode::AVmaxGameMode()
{
	DefaultPawnClass = nullptr;      // kartul e deja asezat in nivel
	HUDClass = AVmaxHUD::StaticClass();
	PrimaryActorTick.bCanEverTick = true;
	PrimaryActorTick.TickGroup = TG_PostPhysics;   // dupa ce karturile au facut pasii de fizica
	PrimaryActorTick.bTickEvenWhenPaused = true;
}

FString AVmaxGameMode::NumeMod(EVmaxMod M)
{
	switch (M)
	{
	case EVmaxMod::ContraCronometru: return TEXT("Contra cronometru");
	case EVmaxMod::VMAX: return TEXT("VMAX");
	default: return TEXT("Cursa");
	}
}

void AVmaxGameMode::BeginPlay()
{
	Super::BeginPlay();
	if (UGameplayStatics::DoesSaveGameExist(VmaxJoc::FisierSetari, 0)) Setari = Cast<UVmaxSetari>(UGameplayStatics::LoadGameFromSlot(VmaxJoc::FisierSetari, 0));
	if (!Setari) Setari = Cast<UVmaxSetari>(UGameplayStatics::CreateSaveGameObject(UVmaxSetari::StaticClass()));
	ModCurent = (EVmaxMod)FMath::Clamp(Setari->Mod, 0, 2);
	AplicaSetari();
	Stare = EVmaxStare::Meniu;
}

void AVmaxGameMode::EndPlay(const EEndPlayReason::Type Reason)
{
	AscundeMeniul();
	Super::EndPlay(Reason);
}

AVmaxKartPawn* AVmaxGameMode::GasesteJucatorul()
{
	if (Jucatorul.IsValid()) return Jucatorul.Get();
	APlayerController* PC = GetWorld()->GetFirstPlayerController();
	if (!PC) return nullptr;
	AVmaxKartPawn* K = Cast<AVmaxKartPawn>(PC->GetPawn());
	if (!K)
	{
		for (TActorIterator<AVmaxKartPawn> It(GetWorld()); It; ++It)
		{
			if (!It->bPilotAutomat) { K = *It; break; }
		}
		if (!K)
		{
			FActorSpawnParameters P;
			P.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
			K = GetWorld()->SpawnActor<AVmaxKartPawn>(AVmaxKartPawn::StaticClass(), FTransform::Identity, P);
		}
		if (K) PC->Possess(K);
	}
	if (K && !K->GetSim()) return nullptr;     // inca nu a pornit
	Jucatorul = K;
	if (K)
	{
		K->NumePilot = TEXT("Tu");
		// karturile puse de mana in nivel (adversari vechi) fac loc celor din meniu
		for (TActorIterator<AVmaxKartPawn> It(GetWorld()); It; ++It) if (*It != K) It->Destroy();
		Toate.Reset();
		Toate.Add(K);
		SeteazaKart(K);
		K->AseazaPeGrila(4.0, 0.0);
		K->bInghetat = true;
		K->bVitrina = true;
		ArataMeniul((int32)EVmaxPagina::Principal);
	}
	return K;
}

void AVmaxGameMode::SeteazaKart(AVmaxKartPawn* K)
{
	if (!K || !Setari) return;
	K->bAsistat = Setari->bAsistat;
	K->Camera = (EVmaxCamera)FMath::Clamp(Setari->Camera, 0, 3);
	K->FovGoPro = Setari->FovGoPro;
	K->bLentilaGoPro = Setari->bLentila;
	K->Tremur = Setari->Tremur;
	K->bMotionBlur = Setari->bNeclaritate;
	if (FVmaxSim* S = K->GetSim()) S->bCameraNoua = true;
}

void AVmaxGameMode::AplicaSetari()
{
	if (!Setari) return;
	if (UGameUserSettings* G = GEngine ? GEngine->GetGameUserSettings() : nullptr)
	{
		G->SetOverallScalabilityLevel(FMath::Clamp(Setari->Calitate, 0, 4));
		G->SetVSyncEnabled(Setari->bVSync);
		G->SetFrameRateLimit((float)Setari->LimitaFps);
		G->ApplyNonResolutionSettings();
	}
	auto Cv = [](const TCHAR* Nume, float V)
	{
		if (IConsoleVariable* C = IConsoleManager::Get().FindConsoleVariable(Nume)) C->Set(V, ECVF_SetByCode);
	};
	Cv(TEXT("r.ScreenPercentage"), (float)FMath::Clamp(Setari->Rezolutie, 40, 100));
	Cv(TEXT("r.MotionBlurQuality"), Setari->bNeclaritate ? 4.f : 0.f);
	// calitatea maxima: reflexii si lumina cu ray tracing la rezolutie intreaga
	const bool bSus = Setari->Calitate >= 3;
	Cv(TEXT("r.Lumen.Reflections.DownsampleFactor"), bSus ? 1.f : 2.f);
	Cv(TEXT("r.Lumen.Reflections.MaxRoughnessToTrace"), bSus ? 0.55f : 0.4f);
	Cv(TEXT("r.Lumen.TranslucencyReflections.FrontLayer.Enable"), bSus ? 1.f : 0.f);
	// lumina volumetrica (aerul din hala) de la calitate medie in sus; mai fina la calitate mare
	Cv(TEXT("r.VolumetricFog"), Setari->Calitate >= 2 ? 1.f : 0.f);
	Cv(TEXT("r.VolumetricFog.GridPixelSize"), bSus ? 8.f : 16.f);
	Cv(TEXT("r.VolumetricFog.GridSizeZ"), bSus ? 96.f : 64.f);
	// reflexia planara a podelei deseneaza scena inca o data: doar la calitatea cea mai mare
	const bool bPlanar = Setari->Calitate >= 4;
	for (TActorIterator<APlanarReflection> It(GetWorld()); It; ++It)
		if (UPlanarReflectionComponent* R = It->GetPlanarReflectionComponent()) R->SetVisibility(bPlanar);
	for (const TWeakObjectPtr<AVmaxKartPawn>& K : Toate) if (K.IsValid() && !K->bPilotAutomat) SeteazaKart(K.Get());
}

void AVmaxGameMode::SalveazaSetari()
{
	if (Setari) UGameplayStatics::SaveGameToSlot(Setari, VmaxJoc::FisierSetari, 0);
}

void AVmaxGameMode::CameraSchimbata(EVmaxCamera C)
{
	if (Setari) { Setari->Camera = (int32)C; SalveazaSetari(); }
	if (AVmaxKartPawn* K = Jucator()) SeteazaKart(K);
}

int32 AVmaxGameMode::TureTotal() const
{
	return ModCurent == EVmaxMod::ContraCronometru ? 0 : (Setari ? FMath::Clamp(Setari->Ture, 1, 50) : 5);
}

void AVmaxGameMode::CurataAdversari()
{
	for (const TWeakObjectPtr<AVmaxKartPawn>& A : Adversari) if (A.IsValid()) A->Destroy();
	Adversari.Reset();
	Toate.Reset();
	if (Jucatorul.IsValid()) Toate.Add(Jucatorul);
}

void AVmaxGameMode::PornesteCursa(EVmaxMod Mod)
{
	AVmaxKartPawn* J = Jucator();
	if (!J) return;
	UGameplayStatics::SetGamePaused(this, false);
	ModCurent = Mod;
	if (Setari) { Setari->Mod = (int32)Mod; SalveazaSetari(); }
	CurataAdversari();
	J->bPilotAutomat = false;
	J->bVitrina = false;
	J->bBoostNelimitat = Mod == EVmaxMod::VMAX;
	J->FisierRecord = Mod == EVmaxMod::VMAX ? TEXT("VMAX_Record_VMAX") : TEXT("VMAX_Record");
	SeteazaKart(J);
	J->IncarcaRecord();
	AscundeMeniul();
	if (Mod == EVmaxMod::ContraCronometru)
	{
		J->Reia();
		J->bInghetat = false;
		J->PornesteCronometrul();
		Stare = EVmaxStare::Cursa;
		TimpVerde = 10.0;
		return;
	}
	const int32 N = Setari ? FMath::Clamp(Setari->Adversari, 0, 11) : 5;
	const double Ritm = VmaxJoc::RitmDificultate[Setari ? FMath::Clamp(Setari->Dificultate, 0, 3) : 1];
	auto Grila = [](int32 Loc, double& Metri, double& Lateral) { Metri = 3.5 + Loc * 3.3; Lateral = (Loc % 2 == 0) ? -1.35 : 1.35; };
	TArray<int32> Ordine;
	for (int32 i = 0; i < N; i++) Ordine.Add(i);
	for (int32 i = Ordine.Num() - 1; i > 0; i--) Ordine.Swap(i, FMath::RandRange(0, i));
	for (int32 i = 0; i < N; i++)
	{
		FTransform T = J->GetActorTransform();
		AVmaxKartPawn* A = GetWorld()->SpawnActorDeferred<AVmaxKartPawn>(AVmaxKartPawn::StaticClass(), T, nullptr, nullptr, ESpawnActorCollisionHandlingMethod::AlwaysSpawn);
		if (!A) continue;
		A->bPilotAutomat = true;
		// cei mai rapizi pleaca din spate: o cursa cu depasiri, nu o procesiune
		A->Ritm = (float)FMath::Clamp(Ritm - 0.035 + 0.07 * (double)i / FMath::Max(1, N - 1) + FMath::FRandRange(-0.01, 0.01), 0.6, 1.04);
		A->bBoostNelimitat = Mod == EVmaxMod::VMAX;
		A->NumePilot = VmaxJoc::Nume[Ordine[i] % UE_ARRAY_COUNT(VmaxJoc::Nume)];
		A->Camera = EVmaxCamera::Aproape;
		UGameplayStatics::FinishSpawningActor(A, T);
		double Metri, Lateral;
		Grila(i, Metri, Lateral);
		A->AseazaPeGrila(Metri, Lateral);
		A->bInghetat = true;
		Adversari.Add(A);
		Toate.Add(A);
	}
	double Metri, Lateral;
	Grila(N, Metri, Lateral);
	J->AseazaPeGrila(Metri, Lateral);
	J->bInghetat = true;
	Stare = EVmaxStare::Numaratoare;
	TimpNumaratoare = -1.0;
	IntarziereVerde = FMath::FRandRange(0.4, 1.6);
	TimpVerde = 0.0;
}

void AVmaxGameMode::Reporneste()
{
	if (Stare == EVmaxStare::Meniu) return;
	PornesteCursa(ModCurent);
}

void AVmaxGameMode::Pauza()
{
	if (Stare != EVmaxStare::Cursa && Stare != EVmaxStare::Numaratoare) return;
	StareInaintePauza = Stare;
	Stare = EVmaxStare::Pauza;
	UGameplayStatics::SetGamePaused(this, true);
	ArataMeniul((int32)EVmaxPagina::Pauza);
}

void AVmaxGameMode::Continua()
{
	if (Stare != EVmaxStare::Pauza) return;
	Stare = StareInaintePauza;
	AscundeMeniul();
	UGameplayStatics::SetGamePaused(this, false);
}

void AVmaxGameMode::InapoiLaMeniu()
{
	UGameplayStatics::SetGamePaused(this, false);
	CurataAdversari();
	Stare = EVmaxStare::Meniu;
	if (AVmaxKartPawn* J = Jucator())
	{
		J->bPilotAutomat = false;
		J->bBoostNelimitat = false;
		J->AseazaPeGrila(4.0, 0.0);
		J->bInghetat = true;
		J->bVitrina = true;
	}
	ArataMeniul((int32)EVmaxPagina::Principal);
}

void AVmaxGameMode::Iesire()
{
	SalveazaSetari();
	UKismetSystemLibrary::QuitGame(this, GetWorld()->GetFirstPlayerController(), EQuitPreference::Quit, false);
}

void AVmaxGameMode::ArataMeniul(int32 Pagina)
{
	UGameViewportClient* V = GetWorld()->GetGameViewport();
	APlayerController* PC = GetWorld()->GetFirstPlayerController();
	if (!V || !PC) return;
	if (!Meniu.IsValid())
	{
		Meniu = SNew(SVmaxMeniu).Mod(this);
		Invelis = SNew(SWeakWidget).PossiblyNullContent(Meniu);
		V->AddViewportWidgetContent(Invelis.ToSharedRef(), 50);
	}
	Meniu->ArataPagina((EVmaxPagina)Pagina);
	FInputModeUIOnly M;
	M.SetWidgetToFocus(Meniu);
	M.SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock);
	PC->SetInputMode(M);
	PC->bShowMouseCursor = true;
	FSlateApplication::Get().SetKeyboardFocus(Meniu, EFocusCause::SetDirectly);
}

void AVmaxGameMode::AscundeMeniul()
{
	UWorld* W = GetWorld();
	if (Invelis.IsValid() && W && W->GetGameViewport()) W->GetGameViewport()->RemoveViewportWidgetContent(Invelis.ToSharedRef());
	Invelis.Reset();
	Meniu.Reset();
	if (APlayerController* PC = W ? W->GetFirstPlayerController() : nullptr)
	{
		PC->SetInputMode(FInputModeGameOnly());
		PC->bShowMouseCursor = false;
		if (FSlateApplication::IsInitialized()) FSlateApplication::Get().SetAllUserFocusToGameViewport();
	}
}

int32 AVmaxGameMode::LuminiAprinse() const
{
	if (Stare != EVmaxStare::Numaratoare) return 0;
	return FMath::Clamp(FMath::FloorToInt32(TimpNumaratoare) + 1, 0, 5);
}

TArray<FVmaxLoc> AVmaxGameMode::Clasament() const
{
	struct FRand { FVmaxLoc L; double P; };
	TArray<FRand> R;
	for (const TWeakObjectPtr<AVmaxKartPawn>& K : Toate)
	{
		if (!K.IsValid()) continue;
		FRand X;
		X.L.Nume = K->NumePilot;
		X.L.Tur = K->Tur;
		X.L.bJucator = K == Jucatorul;
		X.L.bTerminat = K->bTerminat;
		X.L.Timp = K->bTerminat ? K->TimpFinal : K->TimpCursa;
		X.L.CelMaiBun = K->CelMaiBunCursa;
		X.P = K->Progres();
		R.Add(X);
	}
	R.Sort([](const FRand& A, const FRand& B)
	{
		if (A.L.bTerminat != B.L.bTerminat) return A.L.bTerminat;
		if (A.L.bTerminat) return A.L.Timp < B.L.Timp;
		return A.P > B.P;
	});
	TArray<FVmaxLoc> O;
	for (const FRand& X : R) O.Add(X.L);
	return O;
}

void AVmaxGameMode::ActualizeazaPozitii()
{
	const TArray<FVmaxLoc> C = Clasament();
	for (const TWeakObjectPtr<AVmaxKartPawn>& K : Toate)
	{
		if (!K.IsValid()) continue;
		for (int32 i = 0; i < C.Num(); i++) if (C[i].Nume == K->NumePilot) { K->Pozitie = i + 1; break; }
	}
}

// Karturile se lovesc intre ele: corectam pozitia si viteza in simularea fiecaruia
void AVmaxGameMode::Coliziuni()
{
	const vmax::World& W = VmaxIntern::Pista();
	for (int32 i = 0; i < Toate.Num(); i++)
	{
		AVmaxKartPawn* A = Toate[i].Get();
		if (!A || !A->GetSim()) continue;
		for (int32 j = i + 1; j < Toate.Num(); j++)
		{
			AVmaxKartPawn* B = Toate[j].Get();
			if (!B || !B->GetSim()) continue;
			FVmaxSim &SA = *A->GetSim(), &SB = *B->GetSim();
			const double ax = SA.K.x, az = SA.K.z, bx = SB.K.x, bz = SB.K.z;
			if (vmax::CollideKarts(W, SA.K, SB.K))
			{
				SA.Inainte.x += SA.K.x - ax; SA.Inainte.z += SA.K.z - az;
				SB.Inainte.x += SB.K.x - bx; SB.Inainte.z += SB.K.z - bz;
				A->ConfirmaPozitia(); B->ConfirmaPozitia();
			}
		}
	}
}

// Adversarii ies de pe linia ideala ca sa depaseasca un kart lent din fata, apoi revin
void AVmaxGameMode::BenziAdversari(float Dt)
{
	const vmax::World& W = VmaxIntern::Pista();
	for (const TWeakObjectPtr<AVmaxKartPawn>& AP : Adversari)
	{
		AVmaxKartPawn* A = AP.Get();
		if (!A || !A->GetSim()) continue;
		FVmaxSim& S = *A->GetSim();
		double Tinta = 0.0, Cel = 1e9;
		const double PA = A->Progres();
		for (const TWeakObjectPtr<AVmaxKartPawn>& BP : Toate)
		{
			const AVmaxKartPawn* B = BP.Get();
			if (!B || B == A || !B->GetSim()) continue;
			const vmax::Kart& KB = B->GetSim()->K;
			const double Dist = B->Progres() - PA;
			if (Dist <= 0.5 || Dist > 9.0 || Dist >= Cel) continue;
			const double Sep = KB.d - S.K.d;
			if (FMath::Abs(Sep) > 1.5 || KB.vF > S.K.vF + 0.3) continue;
			Cel = Dist;
			const double Linie = W.line[S.K.idx];
			const double Partea = (KB.d > 0.0) ? -1.0 : 1.0;      // trece pe partea cu mai mult loc
			Tinta = FMath::Clamp(KB.d + Partea * 1.7, -(W.HW - 0.8), W.HW - 0.8) - Linie;
		}
		const double Rata = 1.3 * Dt;
		S.Banda += FMath::Clamp(Tinta - S.Banda, -Rata, Rata);
	}
}

void AVmaxGameMode::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (!Jucatorul.IsValid() && !GasesteJucatorul()) return;
	if (Stare == EVmaxStare::Pauza || Stare == EVmaxStare::Meniu) return;
	AVmaxKartPawn* J = Jucator();
	if (Stare == EVmaxStare::Numaratoare)
	{
		ActualizeazaPozitii();
		TimpNumaratoare += DeltaSeconds;
		if (TimpNumaratoare >= VmaxJoc::LuminiPana + IntarziereVerde)
		{
			Stare = EVmaxStare::Cursa;
			TimpVerde = 0.0;
			for (const TWeakObjectPtr<AVmaxKartPawn>& K : Toate) if (K.IsValid()) { K->bInghetat = false; K->PornesteCronometrul(); }
		}
		return;
	}
	TimpVerde += DeltaSeconds;
	Coliziuni();
	BenziAdversari(DeltaSeconds);
	const int32 Ture = TureTotal();
	if (Ture > 0)
	{
		for (const TWeakObjectPtr<AVmaxKartPawn>& K : Toate)
		{
			if (!K.IsValid() || K->bTerminat || K->Tur <= Ture) continue;
			K->bTerminat = true;
			K->TimpFinal = K->TimpCursa;
			if (K->bPilotAutomat) K->Ritm = FMath::Min(K->Ritm, 0.8f);         // tur de racire
		}
	}
	ActualizeazaPozitii();
	if (Stare == EVmaxStare::Cursa && J && J->bTerminat)
	{
		J->bPilotAutomat = true;              // kartul tau face singur turul de racire
		J->Ritm = 0.78f;
		Stare = EVmaxStare::Final;
		TimpVerde = -2.5;                     // rezultatele apar dupa cateva secunde
	}
	if (Stare == EVmaxStare::Final && TimpVerde >= 0.0 && !Meniu.IsValid())
	{
		ArataMeniul((int32)EVmaxPagina::Final);
	}
}
