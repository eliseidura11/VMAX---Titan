#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "GameFramework/SaveGame.h"
#include "VmaxGameMode.generated.h"

/** Modul contra-cronometru: conduci kartul care are Auto Possess Player = Player 0 */
UCLASS()
class VMAXKART_API AVmaxGameMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	AVmaxGameMode();
};

/** Interfata simpla de pornire: viteza, timpi, boost. Se poate inlocui cu un widget UMG */
UCLASS()
class VMAXKART_API AVmaxHUD : public AHUD
{
	GENERATED_BODY()

public:
	virtual void DrawHUD() override;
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
