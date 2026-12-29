#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "GameFramework/SaveGame.h"
#include "VmaxKartPawn.h"
#include "VmaxGameMode.generated.h"

class SVmaxMeniu;
class SWidget;

UENUM(BlueprintType)
enum class EVmaxMod : uint8
{
	ContraCronometru,   // singur pe pista, start lansat, record salvat
	Cursa,              // grila, numaratoare, adversari, ture
	VMAX                // cursa cu boost nelimitat pentru toti
};

UENUM(BlueprintType)
enum class EVmaxStare : uint8
{
	Meniu,
	Numaratoare,
	Cursa,
	Pauza,
	Final
};

/** Recordul tau, pastrat intre sesiuni */
UCLASS()
class VMAXKART_API UVmaxRecord : public USaveGame
{
	GENERATED_BODY()

public:
	UPROPERTY() float Timp = 0.f;
	UPROPERTY() TArray<float> Puncte;
};

/** Setarile jocului, pastrate intre sesiuni */
UCLASS()
class VMAXKART_API UVmaxSetari : public USaveGame
{
	GENERATED_BODY()

public:
	UPROPERTY() int32 Calitate = 3;          // 0 scazut .. 4 cinematic
	UPROPERTY() int32 Rezolutie = 100;       // procent din ecran (TSR completeaza restul)
	UPROPERTY() int32 LimitaFps = 0;         // 0 = fara limita
	UPROPERTY() bool bVSync = false;
	UPROPERTY() bool bNeclaritate = false;      // motion blur: oprit (intinde rotile si parapetii)
	UPROPERTY() int32 Camera = (int32)EVmaxCamera::GoPro;
	UPROPERTY() float FovGoPro = 112.f;
	UPROPERTY() bool bLentila = true;
	UPROPERTY() float Tremur = 1.f;
	UPROPERTY() bool bAsistat = true;
	UPROPERTY() int32 Adversari = 5;
	UPROPERTY() int32 Ture = 5;
	UPROPERTY() int32 Dificultate = 2;       // 0 usor .. 3 extrem
	UPROPERTY() int32 Mod = 1;
};

/** Un rand din clasament */
struct FVmaxLoc
{
	FString Nume;
	int32 Tur = 0;
	float Timp = 0.f, CelMaiBun = 0.f;
	bool bJucator = false, bTerminat = false;
};

/** Meniul, modurile de joc, adversarii, coliziunile dintre karturi si setarile */
UCLASS()
class VMAXKART_API AVmaxGameMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	AVmaxGameMode();
	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;
	virtual void Tick(float DeltaSeconds) override;

	// ---- comenzi din meniu si de la kart
	void PornesteCursa(EVmaxMod Mod);
	void Reporneste();
	void Pauza();
	void Continua();
	void InapoiLaMeniu();
	void Iesire();
	void CameraSchimbata(EVmaxCamera C);
	void AplicaSetari();
	void SalveazaSetari();

	UPROPERTY(BlueprintReadOnly, Category = "VMAX") EVmaxStare Stare = EVmaxStare::Meniu;
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") EVmaxMod ModCurent = EVmaxMod::Cursa;
	UPROPERTY(Transient) TObjectPtr<UVmaxSetari> Setari;

	// ---- pentru interfata
	AVmaxKartPawn* Jucator() const { return Jucatorul.Get(); }
	const TArray<TWeakObjectPtr<AVmaxKartPawn>>& Karturi() const { return Toate; }
	float Numaratoare() const { return (float)TimpNumaratoare; }   // < 0 inainte de verde
	int32 LuminiAprinse() const;
	bool EVerde() const { return Stare == EVmaxStare::Cursa && TimpVerde < 2.0; }
	int32 TureTotal() const;
	TArray<FVmaxLoc> Clasament() const;
	static FString NumeMod(EVmaxMod M);

private:
	TWeakObjectPtr<AVmaxKartPawn> Jucatorul;
	TArray<TWeakObjectPtr<AVmaxKartPawn>> Toate;
	TArray<TWeakObjectPtr<AVmaxKartPawn>> Adversari;
	TSharedPtr<SVmaxMeniu> Meniu;
	TSharedPtr<SWidget> Invelis;
	double TimpNumaratoare = 0, IntarziereVerde = 0, TimpVerde = 0;
	EVmaxStare StareInaintePauza = EVmaxStare::Cursa;

	AVmaxKartPawn* GasesteJucatorul();
	void CurataAdversari();
	void ArataMeniul(int32 Pagina);
	void AscundeMeniul();
	void Coliziuni();
	void BenziAdversari(float Dt);
	void ActualizeazaPozitii();
	void SeteazaKart(AVmaxKartPawn* K);
};

/** Interfata in cursa: timpi, pozitie, viteza, boost, harta, numaratoare */
UCLASS()
class VMAXKART_API AVmaxHUD : public AHUD
{
	GENERATED_BODY()

public:
	virtual void DrawHUD() override;
	bool bAjutor = false;                      // panoul de comenzi (tasta I)

private:
	int32 TurVazut = -1;
	float MesajTimp = 0.f;
	FString Mesaj;
	FLinearColor MesajCuloare = FLinearColor::White;
	TArray<FVector2D> Harta;
	FBox2D HartaCutie = FBox2D(ForceInit);
};
