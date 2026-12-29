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
		FCanvasNGonItem N(FVector2D(X, Y), FVector2D(R, R), 40, GWhiteTexture, C);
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
	auto Triunghi = [&](const FVector2D& A, const FVector2D& B, const FVector2D& D, const FLinearColor& C)
	{
		FCanvasTriangleItem T(A, B, D, GWhiteTexture);
		T.SetColor(C);
		T.BlendMode = SE_BLEND_Translucent;
		Canvas->DrawItem(T);
	};
	// dreptunghi cu colturi rotunde: un singur contur, desenat ca evantai (fara suprapuneri la transparenta)
	auto Rotund = [&](float X, float Y, float Lat, float Inalt, float Raza, const FLinearColor& C)
	{
		const float R = FMath::Min(Raza, FMath::Min(Lat, Inalt) * 0.5f);
		const FVector2D Colt[4] = { FVector2D(X + Lat - R, Y + R), FVector2D(X + R, Y + R), FVector2D(X + R, Y + Inalt - R), FVector2D(X + Lat - R, Y + Inalt - R) };
		TArray<FVector2D> P;
		for (int32 c = 0; c < 4; c++)
			for (int32 k = 0; k <= 6; k++)
			{
				const float U = FMath::DegreesToRadians(c * 90.f + k * 15.f);
				P.Add(Colt[c] + FVector2D(FMath::Cos(U), -FMath::Sin(U)) * R);
			}
		const FVector2D Mijloc(X + Lat * 0.5f, Y + Inalt * 0.5f);
		for (int32 k = 0; k < P.Num(); k++) Triunghi(Mijloc, P[k], P[(k + 1) % P.Num()], C);
	};
	// card inchis, cu o muchie de lumina sus
	auto Card = [&](float X, float Y, float Lat, float Inalt)
	{
		Rotund(X, Y, Lat, Inalt, 18.f * S, FLinearColor(0.008f, 0.009f, 0.012f, 0.66f));
		DrawRect(FLinearColor(1.f, 1.f, 1.f, 0.10f), X + 18.f * S, Y, Lat - 36.f * S, FMath::Max(1.f, 1.5f * S));
	};
	auto Tasta = [&](const TCHAR* Text, float X, float Y, float Lat)
	{
		Rotund(X, Y, Lat, 30.f * S, 8.f * S, FLinearColor(1.f, 1.f, 1.f, 0.14f));
		Scrie(Text, X + Lat * 0.5f, Y + 5.f * S, 13, Alb, TEXT("Bold"), -1);
	};

	// ---- timpii, stanga sus
	{
		const float X = M, Y = M, Lat = 340.f * S, Inalt = (K->bAreDiferenta ? 206.f : 166.f) * S;
		Card(X, Y, Lat, Inalt);
		const int32 Ture = GM ? GM->TureTotal() : 0;
		const FString Eticheta = K->Tur <= 0 ? FString(Mod == EVmaxMod::ContraCronometru ? TEXT("START LANSAT") : TEXT("GRILA")) :
			Ture > 0 ? FString::Printf(TEXT("TUR %d / %d"), FMath::Min(K->Tur, Ture), Ture) : FString::Printf(TEXT("TUR %d"), K->Tur);
		Rotund(X + 20.f * S, Y + 16.f * S, 6.f * S, 18.f * S, 3.f * S, Rosu);
		Scrie(Eticheta, X + 36.f * S, Y + 16.f * S, 13, Gri, TEXT("Bold"));
		Scrie(Timp(K->TimpTur), X + 20.f * S, Y + 38.f * S, 50, Alb, TEXT("Bold"));
		DrawRect(FLinearColor(1.f, 1.f, 1.f, 0.09f), X + 20.f * S, Y + 108.f * S, Lat - 40.f * S, FMath::Max(1.f, S));
		Scrie(TEXT("RECORD"), X + 20.f * S, Y + 116.f * S, 11, Gri, TEXT("Regular"));
		Scrie(Timp(Mod == EVmaxMod::ContraCronometru ? K->CelMaiBun : K->CelMaiBunCursa), X + 20.f * S, Y + 134.f * S, 18, Alb, TEXT("Bold"));
		Scrie(TEXT("ULTIMUL TUR"), X + 180.f * S, Y + 116.f * S, 11, Gri, TEXT("Regular"));
		Scrie(Timp(K->UltimulTur), X + 180.f * S, Y + 134.f * S, 18, Alb, TEXT("Bold"));
		if (K->bAreDiferenta)
		{
			const bool bBine = K->Diferenta <= 0.f;
			Rotund(X + 20.f * S, Y + 164.f * S, 110.f * S, 30.f * S, 8.f * S, (bBine ? Verde : Rosu) * FLinearColor(1.f, 1.f, 1.f, 0.85f));
			Scrie(FString::Printf(TEXT("%+.3f"), K->Diferenta), X + 75.f * S, Y + 168.f * S, 16, bBine ? FLinearColor(0.f, 0.03f, 0.f, 1.f) : Alb, TEXT("Bold"), -1);
		}
	}

	// ---- pozitia si clasamentul, dreapta sus
	if (GM && Mod != EVmaxMod::ContraCronometru)
	{
		const TArray<FVmaxLoc> C = GM->Clasament();
		const float X = W - M;
		const FVector2D D = Scrie(FString::Printf(TEXT("/%d"), C.Num()), X, M + 18.f * S, 28, Gri, TEXT("Bold"), 1);
		Scrie(FString::Printf(TEXT("P%d"), K->Pozitie), X - D.X - 4.f * S, M - 6.f * S, 60, Alb, TEXT("Bold"), 1);
		float Y = M + 90.f * S;
		for (int32 i = 0; i < C.Num() && i < 12; i++)
		{
			const FVmaxLoc& L = C[i];
			Rotund(X - 236.f * S, Y, 236.f * S, 30.f * S, 8.f * S, L.bJucator ? FLinearColor(0.86f, 0.015f, 0.02f, 0.85f) : FLinearColor(0.008f, 0.009f, 0.012f, 0.6f));
			Scrie(FString::FromInt(i + 1), X - 222.f * S, Y + 5.f * S, 14, Alb, TEXT("Bold"));
			Scrie(L.Nume, X - 190.f * S, Y + 5.f * S, 14, Alb, L.bJucator ? TEXT("Bold") : TEXT("Regular"));
			if (L.bTerminat) Scrie(TEXT("FINAL"), X - 12.f * S, Y + 6.f * S, 12, Verde, TEXT("Bold"), 1);
			Y += 34.f * S;
		}
	}

	// ---- viteza, dreapta jos: cifre mari si o banda de segmente inclinate
	{
		const float Lat = 300.f * S, Inalt = 172.f * S, X = W - M - Lat, Y = H - M - Inalt;
		Card(X, Y, Lat, Inalt);
		const float Max = 80.f, Fr = FMath::Clamp(K->VitezaKmh / Max, 0.f, 1.f);
		Scrie(FString::Printf(TEXT("%d"), FMath::RoundToInt32(K->VitezaKmh)), X + Lat - 92.f * S, Y + 8.f * S, 78, Alb, TEXT("Bold"), 1);
		Scrie(TEXT("km/h"), X + Lat - 80.f * S, Y + 80.f * S, 15, Gri, TEXT("Bold"));
		const int32 N = 28;
		const float Pas = (Lat - 48.f * S) / N, Sus = Y + 132.f * S, Jos = Y + 150.f * S, Inclin = 6.f * S;
		for (int32 i = 0; i < N; i++)
		{
			const float U = (float)i / N, A = X + 22.f * S + i * Pas, B = A + Pas - 3.f * S;
			const FLinearColor Cul = U < Fr ? (K->bBoostActiv || U > 0.82f ? Rosu : Alb) : FLinearColor(1.f, 1.f, 1.f, 0.11f);
			Triunghi(FVector2D(A + Inclin, Sus), FVector2D(B + Inclin, Sus), FVector2D(B, Jos), Cul);
			Triunghi(FVector2D(A + Inclin, Sus), FVector2D(B, Jos), FVector2D(A, Jos), Cul);
		}
	}

	// ---- boost, jos la mijloc: separat de viteza
	{
		const float Lat = 420.f * S, Inalt = 62.f * S, X = W * 0.5f - Lat * 0.5f, Y = H - M - Inalt;
		Card(X, Y, Lat, Inalt);
		const bool bInf = K->bBoostNelimitat;
		const float Puls = K->bBoostActiv ? 0.75f + 0.25f * FMath::Sin(GetWorld()->GetTimeSeconds() * 18.f) : 1.f;
		const FLinearColor Cul = (K->bBoostActiv ? Rosu : Verde) * FLinearColor(Puls, Puls, Puls, 1.f);
		Scrie(TEXT("BOOST"), X + 20.f * S, Y + 10.f * S, 14, K->bButonBoost ? Verde : Alb, TEXT("Bold"));
		Scrie(bInf ? FString(TEXT("NELIMITAT")) : FString::Printf(TEXT("%.1f s"), K->Boost * 6.f), X + Lat - 20.f * S, Y + 10.f * S, 14, Gri, TEXT("Bold"), 1);
		const float Bx = X + 20.f * S, Bw = Lat - 40.f * S, Pas = Bw / 6.f;
		for (int32 i = 0; i < 6; i++)
		{
			const float Plin = bInf ? 1.f : FMath::Clamp(K->Boost * 6.f - i, 0.f, 1.f);
			Rotund(Bx + i * Pas, Y + 38.f * S, Pas - 5.f * S, 10.f * S, 4.f * S, FLinearColor(1.f, 1.f, 1.f, 0.12f));
			if (Plin > 0.05f) Rotund(Bx + i * Pas, Y + 38.f * S, (Pas - 5.f * S) * Plin, 10.f * S, 4.f * S, Cul);
		}
	}

	// ---- harta pistei, stanga jos
	{
		const vmax::World& P = VmaxIntern::Pista();
		if (Harta.Num() == 0)
		{
			HartaCutie = FBox2D(ForceInit);
			for (int32 i = 0; i < P.N; i += 6) { const FVector2D Q(P.S[i].z, -P.S[i].x); Harta.Add(Q); HartaCutie += Q; }
		}
		const float Lat = 228.f * S, X0 = M, Y0 = H - M - Lat;
		const FVector2D Ext = HartaCutie.GetSize();
		const float Sc = Lat * 0.84f / FMath::Max(Ext.X, Ext.Y);
		const FVector2D Centru(X0 + Lat * 0.5f, Y0 + Lat * 0.5f), Mijloc = HartaCutie.GetCenter();
		auto Pe = [&](double x, double z) { return Centru + (FVector2D(z, -x) - Mijloc) * Sc; };
		Card(X0, Y0, Lat, Lat);
		for (int32 Strat = 0; Strat < 2; Strat++)
			for (int32 i = 0; i < Harta.Num(); i++)
			{
				const FVector2D A = Centru + (Harta[i] - Mijloc) * Sc, B = Centru + (Harta[(i + 1) % Harta.Num()] - Mijloc) * Sc;
				Linie(A, B, (Strat == 0 ? 8.f : 3.f) * S, Strat == 0 ? FLinearColor(1.f, 1.f, 1.f, 0.10f) : FLinearColor(0.92f, 0.92f, 0.94f, 0.95f));
			}
		const FVector2D Start = Pe(P.S[0].x, P.S[0].z);
		DrawRect(Rosu, Start.X - 4.f * S, Start.Y - 4.f * S, 8.f * S, 8.f * S);
		if (GM)
		{
			for (const TWeakObjectPtr<AVmaxKartPawn>& A : GM->Karturi())
			{
				if (!A.IsValid() || !A->GetSim() || A.Get() == K) continue;
				const vmax::Kart& Q = A->GetSim()->K;
				const FVector2D D = Pe(Q.x, Q.z);
				Cerc(D.X, D.Y, 5.f * S, FLinearColor(0.55f, 0.6f, 0.7f, 1.f));
			}
		}
		if (K->GetSim())
		{
			const FVector2D D = Pe(K->GetSim()->K.x, K->GetSim()->K.z);
			Cerc(D.X, D.Y, 12.f * S, FLinearColor(0.86f, 0.015f, 0.02f, 0.3f));
			Cerc(D.X, D.Y, 7.f * S, Alb);
			Cerc(D.X, D.Y, 5.f * S, Rosu);
		}
		// butonul "I" pentru comenzi, langa harta
		Cerc(X0 + Lat + 30.f * S, H - M - 18.f * S, 18.f * S, FLinearColor(0.008f, 0.009f, 0.012f, 0.75f));
		Scrie(TEXT("I"), X0 + Lat + 30.f * S, H - M - 30.f * S, 16, Alb, TEXT("Bold"), -1);
		if (St == EVmaxStare::Cursa && K->TimpCursa < 8.f)
			Scrie(TEXT("comenzi"), X0 + Lat + 56.f * S, H - M - 28.f * S, 13, Gri * FLinearColor(1.f, 1.f, 1.f, FMath::Clamp((8.f - K->TimpCursa) * 0.5f, 0.f, 1.f)), TEXT("Regular"));
	}

	// ---- panoul de comenzi (tasta I)
	if (bAjutor)
	{
		static const TCHAR* Randuri[][2] = {
			{ TEXT("W  A  S  D"), TEXT("condus (S: fr\u00E2n\u0103 \u0219i mar\u0219arier)") },
			{ TEXT("SHIFT"), TEXT("boost, butonul verde de pe volan") },
			{ TEXT("C"), TEXT("schimb\u0103 camera") },
			{ TEXT("R"), TEXT("reporne\u0219te") },
			{ TEXT("P"), TEXT("pauz\u0103 \u0219i meniu") },
			{ TEXT("T"), TEXT("asisten\u021B\u0103 pornit\u0103 / oprit\u0103") },
			{ TEXT("I"), TEXT("\u00EEnchide fereastra asta") },
		};
		const int32 N = UE_ARRAY_COUNT(Randuri);
		const float Lat = 560.f * S, Inalt = (86.f + N * 46.f) * S, X = (W - Lat) * 0.5f, Y = (H - Inalt) * 0.5f;
		Card(X, Y, Lat, Inalt);
		Scrie(TEXT("COMENZI"), X + 32.f * S, Y + 24.f * S, 22, Alb, TEXT("Bold"));
		for (int32 i = 0; i < N; i++)
		{
			const float Yr = Y + (78.f + i * 46.f) * S;
			Tasta(Randuri[i][0], X + 32.f * S, Yr, 130.f * S);
			Scrie(Randuri[i][1], X + 184.f * S, Yr + 5.f * S, 14, Alb, TEXT("Regular"));
		}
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
}
