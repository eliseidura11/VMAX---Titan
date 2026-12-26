// Detalii instantiate procedural: mii de piese desenate dintr-un foc (Instanced Static Mesh).
// Se refac singure cand schimbi un reglaj in Details.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "VmaxInstante.generated.h"

class UInstancedStaticMeshComponent;

UCLASS()
class VMAXKART_API AVmaxInstante : public AActor
{
	GENERATED_BODY()

public:
	AVmaxInstante();
	virtual void OnConstruction(const FTransform& Transform) override;

	/** Cate firimituri de cauciuc sunt pe marginea pistei */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX", meta = (ClampMin = "0", ClampMax = "60000")) int32 Firimituri = 16000;
	/** Marimea firimiturilor (1 = intre 4 si 14 mm) */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX", meta = (ClampMin = "0.2", ClampMax = "4.0")) float MarimeFirimituri = 1.f;
	/** Unde stau stivele de anvelope, in cm */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX") TArray<FVector> Stive;
	/** Cate anvelope are o stiva */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX", meta = (ClampMin = "1", ClampMax = "8")) int32 AnvelopePeStiva = 4;
	/** Alt numar = alta asezare */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "VMAX") int32 Samanta = 7;

private:
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TObjectPtr<USceneComponent> Baza;
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TArray<TObjectPtr<UInstancedStaticMeshComponent>> Cauciuc;    // 3 forme
	UPROPERTY(VisibleAnywhere, Category = "VMAX") TArray<TObjectPtr<UInstancedStaticMeshComponent>> Anvelope;   // negru, rosu, alb

	void ImprastieFirimituri(FRandomStream& Zar);
	void AseazaAnvelope(FRandomStream& Zar);
};
