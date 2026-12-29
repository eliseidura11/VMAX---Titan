#include "VmaxKartPawn.h"
#include "VmaxGameMode.h"
#include "VmaxSim.h"
#include "Camera/CameraComponent.h"
#include "Components/PoseableMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialInstanceDynamic.h"

DEFINE_LOG_CATEGORY_STATIC(LogVmax, Log, All);

// Constantele stau intr-un spatiu de nume propriu: numele globale scurte (Slot, de exemplu) se ciocnesc cu cele din Unreal (C4459).
namespace VmaxIntern
{
	const double PasFix = 1.0 / 120.0;
	const FVector Butuc(6.759, 0.0, 54.282);                                       // centrul volanului, in cm fata de kart
	const FVector AxaVolan = FVector(0.99982, 0.0, -0.01914).GetSafeNormal();
	const FVector PozitieRoata[4] = { {52.27, -49.6, 14.47}, {52.27, 49.6, 14.47}, {-58.58, -49.6, 15.14}, {-58.58, 49.6, 15.14} };
	const double RazaRoata[4] = { 0.1447, 0.1447, 0.1514, 0.1514 };
	const FVector PozitieCasca(-54.94, 0.0, 76.3);
	const FVector Sold(-33.5, 0.0, 29.0);                                           // pilotul se lasa pe spate in jurul soldului
	const FVector ButonPeVolan(-0.95, 10.65, 6.5);                                 // butonul verde, in coordonatele volanului (din model)
	const FVector Ochii(-56.0, 0.0, 100.0);
	const FVector MontajGoPro(-50.0, 0.0, 106.0);                                  // camera prinsa sus pe casca
	const double GrosimeAsfalt = 0.03;                                             // asfaltul e modelat la 3 cm peste axul pistei
	const double RaportVolan = 2.6;                                                // volanul se roteste de 2.6 ori mai mult decat rotile

	static UStaticMeshComponent* Piesa(AActor* A, USceneComponent* Parinte, const TCHAR* Nume, const FVector& P)
	{
		UStaticMeshComponent* C = A->CreateDefaultSubobject<UStaticMeshComponent>(Nume);
		C->SetupAttachment(Parinte);
		C->SetRelativeLocation(P);
		C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		return C;
	}
	// arc cu amortizor, pas exact pentru orice durata de cadru
	static void Arc(double& X, double& V, double Tinta, double Omega, double Zeta, double Dt)
	{
		const int N = FMath::Clamp(FMath::CeilToInt(Dt / 0.004), 1, 30);
		const double H = Dt / N;
		for (int i = 0; i < N; i++) { V += (-2.0 * Zeta * Omega * V - Omega * Omega * (X - Tinta)) * H; X += V * H; }
	}
	static double Zgomot(double T) { return FMath::PerlinNoise1D((float)FMath::Fmod(T, 4096.0)); }
}

AVmaxKartPawn::AVmaxKartPawn()
{
	PrimaryActorTick.bCanEverTick = true;
	PrimaryActorTick.TickGroup = TG_PrePhysics;
	Baza = CreateDefaultSubobject<USceneComponent>(TEXT("Baza"));
	SetRootComponent(Baza);
	Sasiu = CreateDefaultSubobject<USceneComponent>(TEXT("Sasiu"));
	Sasiu->SetupAttachment(Baza);
	Caroserie = VmaxIntern::Piesa(this, Sasiu, TEXT("Caroserie"), FVector::ZeroVector);
	const TCHAR* NumeRoti[4] = { TEXT("Roata_FS"), TEXT("Roata_FD"), TEXT("Roata_SS"), TEXT("Roata_SD") };
	for (int32 i = 0; i < 4; i++) Roti.Add(VmaxIntern::Piesa(this, Baza, NumeRoti[i], VmaxIntern::PozitieRoata[i]));
	Volan = VmaxIntern::Piesa(this, Sasiu, TEXT("Volan"), VmaxIntern::Butuc);
	ButonBoost = VmaxIntern::Piesa(this, Volan, TEXT("ButonBoost"), VmaxIntern::ButonPeVolan);
	ButonBoost->SetRelativeRotation(FRotator(-90.0, 0.0, 0.0));                    // cilindrul are axa pe Z; il culcam pe axa volanului
	ButonBoost->SetRelativeScale3D(FVector(0.0185, 0.0185, 0.0045));
	ButonBoost->CastShadow = false;
	Pilot = CreateDefaultSubobject<USceneComponent>(TEXT("Pilot"));
	Pilot->SetupAttachment(Sasiu);
	Trunchi = VmaxIntern::Piesa(this, Pilot, TEXT("Trunchi"), FVector::ZeroVector);
	Picioare = VmaxIntern::Piesa(this, Pilot, TEXT("Picioare"), FVector::ZeroVector);
	Casca = VmaxIntern::Piesa(this, Pilot, TEXT("Casca"), VmaxIntern::PozitieCasca);
	Trunchi->bCastHiddenShadow = true;
	Casca->bCastHiddenShadow = true;
	Brate = CreateDefaultSubobject<UPoseableMeshComponent>(TEXT("Brate"));
	Brate->SetupAttachment(Pilot);
	Brate->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Ochi = CreateDefaultSubobject<UCameraComponent>(TEXT("Ochi"));
	Ochi->SetupAttachment(Baza);
	Ochi->SetRelativeLocation(FVector(-310.0, 0.0, 145.0));
	Ochi->bConstrainAspectRatio = false;
	bUseControllerRotationYaw = false;
}

void AVmaxKartPawn::IncarcaModele()
{
	auto Pune = [](UStaticMeshComponent* C, const TCHAR* Cale)
	{
		if (!C || C->GetStaticMesh()) return;
		if (UStaticMesh* M = LoadObject<UStaticMesh>(nullptr, Cale)) C->SetStaticMesh(M);
		else UE_LOG(LogVmax, Warning, TEXT("Lipseste modelul %s. Ruleaza intai meniul VMAX > Construieste hala."), Cale);
	};
	Pune(Caroserie, TEXT("/Game/VMAX/Kart/Kart_Caroserie.Kart_Caroserie"));
	const TCHAR* CaiRoti[4] = { TEXT("/Game/VMAX/Kart/Kart_Roata_FS.Kart_Roata_FS"), TEXT("/Game/VMAX/Kart/Kart_Roata_FD.Kart_Roata_FD"),
		TEXT("/Game/VMAX/Kart/Kart_Roata_SS.Kart_Roata_SS"), TEXT("/Game/VMAX/Kart/Kart_Roata_SD.Kart_Roata_SD") };
	for (int32 i = 0; i < Roti.Num() && i < 4; i++) Pune(Roti[i], CaiRoti[i]);
	Pune(Volan, TEXT("/Game/VMAX/Kart/Kart_Volan.Kart_Volan"));
	Pune(ButonBoost, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	const UMaterialInterface* MB = ButonBoost ? ButonBoost->GetMaterial(0) : nullptr;
	if (ButonBoost && (!MB || !MB->GetName().StartsWith(TEXT("M_Buton"))))
	{
		if (UMaterialInterface* M = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/VMAX/Materiale/M_Buton_Boost.M_Buton_Boost"))) ButonBoost->SetMaterial(0, M);
	}
	Pune(Trunchi, TEXT("/Game/VMAX/Pilot/Pilot_Trunchi.Pilot_Trunchi"));
	Pune(Picioare, TEXT("/Game/VMAX/Pilot/Pilot_Picioare.Pilot_Picioare"));
	Pune(Casca, TEXT("/Game/VMAX/Pilot/Pilot_Casca.Pilot_Casca"));
	if (Brate && !Brate->GetSkinnedAsset())
	{
		if (USkeletalMesh* M = LoadObject<USkeletalMesh>(nullptr, TEXT("/Game/VMAX/Pilot/Pilot_Brate.Pilot_Brate"))) Brate->SetSkinnedAssetAndUpdate(M);
	}
	AseazaPilotul();
}

// Trunchiul si casca se lasa pe spate in jurul soldului: pilotul sta in scaun, nu aplecat peste volan
FTransform AVmaxKartPawn::Postura() const
{
	const FQuat R(FRotator(PilotPeSpate, 0.0, 0.0));
	return FTransform(-VmaxIntern::Sold) * FTransform(R) * FTransform(VmaxIntern::Sold + FVector(0.0, 0.0, PilotPeSpate * 0.15));
}

void AVmaxKartPawn::AseazaPilotul()
{
	const FTransform P = Postura();
	if (Trunchi) Trunchi->SetRelativeTransform(P);
	if (Casca) Casca->SetRelativeTransform(FTransform(VmaxIntern::PozitieCasca) * P);
}

void AVmaxKartPawn::OnConstruction(const FTransform& Transform)
{
	Super::OnConstruction(Transform);
	IncarcaModele();
}

void AVmaxKartPawn::BeginPlay()
{
	Super::BeginPlay();
	IncarcaModele();
	Sim = MakeShared<FVmaxSim>();
	Sim->Pilot = vmax::MakeRefDriver(VmaxIntern::Pista(), vmax::SpecRSX2(), Ritm);
	if (Brate && Brate->GetSkinnedAsset())
	{
		const TCHAR* Parte[2] = { TEXT("L"), TEXT("R") };
		bool bBun = true;
		for (int32 i = 0; i < 2; i++)
		{
			Sim->Brat0[i] = Brate->GetBoneTransformByName(FName(FString::Printf(TEXT("Arm_%s"), Parte[i])), EBoneSpaces::ComponentSpace);
			Sim->Antebrat0[i] = Brate->GetBoneTransformByName(FName(FString::Printf(TEXT("Forearm_%s"), Parte[i])), EBoneSpaces::ComponentSpace);
			Sim->Mana0[i] = Brate->GetBoneTransformByName(FName(FString::Printf(TEXT("Hand_%s"), Parte[i])), EBoneSpaces::ComponentSpace);
			const FVector U = Sim->Brat0[i].GetLocation();
			bBun &= FVector(U.X, FMath::Abs(U.Y), U.Z).Equals(FVector(-52.5, 17.5, 69.0), 4.0);
		}
		Sim->bBrate = bBun;
		if (!bBun) UE_LOG(LogVmax, Warning, TEXT("Scheletul bratelor are alte pozitii decat in model; mainile raman nemiscate pe volan."));
	}
	if (ButonBoost)
	{
		LuminaButon = ButonBoost->CreateDynamicMaterialInstance(0);
	}
	if (UMaterialInterface* L = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/VMAX/Materiale/PP_GoPro.PP_GoPro")))
	{
		Lentila = UMaterialInstanceDynamic::Create(L, this);
	}
	if (!bPilotAutomat && FisierRecord.IsEmpty() && !Cast<AVmaxGameMode>(GetWorld()->GetAuthGameMode())) FisierRecord = TEXT("VMAX_Record");
	IncarcaRecord();
	Reia();
}

void AVmaxKartPawn::IncarcaRecord()
{
	CelMaiBun = 0.f;
	if (!Sim) return;
	Sim->PuncteRecord.Reset();
	if (bPilotAutomat || FisierRecord.IsEmpty() || !UGameplayStatics::DoesSaveGameExist(FisierRecord, 0)) return;
	if (const UVmaxRecord* R = Cast<UVmaxRecord>(UGameplayStatics::LoadGameFromSlot(FisierRecord, 0))) { CelMaiBun = R->Timp; Sim->PuncteRecord = R->Puncte; }
}

void AVmaxKartPawn::ReseteazaCursa()
{
	if (!Sim) return;
	Sim->Rest = Sim->Timp = Sim->StartTur = Sim->Volan = Sim->Frana = 0;
	Sim->SInainte = Sim->K.sPos;
	Sim->Punct = 0;
	Sim->Puncte.Reset();
	Sim->bCameraNoua = true;
	Sim->Inainte = Sim->K;
	Tur = 0;
	TimpTur = UltimulTur = CelMaiBunCursa = TimpCursa = TimpFinal = 0.f;
	bAreDiferenta = bRecordNou = bTerminat = false;
	StartCursa = 0;
}

void AVmaxKartPawn::Reia()
{
	if (!Sim) return;
	const vmax::World& W = VmaxIntern::Pista();
	Sim->K.spec = &vmax::SpecRSX2();
	vmax::PlaceAt(W, Sim->K, vmax::Rnd(MetriFataDeStart / W.DS), 11.0);
	ReseteazaCursa();
}

void AVmaxKartPawn::AseazaPeGrila(double Metri, double Lateral)
{
	if (!Sim) return;
	Sim->K.spec = &vmax::SpecRSX2();
	vmax::PlaceGrid(VmaxIntern::Pista(), Sim->K, Metri, Lateral);
	ReseteazaCursa();
	AseazaKartul(1.0, 0.f);
}

void AVmaxKartPawn::PornesteCronometrul() { if (Sim) StartCursa = Sim->Timp; }
double AVmaxKartPawn::TimpSim() const { return Sim ? Sim->Timp : 0.0; }

double AVmaxKartPawn::Progres() const
{
	if (!Sim) return 0.0;
	const double L = VmaxIntern::Pista().LEN, S = Sim->K.sPos;
	if (Tur <= 0) return S > L * 0.5 ? S - L : S;
	return (Tur - 1) * L + S;
}

void AVmaxKartPawn::ConfirmaPozitia()
{
	if (Sim) Sim->SInainte = FMath::IsNearlyEqual(Sim->SInainte, Sim->K.sPos, 5.0) ? Sim->SInainte : Sim->K.sPos;
}

void AVmaxKartPawn::CitesteComenzi(float Dt)
{
	vmax::Input& C = Sim->Comenzi;
	APlayerController* PC = Cast<APlayerController>(GetController());
	if (!PC) { C = vmax::Input(); return; }
	AVmaxGameMode* GM = Cast<AVmaxGameMode>(GetWorld()->GetAuthGameMode());
	auto Apasat = [PC](const FKey& A, const FKey& B) { return PC->IsInputKeyDown(A) || PC->IsInputKeyDown(B); };
	if (PC->WasInputKeyJustPressed(EKeys::C) || PC->WasInputKeyJustPressed(EKeys::Gamepad_FaceButton_Top))
	{
		Camera = Camera == EVmaxCamera::GoPro ? EVmaxCamera::Cockpit : Camera == EVmaxCamera::Cockpit ? EVmaxCamera::Aproape : Camera == EVmaxCamera::Aproape ? EVmaxCamera::Departe : EVmaxCamera::GoPro;
		Sim->bCameraNoua = true;
		if (GM) GM->CameraSchimbata(Camera);
	}
	if (PC->WasInputKeyJustPressed(EKeys::T)) bAsistat = !bAsistat;
	if (PC->WasInputKeyJustPressed(EKeys::I) || PC->WasInputKeyJustPressed(EKeys::Gamepad_Special_Left))
		if (AVmaxHUD* Ecran = Cast<AVmaxHUD>(PC->GetHUD())) Ecran->bAjutor = !Ecran->bAjutor;
	if (PC->WasInputKeyJustPressed(EKeys::R) || PC->WasInputKeyJustPressed(EKeys::Gamepad_FaceButton_Right)) { if (GM) GM->Reporneste(); else Reia(); }
	if (GM && (PC->WasInputKeyJustPressed(EKeys::Escape) || PC->WasInputKeyJustPressed(EKeys::P) || PC->WasInputKeyJustPressed(EKeys::Gamepad_Special_Right))) GM->Pauza();

	double Tinta = (Apasat(EKeys::D, EKeys::Right) ? 1.0 : 0.0) - (Apasat(EKeys::A, EKeys::Left) ? 1.0 : 0.0);
	double Gaz = Apasat(EKeys::W, EKeys::Up) ? 1.0 : 0.0, Fr = Apasat(EKeys::S, EKeys::Down) ? 1.0 : 0.0;
	const double Axa = PC->GetInputAnalogKeyState(EKeys::Gamepad_LeftX);
	const bool bAnalog = FMath::Abs(Axa) > 0.08;
	if (bAnalog) Tinta = FMath::Sign(Axa) * FMath::Pow((FMath::Abs(Axa) - 0.08) / 0.92, 1.35);
	Gaz = FMath::Max(Gaz, (double)PC->GetInputAnalogKeyState(EKeys::Gamepad_RightTriggerAxis));
	Fr = FMath::Max(Fr, (double)PC->GetInputAnalogKeyState(EKeys::Gamepad_LeftTriggerAxis));
	const bool bButon = Apasat(EKeys::LeftShift, EKeys::Gamepad_FaceButton_Bottom) || Apasat(EKeys::SpaceBar, EKeys::RightShift);
	bButonBoost = bButon;
	C.boost = bButon;
	if (C.boost && Fr < 0.5) Gaz = 1.0;                                             // boost-ul accelereaza singur
	if (bAnalog) Sim->Volan += (Tinta - Sim->Volan) * FMath::Min(1.0, Dt * 24.0);
	else
	{
		// tastatura: volanul se misca progresiv; la viteza mare mai incet, ca o mana reala; revine mai repede la centru
		const double V = FMath::Abs(Sim->K.vF), Lent = FMath::GetMappedRangeValueClamped(FVector2D(5.0, 19.0), FVector2D(1.0, 0.7), V);
		const double Rata = ((Tinta == 0.0 || Tinta * Sim->Volan < 0.0) ? 13.0 : 7.5 * Lent) * Dt;
		Sim->Volan += FMath::Clamp(Tinta - Sim->Volan, -Rata, Rata);
	}
	Sim->Frana = Fr > Sim->Frana ? FMath::Min(Fr, Sim->Frana + Dt * 12.0) : Fr;
	C.steer = Sim->Volan; C.throttle = Gaz; C.brake = Sim->Frana; C.assist = bAsistat; C.raw = false;
}

void AVmaxKartPawn::PasDeFizica(double Dt)
{
	const vmax::World& W = VmaxIntern::Pista();
	vmax::Kart& K = Sim->K;
	if (bPilotAutomat)
	{
		Sim->Pilot.pace = Ritm;
		const bool bB = bBoostNelimitat ? true : vmax::RefBoost(K);
		Sim->Comenzi = vmax::Drive(W, K, Sim->Pilot, bB, Sim->Banda);
		bButonBoost = Sim->Comenzi.boost;
	}
	const vmax::Input& C = Sim->Comenzi;
	K.boosting = C.boost && (K.boost > 0 || bBoostNelimitat) && C.throttle > 0.2 && !(C.brake > 0.02);
	if (bBoostNelimitat) K.boost = K.spec->boost;
	K.impact *= FMath::Exp(-Dt * 10.0);
	vmax::Step(W, K, C, Dt, bBoostNelimitat);
	Sim->Timp += Dt;
	// trecerile se interpoleaza in interiorul pasului: timpul e exact la miime
	const double Delta = K.sPos - Sim->SInainte;
	if (Delta < -W.LEN / 2)
	{
		const double F = (W.LEN - Sim->SInainte) / FMath::Max(1e-6, Delta + W.LEN), Trecere = Sim->Timp - Dt * (1.0 - FMath::Clamp(F, 0.0, 1.0));
		if (Tur > 0 && Sim->Punct == 5)
		{
			UltimulTur = (float)(Trecere - Sim->StartTur);
			if (CelMaiBunCursa <= 0.f || UltimulTur < CelMaiBunCursa) CelMaiBunCursa = UltimulTur;
			bAreDiferenta = CelMaiBun > 0.f;
			Diferenta = UltimulTur - CelMaiBun;
			bRecordNou = false;
			if (CelMaiBun <= 0.f || UltimulTur < CelMaiBun)
			{
				bRecordNou = CelMaiBun > 0.f;
				CelMaiBun = UltimulTur;
				Sim->PuncteRecord = Sim->Puncte;
				if (!bPilotAutomat && !FisierRecord.IsEmpty())
				{
					UVmaxRecord* R = Cast<UVmaxRecord>(UGameplayStatics::CreateSaveGameObject(UVmaxRecord::StaticClass()));
					if (R) { R->Timp = CelMaiBun; R->Puncte = Sim->Puncte; UGameplayStatics::SaveGameToSlot(R, FisierRecord, 0); }
				}
			}
		}
		Tur++;
		Sim->StartTur = Trecere;
		Sim->Punct = 0;
		Sim->Puncte.Reset();
		if (!bBoostNelimitat) K.boost = K.spec->boost;                              // boost-ul se umple la fiecare tur
	}
	else if (Tur > 0 && Sim->Punct < 5 && Delta > 0)
	{
		const double P = (Sim->Punct + 1) * W.LEN / 6.0;
		if (Sim->SInainte < P && K.sPos >= P)
		{
			const float T = (float)(Sim->Timp - Dt * (1.0 - (P - Sim->SInainte) / Delta) - Sim->StartTur);
			Sim->Puncte.Add(T);
			if (Sim->PuncteRecord.IsValidIndex(Sim->Punct)) { Diferenta = T - Sim->PuncteRecord[Sim->Punct]; bAreDiferenta = true; }
			Sim->Punct++;
		}
	}
	Sim->SInainte = K.sPos;
}

void AVmaxKartPawn::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (!Sim) return;
	if (!bPilotAutomat && !bVitrina) CitesteComenzi(DeltaSeconds);
	if (bInghetat)
	{
		Sim->Rest = 0;
		Sim->Inainte = Sim->K;
		if (bPilotAutomat) bButonBoost = false;
	}
	else
	{
		Sim->Rest = FMath::Min(Sim->Rest + (double)DeltaSeconds, 0.1);
		while (Sim->Rest >= VmaxIntern::PasFix) { Sim->Inainte = Sim->K; PasDeFizica(VmaxIntern::PasFix); Sim->Rest -= VmaxIntern::PasFix; }
	}
	AseazaKartul(Sim->Rest / VmaxIntern::PasFix, DeltaSeconds);
	MiscaCamera(DeltaSeconds);
	const vmax::Kart& K = Sim->K;
	VitezaKmh = (float)FMath::Abs(K.vF * 3.6);
	Boost = bBoostNelimitat ? 1.f : (float)(K.boost / FMath::Max(1e-3, K.spec->boost));
	bBoostActiv = K.boosting;
	TimpTur = Tur > 0 ? (float)(Sim->Timp - Sim->StartTur) : 0.f;
	if (!bTerminat && StartCursa > 0) TimpCursa = (float)(Sim->Timp - StartCursa);
}

void AVmaxKartPawn::AseazaKartul(double Alfa, float Dt)
{
	const vmax::Kart &A = Sim->Inainte, &K = Sim->K;
	const vmax::Sample& S = VmaxIntern::Pista().S[K.idx];
	const double X = FMath::Lerp(A.x, K.x, Alfa), Y = FMath::Lerp(A.y, K.y, Alfa), Z = FMath::Lerp(A.z, K.z, Alfa);
	const double H = A.h + FMath::FindDeltaAngleRadians(A.h, K.h) * Alfa;
	const double Ch = FMath::Cos(H), Sh = FMath::Sin(H), Lung = S.slope * (Ch * S.tx + Sh * S.tz), Lat = S.slope * (-Sh * S.tx + Ch * S.tz);
	const FRotator R(FMath::RadiansToDegrees(FMath::Atan(Lung)), FMath::RadiansToDegrees(H), -FMath::RadiansToDegrees(FMath::Atan(Lat)));
	SetActorLocationAndRotation(FVector(X, Z, Y + VmaxIntern::GrosimeAsfalt) * 100.0, R);        // axele web (x, y sus, z) -> Unreal (X, Y, Z sus)
	// sasiul se inclina putin din acceleratii: in fata la franare, in afara virajului
	if (Dt > 0.f)
	{
		VmaxIntern::Arc(Sim->Tangaj, Sim->TangajV, FMath::Clamp(K.ax / vmax::PG, -1.6, 1.0) * 1.1, 16.0, 0.45, Dt);
		VmaxIntern::Arc(Sim->Ruliu, Sim->RuliuV, -FMath::Clamp(K.ay / vmax::PG, -2.0, 2.0) * 0.9, 18.0, 0.4, Dt);
	}
	const double Bataie = K.kerb > 0 ? VmaxIntern::Zgomot(Sim->Timp * 31.0) * 0.35 * FMath::Min(1.0, FMath::Abs(K.vF) / 8.0) : 0.0;
	Sasiu->SetRelativeRotation(FRotator(Sim->Tangaj, 0.0, Sim->Ruliu + Bataie));
	Sim->RotFata = FMath::Fmod(Sim->RotFata + K.vF / VmaxIntern::RazaRoata[0] * Dt, UE_DOUBLE_TWO_PI);
	Sim->RotSpate = FMath::Fmod(Sim->RotSpate + K.w * vmax::WHEEL_R / VmaxIntern::RazaRoata[2] * Dt, UE_DOUBLE_TWO_PI);
	for (int32 i = 0; i < Roti.Num(); i++)
	{
		const FQuat Invartire(FVector::RightVector, i < 2 ? Sim->RotFata : Sim->RotSpate), Bracare(FVector::UpVector, i < 2 ? K.delta : 0.0);
		if (Roti[i]) Roti[i]->SetRelativeRotation(Bracare * Invartire);
	}
	// volanul: raport real de directie, mainile il urmaresc cu o mica intarziere
	const double Tinta = FMath::Clamp(K.delta * VmaxIntern::RaportVolan, -1.75, 1.75);
	Sim->UnghiVolan += (Tinta - Sim->UnghiVolan) * (1.0 - FMath::Exp(-Dt * 18.0));
	Volan->SetRelativeRotation(FQuat(VmaxIntern::AxaVolan, -Sim->UnghiVolan));                   // la dreapta = in sensul acelor de ceas, vazut de pilot
	// butonul verde: se apasa cand apesi boost si se aprinde cand boost-ul chiar merge
	Sim->Apasare += ((bButonBoost ? 1.0 : 0.0) - Sim->Apasare) * FMath::Min(1.0, Dt * 28.0);
	const double LuminaTinta = K.boosting ? 60.0 : bButonBoost ? 10.0 : 1.5;
	Sim->Lumina += (LuminaTinta - Sim->Lumina) * FMath::Min(1.0, Dt * 20.0);
	ButonBoost->SetRelativeLocation(VmaxIntern::ButonPeVolan + FVector(0.34 * Sim->Apasare, 0.0, 0.0));
	if (LuminaButon) LuminaButon->SetScalarParameterValue(TEXT("Lumina"), (float)Sim->Lumina);
	const bool bJucator = IsPlayerControlled() && !bVitrina;
	const bool bCockpit = bJucator && Camera == EVmaxCamera::Cockpit, bGoPro = bJucator && Camera == EVmaxCamera::GoPro;
	Casca->SetVisibility(!(bCockpit || bGoPro));
	Trunchi->SetVisibility(!bCockpit);
	MiscaBratele((float)-Sim->UnghiVolan, bCockpit);
}

// Palmele raman prinse de volan si se rotesc cu el; umerii stau pe loc, coatele se indoaie (cinematica inversa pe doua oase)
void AVmaxKartPawn::MiscaBratele(float Unghi, bool bCockpit)
{
	if (!Sim->bBrate) return;
	const TCHAR* Parte[2] = { TEXT("L"), TEXT("R") };
	const FQuat Q(VmaxIntern::AxaVolan, Unghi);
	const FTransform Post = Postura();
	for (int32 i = 0; i < 2; i++)
	{
		const FTransform &B0 = Sim->Brat0[i], &A0 = Sim->Antebrat0[i], &M0 = Sim->Mana0[i];
		const FVector U0 = B0.GetLocation(), C0 = A0.GetLocation(), P0 = M0.GetLocation();
		const double L1 = (C0 - U0).Size(), L2 = (P0 - C0).Size();
		FVector U = Post.TransformPosition(U0);
		// mana dreapta se intinde spre butonul verde cand apesi boost
		FVector Prindere = P0 - VmaxIntern::Butuc;
		FQuat Rasucire = FQuat::Identity;
		if (i == 1 && Sim->Apasare > 0.01)
		{
			Prindere += (VmaxIntern::ButonPeVolan - Prindere) * (0.22 * Sim->Apasare);
			Rasucire = FQuat(VmaxIntern::AxaVolan, -0.22 * Sim->Apasare);
		}
		const FVector P = VmaxIntern::Butuc + Q.RotateVector(Prindere);
		FVector D = P - U;
		double L = D.Size();
		D /= FMath::Max(L, 1e-3);
		if (L > L1 + L2 - 0.5) { U = P - D * (L1 + L2 - 0.5); L = L1 + L2 - 0.5; }  // umarul vine putin in fata, bratul nu se intinde
		const FVector D0 = (P0 - U0).GetSafeNormal();
		const FVector Pol0 = ((C0 - U0) - D0 * FVector::DotProduct(C0 - U0, D0)).GetSafeNormal();
		// coatele cad usor in jos si in afara, ca la un pilot relaxat
		const FVector Afara(0.0, FMath::Sign(U0.Y) * 0.35, -0.25);
		const FVector PolT = (Pol0 + Afara).GetSafeNormal();
		const FVector Pol = (PolT - D * FVector::DotProduct(PolT, D)).GetSafeNormal();
		const double Pe = (L1 * L1 - L2 * L2 + L * L) / (2.0 * L), In = FMath::Sqrt(FMath::Max(0.0, L1 * L1 - Pe * Pe));
		const FVector C = U + D * Pe + Pol * In;
		auto Roteste = [&](const FVector& Vechi, const FVector& Nou) { return FRotationMatrix::MakeFromXY(Nou, Pol).ToQuat() * FRotationMatrix::MakeFromXY(Vechi, Pol0).ToQuat().Inverse(); };
		auto Pune = [&](const TCHAR* Os, const FQuat& R, const FVector& Loc, const FVector& Scala)
		{
			Brate->SetBoneTransformByName(FName(FString::Printf(TEXT("%s_%s"), Os, Parte[i])), FTransform(R, Loc, Scala), EBoneSpaces::ComponentSpace);
		};
		Pune(TEXT("Arm"), Roteste(C0 - U0, C - U) * B0.GetRotation(), U, B0.GetScale3D());
		Pune(TEXT("Forearm"), Roteste(P0 - C0, P - C) * A0.GetRotation(), C, A0.GetScale3D());
		Pune(TEXT("Hand"), Q * Rasucire * M0.GetRotation(), P, M0.GetScale3D());
	}
}

// Camera GoPro prinsa pe casca: capul se misca in arcuri (franare, viraj, privirea spre apex) si vibreaza de la asfalt, borduri, lovituri
void AVmaxKartPawn::CameraGoPro(float Dt, FVector& Loc, FRotator& Privire)
{
	const vmax::Kart& K = Sim->K;
	Sim->TimpCamera += Dt;
	const double T = Sim->TimpCamera, V = FMath::Abs(K.vF), Sv = FMath::Clamp(V / 16.0, 0.0, 1.4) * Tremur;
	const double Ax = FMath::Clamp(K.ax / vmax::PG, -1.8, 1.2), Ay = FMath::Clamp(K.ay / vmax::PG, -2.2, 2.2);
	const FVector Tinta(Ax * 3.2, FMath::RadiansToDegrees(K.delta) * 0.55, Ay * 3.5);       // tangaj, giratie, ruliu
	if (Sim->bCameraNoua) { Sim->CapUnghi = Tinta; Sim->CapUnghiV = FVector::ZeroVector; }
	for (int32 a = 0; a < 3; a++) VmaxIntern::Arc(Sim->CapUnghi[a], Sim->CapUnghiV[a], Tinta[a], a == 1 ? 6.0 : 9.0, 0.7, Dt);
	Sim->Lovitura = FMath::Max(Sim->Lovitura * FMath::Exp(-Dt * 6.0), FMath::Min(4.0, K.impact * 0.9));
	const double Bord = K.kerb > 0 ? K.kerb * 0.3 * FMath::Min(1.0, V / 8.0) * Tremur : 0.0;
	using VmaxIntern::Zgomot;
	const double Pitch = Sim->CapUnghi.X + (Zgomot(T * 17.0) * 0.22 + Zgomot(T * 43.0 + 3.0) * 0.1) * Sv + Zgomot(T * 29.0 + 5.0) * (Bord + Sim->Lovitura * 0.8);
	const double Yaw = Sim->CapUnghi.Y + Zgomot(T * 9.0 + 11.0) * 0.12 * Sv + Zgomot(T * 21.0 + 2.0) * Sim->Lovitura * 0.5;
	const double Roll = Sim->CapUnghi.Z + Zgomot(T * 13.0 + 7.0) * 0.18 * Sv + Zgomot(T * 37.0 + 9.0) * (Bord * 0.7 + Sim->Lovitura * 0.6);
	const FTransform Kart = Sasiu->GetComponentTransform();
	const FVector Mont = Postura().TransformPosition(VmaxIntern::MontajGoPro) + FVector(0.0, 0.0, Zgomot(T * 19.0 + 1.0) * 0.3 * Sv);
	Loc = Kart.TransformPosition(Mont);
	const FQuat Q = Kart.GetRotation() * FQuat(FRotator(-19.0 + Pitch, Yaw, Roll));
	Privire = Q.Rotator();
}

void AVmaxKartPawn::AplicaImagine(bool bGoPro)
{
	FPostProcessSettings& P = Ochi->PostProcessSettings;
	Ochi->PostProcessBlendWeight = 1.f;
	P.WeightedBlendables.Array.Reset();
	if (bGoPro && bLentilaGoPro && Lentila) P.WeightedBlendables.Array.Add(FWeightedBlendable(1.f, Lentila));
	P.bOverride_SceneFringeIntensity = true;   P.SceneFringeIntensity = bGoPro ? 0.45f : 0.15f;
	P.bOverride_VignetteIntensity = bGoPro;    P.VignetteIntensity = 0.55f;
	P.bOverride_FilmGrainIntensity = true;     P.FilmGrainIntensity = bGoPro ? 0.06f : 0.02f;
	// color grading si bloom vin din volumul "Imagine" al nivelului (VMAX > Imagine); GoPro le accentueaza putin, ca o camera de actiune
	P.bOverride_ColorSaturation = bGoPro;      P.ColorSaturation = FVector4(1.0, 1.0, 1.0, 1.12);
	P.bOverride_ColorContrast = bGoPro;        P.ColorContrast = FVector4(1.0, 1.0, 1.0, 1.12);
	P.bOverride_MotionBlurAmount = true;       P.MotionBlurAmount = bMotionBlur ? (bGoPro ? 0.35f : 0.25f) : 0.f;
	P.bOverride_BloomIntensity = bGoPro;       P.BloomIntensity = 1.0f;
}

void AVmaxKartPawn::MiscaCamera(float Dt)
{
	if (!IsPlayerControlled() && !bVitrina) return;
	const vmax::Kart& K = Sim->K;
	const FTransform T = GetActorTransform();
	const double Yaw = GetActorRotation().Yaw;
	FVector Loc, Tinta;
	FRotator Privire;
	double FovV;                                                                     // unghi vertical, ca in jocul web
	bool bOrizontal = false;
	const bool bGoPro = !bVitrina && Camera == EVmaxCamera::GoPro;
	if (bVitrina)
	{
		// fundalul meniului: camera ocoleste incet kartul, joasa, ca intr-o prezentare
		Sim->Vitrina += Dt * 0.11;
		const FVector O = GetActorLocation();
		Loc = O + FVector(FMath::Cos(Sim->Vitrina), FMath::Sin(Sim->Vitrina), 0.0) * 330.0 + FVector(0.0, 0.0, 78.0 + 18.0 * FMath::Sin(Sim->Vitrina * 0.7));
		Privire = (O + FVector(0.0, 0.0, 42.0) - Loc).Rotation();
		FovV = 30.0;
		Sim->YawCamera = Yaw;
	}
	else if (bGoPro)
	{
		CameraGoPro(Dt, Loc, Privire);
		FovV = FovGoPro + (K.boosting ? 4.0 : 0.0) + FMath::Abs(K.vF) * 0.08;
		bOrizontal = true;
		Sim->YawCamera = Yaw;
	}
	else if (Camera == EVmaxCamera::Cockpit)
	{
		const FTransform S = Sasiu->GetComponentTransform();
		const FVector E = Postura().TransformPosition(VmaxIntern::Ochii);
		Loc = S.TransformPosition(E);
		Tinta = S.TransformPosition(E + FVector(700.0, 0.0, -180.0));
		FovV = 60.0 + (K.boosting ? 3.0 : 0.0) + FMath::Abs(K.vF) * 0.1;
		Privire = FRotationMatrix::MakeFromXZ(Tinta - Loc, S.GetUnitAxis(EAxis::Z)).Rotator();
		Sim->YawCamera = Yaw;
	}
	else
	{
		const bool bDeparte = Camera == EVmaxCamera::Departe;
		if (Sim->bCameraNoua) Sim->YawCamera = Yaw;
		Sim->YawCamera += FMath::FindDeltaAngleDegrees(Sim->YawCamera, Yaw) * (1.0 - FMath::Exp(-Dt * 7.0));
		const FVector Inainte = FRotator(0.0, Sim->YawCamera, 0.0).Vector(), O = GetActorLocation();
		Loc = O - Inainte * (bDeparte ? 460.0 : 310.0) + FVector(0.0, 0.0, bDeparte ? 205.0 : 145.0);
		Tinta = O + Inainte * 400.0 + FVector(0.0, 0.0, 55.0);
		FovV = 52.0 + (K.boosting ? 5.0 : 0.0) + FMath::Abs(K.vF) * 0.25;
		Privire = (Tinta - Loc).Rotation();
	}
	Sim->Fov = Sim->bCameraNoua ? FovV : Sim->Fov + (FovV - Sim->Fov) * FMath::Min(1.0, Dt * 3.0);
	if (Sim->bCameraNoua) AplicaImagine(bGoPro);
	Sim->bCameraNoua = false;
	double Raport = 16.0 / 9.0;                                                      // si pe monitor ultrawide se vede la fel de sus
	if (GEngine && GEngine->GameViewport)
	{
		FVector2D Ecran(0.0, 0.0);
		GEngine->GameViewport->GetViewportSize(Ecran);
		if (Ecran.X > 1.0 && Ecran.Y > 1.0) Raport = Ecran.X / Ecran.Y;
	}
	Ochi->SetWorldLocationAndRotation(Loc, Privire);
	const double Fov = bOrizontal ? Sim->Fov : FMath::RadiansToDegrees(2.0 * FMath::Atan(FMath::Tan(FMath::DegreesToRadians(Sim->Fov) * 0.5) * Raport));
	Ochi->SetFieldOfView((float)FMath::Clamp(Fov, 20.0, 170.0));
}
