#include "VmaxGameMode.h"
#include "VmaxKartPawn.h"
#include "CanvasItem.h"
#include "Engine/Canvas.h"
#include "GameFramework/PlayerController.h"
#include "Engine/Engine.h"
#include "Engine/Font.h"
#include "Fonts/SlateFontInfo.h"

AVmaxGameMode::AVmaxGameMode()
{
	DefaultPawnClass = nullptr;      // kartul e deja asezat in nivel
	HUDClass = AVmaxHUD::StaticClass();
}

static FString VmaxTimpText(float T)
{
	if (T <= 0.f) return TEXT("--.---");
	const int32 Min = FMath::FloorToInt32(T / 60.f);
	return Min > 0 ? FString::Printf(TEXT("%d:%06.3f"), Min, T - Min * 60.f) : FString::Printf(TEXT("%.3f"), T);
}

void AVmaxHUD::DrawHUD()
{
	Super::DrawHUD();
	const AVmaxKartPawn* K = GetOwningPlayerController() ? Cast<AVmaxKartPawn>(GetOwningPlayerController()->GetPawn()) : nullptr;
	if (!K || !Canvas) return;
	const float S = Canvas->SizeY / 1080.f, W = Canvas->SizeX, H = Canvas->SizeY, M = 48.f * S;
	const FLinearColor Alb(0.94f, 0.94f, 0.93f), Gri(0.62f, 0.62f, 0.64f), Rosu(0.80f, 0.01f, 0.01f), Verde(0.10f, 0.62f, 0.20f), Fond(0.f, 0.f, 0.f, 0.45f);
	// Canvas are nevoie de un font adevarat (UFont); cu fontul implicit al editorului textul nu se deseneaza
	const UFont* Litere = LoadObject<UFont>(nullptr, TEXT("/Engine/EngineFonts/Roboto.Roboto"));
	if (!Litere && GEngine) Litere = GEngine->GetLargeFont();
	if (!Litere) return;
	auto Scrie = [&](const FString& Text, float X, float Y, int32 Marime, const FLinearColor& Culoare, const TCHAR* Greutate, bool bDreapta)
	{
		const FSlateFontInfo Font(Litere, (float)FMath::Max(8, FMath::RoundToInt32(Marime * S)), FName(Greutate));
		FCanvasTextItem Item(FVector2D(X, Y), FText::FromString(Text), Font, Culoare);
		Item.EnableShadow(FLinearColor(0.f, 0.f, 0.f, 0.6f));
		if (bDreapta)
		{
			// scriem o data in afara ecranului ca sa aflam latimea, apoi aliniem la dreapta
			Canvas->DrawItem(Item, FVector2D(-10000.f, -10000.f));
			Canvas->DrawItem(Item, FVector2D(X - Item.DrawnSize.X, Y));
		}
		else Canvas->DrawItem(Item);
	};
	// timpii, stanga sus
	Scrie(VmaxTimpText(K->TimpTur), M, M, 44, Alb, TEXT("Bold"), false);
	Scrie(FString::Printf(TEXT("Record %s"), *VmaxTimpText(K->CelMaiBun)), M, M + 74.f * S, 17, Gri, TEXT("Regular"), false);
	Scrie(FString::Printf(TEXT("Ultimul %s"), *VmaxTimpText(K->UltimulTur)), M, M + 104.f * S, 17, Gri, TEXT("Regular"), false);
	if (K->bAreDiferenta) Scrie(FString::Printf(TEXT("%+.3f"), K->Diferenta), M, M + 138.f * S, 26, K->Diferenta <= 0.f ? Verde : Rosu, TEXT("Bold"), false);
	Scrie(K->Tur > 0 ? FString::Printf(TEXT("Turul %d"), K->Tur) : FString(TEXT("Start lansat")), W - M, M, 22, Alb, TEXT("Bold"), true);
	// viteza si boost, dreapta jos
	const float BW = 300.f * S, BH = 10.f * S;
	Scrie(FString::Printf(TEXT("%d"), FMath::RoundToInt32(K->VitezaKmh)), W - M - 74.f * S, H - M - 128.f * S, 68, Alb, TEXT("Bold"), true);
	Scrie(TEXT("km/h"), W - M, H - M - 66.f * S, 17, Gri, TEXT("Regular"), true);
	DrawRect(Fond, W - M - BW, H - M - BH, BW, BH);
	DrawRect(K->bBoostActiv ? Alb : Rosu, W - M - BW * K->Boost, H - M - BH, BW * K->Boost, BH);
	Scrie(FString::Printf(TEXT("W S A D condus    Shift boost    C camera    R de la capat    T %s"), K->bAsistat ? TEXT("asistat") : TEXT("pur")), M, H - M - 18.f * S, 13, Gri, TEXT("Regular"), false);
}
