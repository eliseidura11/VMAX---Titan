// Kartul VMAX: deseneaza modelul, citeste comenzile si ruleaza fizica din jocul web (Private/Fizica/VmaxPhysics.h).
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Pawn.h"
#include "VmaxKartPawn.generated.h"

class UCameraComponent;
class UPoseableMeshComponent;
class UStaticMeshComponent;
struct FVmaxSim;

UENUM(BlueprintType)
enum class EVmaxCamera : uint8
{
	Aproape,
	Departe,
	Cockpit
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

	/** Asistat = volan ajutat si frana care nu blocheaza. Oprit = pur, ca in realitate */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX") bool bAsistat = true;
	/** Kartul se conduce singur (adversar sau demonstratie) */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX") bool bPilotAutomat = false;
	/** Cat de tare merge pilotul automat: 1 = turul de referinta */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX", meta = (ClampMin = "0.5", ClampMax = "1.0")) float Ritm = 0.9f;
	/** De unde pleaca, in metri fata de linia de start (negativ = inainte de linie) */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX") float MetriFataDeStart = -30.f;
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX") EVmaxCamera Camera = EVmaxCamera::Aproape;

	// ---- valori pentru interfata; se pot citi si din Blueprint (UMG)
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") float VitezaKmh = 0.f;
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") float Boost = 1.f;          // 0..1
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") bool bBoostActiv = false;
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") int32 Tur = 0;              // 0 = inainte de prima trecere peste linie
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") float TimpTur = 0.f;
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") float UltimulTur = 0.f;
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") float CelMaiBun = 0.f;
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") float Diferenta = 0.f;      // fata de cel mai bun tur, la ultimul punct
	UPROPERTY(BlueprintReadOnly, Category = "VMAX") bool bAreDiferenta = false;

protected:
	virtual void BeginPlay() override;

private:
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<USceneComponent> Baza;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<UStaticMeshComponent> Caroserie;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TArray<TObjectPtr<UStaticMeshComponent>> Roti;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<UStaticMeshComponent> Volan;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<UStaticMeshComponent> Trunchi;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<UStaticMeshComponent> Picioare;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<UStaticMeshComponent> Casca;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<UPoseableMeshComponent> Brate;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<UCameraComponent> Ochi;

	TSharedPtr<FVmaxSim> Sim;

	void IncarcaModele();
	void CitesteComenzi(float Dt);
	void PasDeFizica(double Dt);
	void AseazaKartul(double Alfa, float Dt);
	void MiscaBratele(float Unghi, bool bCockpit);
	void MiscaCamera(float Dt);
};
