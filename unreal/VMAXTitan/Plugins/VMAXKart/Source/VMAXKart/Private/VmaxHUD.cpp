// Interfata din cursa, desenata direct pe ecran (Canvas): ramane fluida si nu depinde de alte active.
#include "VmaxGameMode.h"
#include "VmaxKartPawn.h"
#include "VmaxSim.h"
#include "CanvasItem.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/Font.h"
#include "Fonts/SlateFontInfo.h"
#include "GameFramework/PlayerController.h"
#include "GlobalRenderResources.h"

namespace VmaxHud
{
	static FString Timp(float T)
	{
		if (T <= 0.f) return TEXT("--.---");
		const int32 Min = FMath::FloorToInt32(T / 60.f);
		return Min > 0 ? FString::Printf(TEXT("%d:%06.3f"), Min, T - Min * 60.f) : FString::Printf(TEXT("%.3f"), T);
	}
	static const FLinearColor Alb(0.95f, 0.95f, 0.94f), Gri(0.6f, 0.6f, 0.62f), Rosu(0.86f, 0.015f, 0.02f), Verde(0.12f, 0.85f, 0.3f), Mov(0.72f, 0.2f, 1.f), Fond(0.f, 0.f, 0.f, 0.5f);
}

void AVmaxHUD::DrawHUD()
{
	Super::DrawHUD();
	using namespace VmaxHud;
	const AVmaxGameMode* GM = GetWorld() ? Cast<AVmaxGameMode>(GetWorld()->GetAuthGameMode()) : nullptr;
	const AVmaxKartPawn* K = GetOwningPlayerController() ? Cast<AVmaxKartPawn>(GetOwningPlayerController()->GetPawn()) : nullptr;
	if (!K || !Canvas) return;
	const EVmaxStare St = GM ? GM->Stare : EVmaxStare::Cursa;
	if (St == EVmaxStare::Meniu || St == EVmaxStare::Pauza) return;
	const float S = Canvas->SizeY / 1080.f, W = Canvas->SizeX, H = Canvas->SizeY, M = 44.f * S;
	const float Dt = GetWorld()->GetDeltaSeconds();
	const EVmaxMod Mod = GM ? GM->ModCurent : EVmaxMod::ContraCronometru;
	// Canvas are nevoie de un font adevarat (UFont); cu fontul implicit al editorului textul nu se deseneaza
	static TWeakObjectPtr<const UFont> FontRoboto;
	if (!FontRoboto.IsValid()) FontRoboto = LoadObject<UFont>(nullptr, TEXT("/Engine/EngineFonts/Roboto.Roboto"));
	const UFont* Litere = FontRoboto.IsValid() ? FontRoboto.Get() : (GEngine ? GEngine->GetLargeFont() : nullptr);
	if (!Litere) return;
	auto Scrie = [&](const FString& Text, float X, float Y, int32 Marime, const FLinearColor& Culoare, const TCHAR* Greutate, int32 Aliniere = 0) -> FVector2D
	{
		const FSlateFontInfo Font(Litere, (float)FMath::Max(8, FMath::RoundToInt32(Marime * S)), FName(Greutate));
		FCanvasTextItem Item(FVector2D(X, Y), FText::FromString(Text), Font, Culoare);
		Item.EnableShadow(FLinearColor(0.f, 0.f, 0.f, 0.55f));
		if (Aliniere != 0)
		{
			// scriem o data in afara ecranului ca sa aflam latimea, apoi aliniem
			Canvas->DrawItem(Item, FVector2D(-10000.f, -10000.f));
			Canvas->DrawItem(Item, FVector2D(Aliniere > 0 ? X - Item.DrawnSize.X : X - Item.DrawnSize.X * 0.5f, Y));
		}
		else Canvas->DrawItem(Item);
		return Item.DrawnSize;
	};
	auto Cerc = [&](float X, float Y, float R, const FLinearColor& C)
	{
		FCanvasNGonItem N(FVector2D(X, Y), FVector2D(R, R), 32, GWhiteTexture, C);
		N.BlendMode = SE_BLEND_Translucent;
		Canvas->DrawItem(N);
	};
	auto Linie = [&](const FVector2D& A, const FVector2D& B, float Gros, const FLinearColor& C)
	{
		FCanvasLineItem L(A, B);
		L.LineThickness = Gros;
		L.SetColor(C);
		L.BlendMode = SE_BLEND_Translucent;
		Canvas->DrawItem(L);
	};

	// ---- timpii, stanga sus
	{
		const float X = M, Y = M, Lat = 360.f * S;
		DrawRect(Fond, X, Y, Lat, (K->bAreDiferenta ? 196.f : 160.f) * S);
		DrawRect(Rosu, X, Y, 4.f * S, (K->bAreDiferenta ? 196.f : 160.f) * S);
		const int32 Ture = GM ? GM->TureTotal() : 0;
		const FString Eticheta = K->Tur <= 0 ? FString(Mod == EVmaxMod::ContraCronometru ? TEXT("START LANSAT") : TEXT("GRILA")) :
			Ture > 0 ? FString::Printf(TEXT("TUR %d / %d"), FMath::Min(K->Tur, Ture), Ture) : FString::Printf(TEXT("TUR %d"), K->Tur);
		Scrie(Eticheta, X + 22.f * S, Y + 14.f * S, 15, Gri, TEXT("Bold"));
		Scrie(Timp(K->TimpTur), X + 22.f * S, Y + 34.f * S, 46, Alb, TEXT("Bold"));
		Scrie(TEXT("CEL MAI BUN"), X + 22.f * S, Y + 100.f * S, 13, Gri, TEXT("Regular"));
		Scrie(Timp(Mod == EVmaxMod::ContraCronometru ? K->CelMaiBun : K->CelMaiBunCursa), X + 22.f * S, Y + 118.f * S, 20, Alb, TEXT("Bold"));
		Scrie(TEXT("ULTIMUL"), X + 190.f * S, Y + 100.f * S, 13, Gri, TEXT("Regular"));
		Scrie(Timp(K->UltimulTur), X + 190.f * S, Y + 118.f * S, 20, Alb, TEXT("Bold"));
		if (K->bAreDiferenta) Scrie(FString::Printf(TEXT("%+.3f"), K->Diferenta), X + 22.f * S, Y + 150.f * S, 26, K->Diferenta <= 0.f ? Verde : Rosu, TEXT("Bold"));
	}

	// ---- pozitia si clasamentul, dreapta sus
	if (GM && Mod != EVmaxMod::ContraCronometru)
	{
		const TArray<FVmaxLoc> C = GM->Clasament();
		const float X = W - M;
		const FVector2D D = Scrie(FString::Printf(TEXT("/%d"), C.Num()), X, M + 18.f * S, 30, Gri, TEXT("Bold"), 1);
		Scrie(FString::Printf(TEXT("P%d"), K->Pozitie), X - D.X - 4.f * S, M - 6.f * S, 64, Alb, TEXT("Bold"), 1);
		float Y = M + 92.f * S;
		for (int32 i = 0; i < C.Num() && i < 12; i++)
		{
			const FVmaxLoc& L = C[i];
			DrawRect(L.bJucator ? FLinearColor(0.86f, 0.015f, 0.02f, 0.8f) : FLinearColor(0.f, 0.f, 0.f, 0.45f), X - 230.f * S, Y, 230.f * S, 28.f * S);
			Scrie(FString::FromInt(i + 1), X - 218.f * S, Y + 4.f * S, 15, Alb, TEXT("Bold"));
			Scrie(L.Nume, X - 186.f * S, Y + 4.f * S, 15, Alb, L.bJucator ? TEXT("Bold") : TEXT("Regular"));
			if (L.bTerminat) Scrie(TEXT("FINAL"), X - 10.f * S, Y + 5.f * S, 13, Verde, TEXT("Bold"), 1);
			Y += 31.f * S;
		}
	}
	if (Mod == EVmaxMod::VMAX)
	{
		const float Px = Mod == EVmaxMod::VMAX && GM && GM->Karturi().Num() > 1 ? W - M - 260.f * S - 170.f * S : W - M - 170.f * S;
		DrawRect(Rosu, Px, M, 170.f * S, 40.f * S);
		Scrie(TEXT("VMAX  \u221E  BOOST"), Px + 85.f * S, M + 9.f * S, 17, Alb, TEXT("Bold"), -1);
	}

	// ---- vitezometru, dreapta jos: arc de segmente, rosu cand merge boost-ul
	{
		const FVector2D C(W - M - 150.f * S, H - M - 150.f * S);
		const float R = 132.f * S, Max = 80.f, Fr = FMath::Clamp(K->VitezaKmh / Max, 0.f, 1.f);
		Cerc(C.X, C.Y, R + 14.f * S, FLinearColor(0.f, 0.f, 0.f, 0.42f));
		const int32 N = 54;
		for (int32 i = 0; i < N; i++)
		{
			const float U = (float)i / (N - 1), A = FMath::DegreesToRadians(225.f - 270.f * U);
			const FVector2D Dir(FMath::Cos(A), -FMath::Sin(A));
			const bool bPlin = U <= Fr;
			const FLinearColor Cul = bPlin ? (K->bBoostActiv ? Rosu : (U > 0.86f ? FLinearColor(1.f, 0.35f, 0.1f) : Alb)) : FLinearColor(1.f, 1.f, 1.f, 0.13f);
			Linie(C + Dir * (R - 16.f * S), C + Dir * R, 4.f * S, Cul);
		}
		Scrie(FString::Printf(TEXT("%d"), FMath::RoundToInt32(K->VitezaKmh)), C.X, C.Y - 48.f * S, 70, Alb, TEXT("Bold"), -1);
		Scrie(TEXT("KM/H"), C.X, C.Y + 30.f * S, 14, Gri, TEXT("Bold"), -1);
		// boost
		const float BW = 150.f * S, BH = 8.f * S, BX = C.X - BW * 0.5f, BY = C.Y + 62.f * S;
		DrawRect(FLinearColor(1.f, 1.f, 1.f, 0.15f), BX, BY, BW, BH);
		const float Puls = K->bBoostActiv ? 0.75f + 0.25f * FMath::Sin(GetWorld()->GetTimeSeconds() * 18.f) : 1.f;
		DrawRect((K->bBoostActiv ? Rosu : Verde) * FLinearColor(Puls, Puls, Puls, 1.f), BX, BY, BW * K->Boost, BH);
		Scrie(K->bBoostNelimitat ? FString(TEXT("BOOST \u221E")) : FString::Printf(TEXT("BOOST %.1fs"), K->Boost * 6.f), C.X, BY + 12.f * S, 13, K->bButonBoost ? Verde : Gri, TEXT("Bold"), -1);
	}

	// ---- harta pistei, stanga jos
	{
		const vmax::World& P = VmaxIntern::Pista();
		if (Harta.Num() == 0)
		{
			HartaCutie = FBox2D(ForceInit);
			for (int32 i = 0; i < P.N; i += 6) { const FVector2D Q(P.S[i].z, -P.S[i].x); Harta.Add(Q); HartaCutie += Q; }
		}
		const float Lat = 250.f * S, X0 = M, Y0 = H - M - Lat;
		const FVector2D Ext = HartaCutie.GetSize();
		const float Sc = Lat * 0.86f / FMath::Max(Ext.X, Ext.Y);
		const FVector2D Centru(X0 + Lat * 0.5f, Y0 + Lat * 0.5f), Mijloc = HartaCutie.GetCenter();
		auto Pe = [&](double x, double z) { return Centru + (FVector2D(z, -x) - Mijloc) * Sc; };
		DrawRect(FLinearColor(0.f, 0.f, 0.f, 0.38f), X0, Y0, Lat, Lat);
		for (int32 i = 0; i < Harta.Num(); i++)
		{
			const FVector2D A = Centru + (Harta[i] - Mijloc) * Sc, B = Centru + (Harta[(i + 1) % Harta.Num()] - Mijloc) * Sc;
			Linie(A, B, 5.f * S, FLinearColor(1.f, 1.f, 1.f, 0.55f));
		}
		const FVector2D Start = Pe(P.S[0].x, P.S[0].z);
		DrawRect(Alb, Start.X - 3.f * S, Start.Y - 3.f * S, 6.f * S, 6.f * S);
		if (GM)
		{
			for (const TWeakObjectPtr<AVmaxKartPawn>& A : GM->Karturi())
			{
				if (!A.IsValid() || !A->GetSim() || A.Get() == K) continue;
				const vmax::Kart& Q = A->GetSim()->K;
				const FVector2D D = Pe(Q.x, Q.z);
				Cerc(D.X, D.Y, 5.f * S, FLinearColor(0.9f, 0.9f, 0.9f, 0.95f));
			}
		}
		if (K->GetSim()) { const FVector2D D = Pe(K->GetSim()->K.x, K->GetSim()->K.z); Cerc(D.X, D.Y, 8.f * S, Alb); Cerc(D.X, D.Y, 6.f * S, Rosu); }
	}

	// ---- semaforul de start
	if (GM && (St == EVmaxStare::Numaratoare || GM->EVerde()))
	{
		const int32 Aprinse = GM->LuminiAprinse();
		const bool bVerde = GM->EVerde();
		const float R = 26.f * S, Pas = 72.f * S, X0 = W * 0.5f - Pas * 2.f, Y = 150.f * S;
		DrawRect(FLinearColor(0.f, 0.f, 0.f, 0.65f), X0 - 46.f * S, Y - 44.f * S, Pas * 4.f + 92.f * S, 88.f * S);
		for (int32 i = 0; i < 5; i++)
		{
			const FLinearColor C = bVerde ? Verde : (i < Aprinse ? Rosu : FLinearColor(0.12f, 0.12f, 0.13f, 1.f));
			if (bVerde || i < Aprinse) Cerc(X0 + Pas * i, Y, R * 1.45f, C * FLinearColor(1.f, 1.f, 1.f, 0.25f));
			Cerc(X0 + Pas * i, Y, R, C);
		}
		if (bVerde) Scrie(TEXT("START!"), W * 0.5f, Y + 64.f * S, 46, Verde, TEXT("Bold"), -1);
	}

	// ---- mesaje: tur nou, record, final
	if (K->Tur != TurVazut)
	{
		if (TurVazut >= 1 && K->Tur > TurVazut && K->UltimulTur > 0.f)
		{
			const int32 Ture = GM ? GM->TureTotal() : 0;
			Mesaj = K->bRecordNou ? FString::Printf(TEXT("RECORD NOU  %s"), *Timp(K->UltimulTur)) : FString::Printf(TEXT("TUR  %s"), *Timp(K->UltimulTur));
			MesajCuloare = K->bRecordNou ? Mov : Alb;
			if (Ture > 0 && K->Tur == Ture) { Mesaj += TEXT("     ULTIMUL TUR"); }
			if (Ture > 0 && K->Tur > Ture) { Mesaj = FString::Printf(TEXT("FINAL  -  LOCUL %d"), K->Pozitie); MesajCuloare = Verde; }
			MesajTimp = 3.5f;
		}
		TurVazut = K->Tur;
	}
	if (MesajTimp > 0.f)
	{
		MesajTimp -= Dt;
		const float A = FMath::Clamp(MesajTimp * 2.f, 0.f, 1.f);
		Scrie(Mesaj, W * 0.5f, H * 0.24f, 34, MesajCuloare * FLinearColor(1.f, 1.f, 1.f, A), TEXT("Bold"), -1);
	}
	if (St == EVmaxStare::Cursa && K->TimpCursa < 9.f)
	{
		const float A = FMath::Clamp((9.f - K->TimpCursa) * 0.5f, 0.f, 1.f);
		Scrie(TEXT("W A S D  condus      Shift  boost (butonul verde)      C  camera      R  restart      P  pauza"), W * 0.5f, H - M - 16.f * S, 14, Gri * FLinearColor(1.f, 1.f, 1.f, A), TEXT("Regular"), -1);
	}
}
