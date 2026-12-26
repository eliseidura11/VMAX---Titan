#include "VmaxKartPawn.h"
#include "VmaxGameMode.h"
#include "Fizica/VmaxTrackData.h"
#include "Camera/CameraComponent.h"
#include "Components/PoseableMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/StaticMesh.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "Kismet/GameplayStatics.h"

DEFINE_LOG_CATEGORY_STATIC(LogVmax, Log, All);

// Constantele stau intr-un spatiu de nume propriu: numele globale scurte (Slot, de exemplu) se ciocnesc cu cele din Unreal (C4459).
namespace VmaxIntern
{
	const TCHAR* const FisierRecord = TEXT("VMAX_Record");
	const double PasFix = 1.0 / 120.0;
	const FVector Butuc(6.759, 0.0, 54.282);                                       // centrul volanului, in cm fata de kart
	const FVector AxaVolan = FVector(0.99982, 0.0, -0.01914).GetSafeNormal();
	const FVector PozitieRoata[4] = { {52.27, -49.6, 14.47}, {52.27, 49.6, 14.47}, {-58.58, -49.6, 15.14}, {-58.58, 49.6, 15.14} };
	const double RazaRoata[4] = { 0.1447, 0.1447, 0.1514, 0.1514 };
	const FVector PozitieCasca(-31.35, 0.0, 73.46);
	const double GrosimeAsfalt = 0.03;                                             // asfaltul e modelat la 3 cm peste axul pistei

	static const vmax::World& Pista() { static const vmax::World W = vmax::MakeWorld(); return W; }

	static UStaticMeshComponent* Piesa(AActor* A, USceneComponent* Parinte, const TCHAR* Nume, const FVector& P)
	{
		UStaticMeshComponent* C = A->CreateDefaultSubobject<UStaticMeshComponent>(Nume);
		C->SetupAttachment(Parinte);
		C->SetRelativeLocation(P);
		C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		return C;
	}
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
};

AVmaxKartPawn::AVmaxKartPawn()
{
	PrimaryActorTick.bCanEverTick = true;
	Baza = CreateDefaultSubobject<USceneComponent>(TEXT("Baza"));
	SetRootComponent(Baza);
	Caroserie = VmaxIntern::Piesa(this, Baza, TEXT("Caroserie"), FVector::ZeroVector);
	const TCHAR* NumeRoti[4] = { TEXT("Roata_FS"), TEXT("Roata_FD"), TEXT("Roata_SS"), TEXT("Roata_SD") };
	for (int32 i = 0; i < 4; i++) Roti.Add(VmaxIntern::Piesa(this, Baza, NumeRoti[i], VmaxIntern::PozitieRoata[i]));
	Volan = VmaxIntern::Piesa(this, Baza, TEXT("Volan"), VmaxIntern::Butuc);
	Trunchi = VmaxIntern::Piesa(this, Baza, TEXT("Trunchi"), FVector::ZeroVector);
	Picioare = VmaxIntern::Piesa(this, Baza, TEXT("Picioare"), FVector::ZeroVector);
	Casca = VmaxIntern::Piesa(this, Baza, TEXT("Casca"), VmaxIntern::PozitieCasca);
	Trunchi->bCastHiddenShadow = true;
	Casca->bCastHiddenShadow = true;
	Brate = CreateDefaultSubobject<UPoseableMeshComponent>(TEXT("Brate"));
	Brate->SetupAttachment(Baza);
	Brate->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Ochi = CreateDefaultSubobject<UCameraComponent>(TEXT("Ochi"));
	Ochi->SetupAttachment(Baza);
	Ochi->SetRelativeLocation(FVector(-310.0, 0.0, 145.0));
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
	Pune(Trunchi, TEXT("/Game/VMAX/Pilot/Pilot_Trunchi.Pilot_Trunchi"));
	Pune(Picioare, TEXT("/Game/VMAX/Pilot/Pilot_Picioare.Pilot_Picioare"));
	Pune(Casca, TEXT("/Game/VMAX/Pilot/Pilot_Casca.Pilot_Casca"));
	if (Brate && !Brate->GetSkinnedAsset())
	{
		if (USkeletalMesh* M = LoadObject<USkeletalMesh>(nullptr, TEXT("/Game/VMAX/Pilot/Pilot_Brate.Pilot_Brate"))) Brate->SetSkinnedAssetAndUpdate(M);
	}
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
			bBun &= FVector(U.X, FMath::Abs(U.Y), U.Z).Equals(FVector(-24.7, 18.3, 66.9), 4.0);
		}
		Sim->bBrate = bBun;
		if (!bBun) UE_LOG(LogVmax, Warning, TEXT("Scheletul bratelor are alte pozitii decat in model; mainile raman nemiscate pe volan."));
	}
	if (!bPilotAutomat && UGameplayStatics::DoesSaveGameExist(VmaxIntern::FisierRecord, 0))
	{
		if (const UVmaxRecord* R = Cast<UVmaxRecord>(UGameplayStatics::LoadGameFromSlot(VmaxIntern::FisierRecord, 0))) { CelMaiBun = R->Timp; Sim->PuncteRecord = R->Puncte; }
	}
	Reia();
}

void AVmaxKartPawn::Reia()
{
	if (!Sim) return;
	const vmax::World& W = VmaxIntern::Pista();
	vmax::PlaceAt(W, Sim->K, vmax::Rnd(MetriFataDeStart / W.DS), 11.0);
	Sim->Inainte = Sim->K;
	Sim->Rest = Sim->Timp = Sim->StartTur = Sim->Volan = Sim->Frana = 0;
	Sim->SInainte = Sim->K.sPos;
	Sim->Punct = 0;
	Sim->Puncte.Reset();
	Sim->bCameraNoua = true;
	Tur = 0;
	TimpTur = 0.f;
	bAreDiferenta = false;
}

void AVmaxKartPawn::CitesteComenzi(float Dt)
{
	vmax::Input& C = Sim->Comenzi;
	const APlayerController* PC = Cast<APlayerController>(GetController());
	if (!PC) { C = vmax::Input(); return; }
	auto Apasat = [PC](const FKey& A, const FKey& B) { return PC->IsInputKeyDown(A) || PC->IsInputKeyDown(B); };
	if (PC->WasInputKeyJustPressed(EKeys::C) || PC->WasInputKeyJustPressed(EKeys::Gamepad_FaceButton_Top))
	{
		Camera = Camera == EVmaxCamera::Aproape ? EVmaxCamera::Departe : Camera == EVmaxCamera::Departe ? EVmaxCamera::Cockpit : EVmaxCamera::Aproape;
		Sim->bCameraNoua = true;
	}
	if (PC->WasInputKeyJustPressed(EKeys::T)) bAsistat = !bAsistat;
	if (PC->WasInputKeyJustPressed(EKeys::R) || PC->WasInputKeyJustPressed(EKeys::Gamepad_FaceButton_Right)) Reia();

	double Tinta = (Apasat(EKeys::D, EKeys::Right) ? 1.0 : 0.0) - (Apasat(EKeys::A, EKeys::Left) ? 1.0 : 0.0);
	double Gaz = Apasat(EKeys::W, EKeys::Up) ? 1.0 : 0.0, Fr = Apasat(EKeys::S, EKeys::Down) ? 1.0 : 0.0;
	const double Axa = PC->GetInputAnalogKeyState(EKeys::Gamepad_LeftX);
	const bool bAnalog = FMath::Abs(Axa) > 0.1;
	if (bAnalog) Tinta = FMath::Sign(Axa) * FMath::Pow((FMath::Abs(Axa) - 0.1) / 0.9, 1.5);
	Gaz = FMath::Max(Gaz, (double)PC->GetInputAnalogKeyState(EKeys::Gamepad_RightTriggerAxis));
	Fr = FMath::Max(Fr, (double)PC->GetInputAnalogKeyState(EKeys::Gamepad_LeftTriggerAxis));
	C.boost = Apasat(EKeys::LeftShift, EKeys::Gamepad_FaceButton_Bottom) || PC->IsInputKeyDown(EKeys::SpaceBar);
	if (C.boost && Fr < 0.5) Gaz = 1.0;                                             // boost-ul accelereaza singur
	// tastatura: volanul se misca cu viteza constanta, deci o apasare scurta inseamna o corectie mica
	if (bAnalog) Sim->Volan += (Tinta - Sim->Volan) * FMath::Min(1.0, Dt * 30.0);
	else
	{
		const double Rata = ((Tinta == 0.0 || Tinta * Sim->Volan < 0.0) ? 15.0 : 9.0) * Dt;
		Sim->Volan += FMath::Clamp(Tinta - Sim->Volan, -Rata, Rata);
	}
	Sim->Frana = Fr > Sim->Frana ? FMath::Min(Fr, Sim->Frana + Dt * 14.0) : Fr;
	C.steer = Sim->Volan; C.throttle = Gaz; C.brake = Sim->Frana; C.assist = bAsistat; C.raw = false;
}

void AVmaxKartPawn::PasDeFizica(double Dt)
{
	const vmax::World& W = VmaxIntern::Pista();
	vmax::Kart& K = Sim->K;
	if (bPilotAutomat) { Sim->Pilot.pace = Ritm; Sim->Comenzi = vmax::Drive(W, K, Sim->Pilot, vmax::RefBoost(K)); }
	const vmax::Input& C = Sim->Comenzi;
	K.boosting = C.boost && K.boost > 0 && C.throttle > 0.2 && !(C.brake > 0.02);
	vmax::Step(W, K, C, Dt);
	Sim->Timp += Dt;
	// trecerile se interpoleaza in interiorul pasului: timpul e exact la miime
	const double Delta = K.sPos - Sim->SInainte;
	if (Delta < -W.LEN / 2)
	{
		const double F = (W.LEN - Sim->SInainte) / FMath::Max(1e-6, Delta + W.LEN), Trecere = Sim->Timp - Dt * (1.0 - FMath::Clamp(F, 0.0, 1.0));
		if (Tur > 0 && Sim->Punct == 5)
		{
			UltimulTur = (float)(Trecere - Sim->StartTur);
			bAreDiferenta = CelMaiBun > 0.f;
			Diferenta = UltimulTur - CelMaiBun;
			if (CelMaiBun <= 0.f || UltimulTur < CelMaiBun)
			{
				CelMaiBun = UltimulTur;
				Sim->PuncteRecord = Sim->Puncte;
				if (!bPilotAutomat)
				{
					UVmaxRecord* R = Cast<UVmaxRecord>(UGameplayStatics::CreateSaveGameObject(UVmaxRecord::StaticClass()));
					if (R) { R->Timp = CelMaiBun; R->Puncte = Sim->Puncte; UGameplayStatics::SaveGameToSlot(R, VmaxIntern::FisierRecord, 0); }
				}
			}
		}
		Tur++;
		Sim->StartTur = Trecere;
		Sim->Punct = 0;
		Sim->Puncte.Reset();
		K.boost = K.spec->boost;                                                    // boost-ul se umple la fiecare tur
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
	if (!bPilotAutomat) CitesteComenzi(DeltaSeconds);
	Sim->Rest = FMath::Min(Sim->Rest + (double)DeltaSeconds, 0.1);
	while (Sim->Rest >= VmaxIntern::PasFix) { Sim->Inainte = Sim->K; PasDeFizica(VmaxIntern::PasFix); Sim->Rest -= VmaxIntern::PasFix; }
	AseazaKartul(Sim->Rest / VmaxIntern::PasFix, DeltaSeconds);
	MiscaCamera(DeltaSeconds);
	const vmax::Kart& K = Sim->K;
	VitezaKmh = (float)FMath::Abs(K.vF * 3.6);
	Boost = (float)(K.boost / FMath::Max(1e-3, K.spec->boost));
	bBoostActiv = K.boosting;
	TimpTur = Tur > 0 ? (float)(Sim->Timp - Sim->StartTur) : 0.f;
}

void AVmaxKartPawn::AseazaKartul(double Alfa, float Dt)
{
	const vmax::Kart &A = Sim->Inainte, &K = Sim->K;
	const vmax::Sample& S = VmaxIntern::Pista().S[K.idx];
	const double X = FMath::Lerp(A.x, K.x, Alfa), Y = FMath::Lerp(A.y, K.y, Alfa), Z = FMath::Lerp(A.z, K.z, Alfa), H = FMath::Lerp(A.h, K.h, Alfa);
	const double Ch = FMath::Cos(H), Sh = FMath::Sin(H), Lung = S.slope * (Ch * S.tx + Sh * S.tz), Lat = S.slope * (-Sh * S.tx + Ch * S.tz);
	const FRotator R(FMath::RadiansToDegrees(FMath::Atan(Lung)), FMath::RadiansToDegrees(H), -FMath::RadiansToDegrees(FMath::Atan(Lat)));
	SetActorLocationAndRotation(FVector(X, Z, Y + VmaxIntern::GrosimeAsfalt) * 100.0, R);        // axele web (x, y sus, z) -> Unreal (X, Y, Z sus)
	Sim->RotFata = FMath::Fmod(Sim->RotFata + K.vF / VmaxIntern::RazaRoata[0] * Dt, UE_DOUBLE_TWO_PI);
	Sim->RotSpate = FMath::Fmod(Sim->RotSpate + K.w * vmax::WHEEL_R / VmaxIntern::RazaRoata[2] * Dt, UE_DOUBLE_TWO_PI);
	for (int32 i = 0; i < Roti.Num(); i++)
	{
		const FQuat Invartire(FVector::RightVector, i < 2 ? Sim->RotFata : Sim->RotSpate), Bracare(FVector::UpVector, i < 2 ? K.delta : 0.0);
		if (Roti[i]) Roti[i]->SetRelativeRotation(Bracare * Invartire);
	}
	const double Tinta = FMath::Clamp(K.delta / 0.36, -1.3, 1.3) * 0.64;
	Sim->UnghiVolan += (Tinta - Sim->UnghiVolan) * (1.0 - FMath::Exp(-Dt * 15.0));
	Volan->SetRelativeRotation(FQuat(VmaxIntern::AxaVolan, -Sim->UnghiVolan));                   // la dreapta = in sensul acelor de ceas, vazut de pilot
	const bool bCockpit = Camera == EVmaxCamera::Cockpit && IsPlayerControlled();
	Casca->SetVisibility(!bCockpit);
	Trunchi->SetVisibility(!bCockpit);
	MiscaBratele((float)-Sim->UnghiVolan, bCockpit);
}

// Palmele raman prinse de volan si se rotesc cu el; umerii stau pe loc, coatele se indoaie (cinematica inversa pe doua oase)
void AVmaxKartPawn::MiscaBratele(float Unghi, bool bCockpit)
{
	if (!Sim->bBrate) return;
	const TCHAR* Parte[2] = { TEXT("L"), TEXT("R") };
	const FQuat Q(VmaxIntern::AxaVolan, Unghi);
	for (int32 i = 0; i < 2; i++)
	{
		const FTransform &B0 = Sim->Brat0[i], &A0 = Sim->Antebrat0[i], &M0 = Sim->Mana0[i];
		const FVector U0 = B0.GetLocation(), C0 = A0.GetLocation(), P0 = M0.GetLocation();
		const double L1 = (C0 - U0).Size(), L2 = (P0 - C0).Size();
		FVector U = bCockpit ? FVector(-40.0, FMath::Sign(U0.Y) * 20.0, 60.0) : U0;
		const FVector P = VmaxIntern::Butuc + Q.RotateVector(P0 - VmaxIntern::Butuc);
		FVector D = P - U;
		double L = D.Size();
		D /= FMath::Max(L, 1e-3);
		if (L > L1 + L2 - 0.5) { U = P - D * (L1 + L2 - 0.5); L = L1 + L2 - 0.5; }  // umarul vine putin in fata, bratul nu se intinde
		const FVector D0 = (P0 - U0).GetSafeNormal();
		const FVector Pol0 = ((C0 - U0) - D0 * FVector::DotProduct(C0 - U0, D0)).GetSafeNormal();
		const FVector Pol = (Pol0 - D * FVector::DotProduct(Pol0, D)).GetSafeNormal();
		const double Pe = (L1 * L1 - L2 * L2 + L * L) / (2.0 * L), In = FMath::Sqrt(FMath::Max(0.0, L1 * L1 - Pe * Pe));
		const FVector C = U + D * Pe + Pol * In;
		auto Roteste = [&](const FVector& Vechi, const FVector& Nou) { return FRotationMatrix::MakeFromXY(Nou, Pol).ToQuat() * FRotationMatrix::MakeFromXY(Vechi, Pol0).ToQuat().Inverse(); };
		auto Pune = [&](const TCHAR* Os, const FQuat& R, const FVector& Loc, const FVector& Scala)
		{
			Brate->SetBoneTransformByName(FName(FString::Printf(TEXT("%s_%s"), Os, Parte[i])), FTransform(R, Loc, Scala), EBoneSpaces::ComponentSpace);
		};
		Pune(TEXT("Arm"), Roteste(C0 - U0, C - U) * B0.GetRotation(), U, B0.GetScale3D());
		Pune(TEXT("Forearm"), Roteste(P0 - C0, P - C) * A0.GetRotation(), C, A0.GetScale3D());
		Pune(TEXT("Hand"), Q * M0.GetRotation(), P, M0.GetScale3D());
	}
}

void AVmaxKartPawn::MiscaCamera(float Dt)
{
	if (!IsPlayerControlled()) return;
	const vmax::Kart& K = Sim->K;
	const FTransform T = GetActorTransform();
	const double Yaw = GetActorRotation().Yaw;
	FVector Loc, Tinta;
	double FovV;                                                                     // unghi vertical, ca in jocul web
	if (Camera == EVmaxCamera::Cockpit)
	{
		Loc = T.TransformPosition(FVector(-44.0, 0.0, 87.2));
		Tinta = T.TransformPosition(FVector(656.0, 0.0, 87.2 - 126.0));
		FovV = 58.0 + (K.boosting ? 3.0 : 0.0) + FMath::Abs(K.vF) * 0.1;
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
	}
	Sim->Fov = Sim->bCameraNoua ? FovV : Sim->Fov + (FovV - Sim->Fov) * FMath::Min(1.0, Dt * 3.0);
	Sim->bCameraNoua = false;
	double Raport = 16.0 / 9.0;                                                      // si pe monitor ultrawide se vede la fel de sus
	if (GEngine && GEngine->GameViewport)
	{
		FVector2D Ecran(0.0, 0.0);
		GEngine->GameViewport->GetViewportSize(Ecran);
		if (Ecran.X > 1.0 && Ecran.Y > 1.0) Raport = Ecran.X / Ecran.Y;
	}
	const FRotator Privire = Camera == EVmaxCamera::Cockpit ? FRotationMatrix::MakeFromXZ(Tinta - Loc, T.GetUnitAxis(EAxis::Z)).Rotator() : (Tinta - Loc).Rotation();
	Ochi->SetWorldLocationAndRotation(Loc, Privire);
	Ochi->SetFieldOfView((float)FMath::RadiansToDegrees(2.0 * FMath::Atan(FMath::Tan(FMath::DegreesToRadians(Sim->Fov) * 0.5) * Raport)));
}
