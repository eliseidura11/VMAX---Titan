// Kartul VMAX: deseneaza modelul, citeste comenzile si ruleaza fizica din jocul web (Private/Fizica/VmaxPhysics.h).
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Pawn.h"
#include "VmaxKartPawn.generated.h"

class UCameraComponent;
class UPoseableMeshComponent;
class UStaticMeshComponent;
class UMaterialInstanceDynamic;
struct FVmaxSim;

/** Ordinea e pastrata pentru nivelurile salvate; GoPro e camera implicita */
UENUM(BlueprintType)
enum class EVmaxCamera : uint8
{
	Aproape,
	Departe,
	Cockpit,
	GoPro
};

UCLASS()
class VMAXKART_API AVmaxKartPawn : public APawn
{
	GENERATED_BODY()

public:
	AVmaxKartPawn();
	virtual void OnConstruction(const FTransform& Transform) override;
	virtual void Tick(float DeltaSeconds) override;

	/** Porneste din nou tura cronometrata, cu start lansat */
	UFUNCTION(BlueprintCallable, Category = "VMAX") void Reia();
	/** Pune kartul pe grila, oprit: Metri in spatele liniei, Lateral fata de axul pistei (metri) */
	void AseazaPeGrila(double Metri, double Lateral);
	/** Sterge timpii si turele (inceputul unei curse) */
	void ReseteazaCursa();

	/** Asistat = volan ajutat si frana care nu blocheaza. Oprit = pur, ca in realitate */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX") bool bAsistat = true;
	/** Kartul se conduce singur (adversar sau demonstratie) */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX") bool bPilotAutomat = false;
	/** Cat de tare merge pilotul automat: 1 = turul de referinta */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX", meta = (ClampMin = "0.5", ClampMax = "1.05")) float Ritm = 0.9f;
	/** De unde pleaca, in metri fata de linia de start (negativ = inainte de linie) */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX") float MetriFataDeStart = -30.f;
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX") EVmaxCamera Camera = EVmaxCamera::GoPro;
	/** Modul VMAX: boost fara limita */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX") bool bBoostNelimitat = false;
	/** Oprit pe loc (meniu, numaratoare inversa): fizica nu ruleaza */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX") bool bInghetat = false;
	/** Camera se roteste in jurul kartului (fundalul meniului) */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX") bool bVitrina = false;
	/** Camera GoPro: unghi orizontal (grade) si lentila cu distorsiune */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX|Camera", meta = (ClampMin = "80", ClampMax = "130")) float FovGoPro = 112.f;
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX|Camera") bool bLentilaGoPro = true;
	/** Cat tremura camera: 0 = deloc, 1 = ca o camera prinsa pe casca */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX|Camera", meta = (ClampMin = "0", ClampMax = "2")) float Tremur = 1.f;
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX|Camera") bool bMotionBlur = false;
	/** Pilotul sta mai pe spate (grade); 0 = pozitia din model */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX|Pilot", meta = (ClampMin = "0", ClampMax = "12")) float PilotPeSpate = 0.f;

	// ---- valori pentru interfata; se pot citi si din Blueprint (UMG)
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") float VitezaKmh = 0.f;
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") float Boost = 1.f;          // 0..1
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") bool bBoostActiv = false;
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") bool bButonBoost = false;   // butonul verde e apasat
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") int32 Tur = 0;              // 0 = inainte de prima trecere peste linie
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") float TimpTur = 0.f;
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") float UltimulTur = 0.f;
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") float CelMaiBun = 0.f;      // recordul salvat (contra cronometru) sau cel mai bun tur din cursa
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") float CelMaiBunCursa = 0.f;
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") float Diferenta = 0.f;      // fata de cel mai bun tur, la ultimul punct
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") bool bAreDiferenta = false;
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") bool bRecordNou = false;
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") float TimpCursa = 0.f;      // de la startul cursei
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") int32 Pozitie = 1;
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") bool bTerminat = false;
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") float TimpFinal = 0.f;
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") FString NumePilot;
	/** Fisierul in care se pastreaza recordul (gol = nu se salveaza) */
	FString FisierRecord;

	// ---- pentru modul de joc
	double Progres() const;                       // metri parcursi de la start (pentru clasament)
	double TimpSim() const;
	FVmaxSim* GetSim() const { return Sim.Get(); }
	void ConfirmaPozitia();                       // dupa o coliziune mutata de modul de joc
	void IncarcaRecord();
	void PornesteCronometrul();                   // la verde: timpul cursei incepe acum

protected:
	virtual void BeginPlay() override;

private:
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<USceneComponent> Baza;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<USceneComponent> Sasiu;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<UStaticMeshComponent> Caroserie;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TArray<TObjectPtr<UStaticMeshComponent>> Roti;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<UStaticMeshComponent> Volan;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<UStaticMeshComponent> ButonBoost;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<USceneComponent> Pilot;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<UStaticMeshComponent> Trunchi;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<UStaticMeshComponent> Picioare;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<UStaticMeshComponent> Casca;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<UPoseableMeshComponent> Brate;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<UCameraComponent> Ochi;
	UPROPERTY(Transient) TObjectPtr<UMaterialInstanceDynamic> LuminaButon;
	UPROPERTY(Transient) TObjectPtr<UMaterialInstanceDynamic> Lentila;

	TSharedPtr<FVmaxSim> Sim;
	double StartCursa = 0;

	void IncarcaModele();
	void AseazaPilotul();
	FTransform Postura() const;
	void CitesteComenzi(float Dt);
	void PasDeFizica(double Dt);
	void AseazaKartul(double Alfa, float Dt);
	void MiscaBratele(float Unghi, bool bCockpit);
	void MiscaCamera(float Dt);
	void CameraGoPro(float Dt, FVector& Loc, FRotator& Privire);
	void AplicaImagine(bool bGoPro);
};
