#include "SVmaxMeniu.h"
#include "VmaxGameMode.h"
#include "VmaxKartPawn.h"
#include "Brushes/SlateColorBrush.h"
#include "Brushes/SlateNoResource.h"
#include "Brushes/SlateRoundedBoxBrush.h"
#include "Styling/CoreStyle.h"
#include "Styling/SlateTypes.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SOverlay.h"
#include "Widgets/Images/SImage.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Layout/SBackgroundBlur.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SSpacer.h"
#include "Widgets/Text/STextBlock.h"
#include "Framework/Application/SlateApplication.h"

namespace VmaxStil
{
	static const FLinearColor Rosu(0.86f, 0.015f, 0.02f), Alb(0.96f, 0.96f, 0.95f), Gri(0.5f, 0.5f, 0.52f), GriDeschis(0.74f, 0.74f, 0.76f), Verde(0.1f, 0.8f, 0.25f);
	static const FSlateBrush* Pensula() { static FSlateColorBrush B(FLinearColor::White); return &B; }
	static const FSlateBrush* Colturi() { static FSlateRoundedBoxBrush B(FLinearColor::White, 12.f); return &B; }
	static const FButtonStyle* Gol()
	{
		static FButtonStyle S = FButtonStyle().SetNormal(FSlateNoResource()).SetHovered(FSlateNoResource()).SetPressed(FSlateNoResource()).SetDisabled(FSlateNoResource())
			.SetNormalPadding(FMargin(0)).SetPressedPadding(FMargin(0));
		return &S;
	}
	static FSlateFontInfo Font(const char* Fel, int32 Marime, int32 Spatiere = 0)
	{
		FSlateFontInfo F = FCoreStyle::GetDefaultFontStyle(FName(Fel), Marime);
		F.LetterSpacing = Spatiere;
		return F;
	}
	static FText T(const FString& S) { return FText::FromString(S); }
	static FString Timp(float T)
	{
		if (T <= 0.f) return TEXT("--.---");
		const int32 Min = FMath::FloorToInt32(T / 60.f);
		return Min > 0 ? FString::Printf(TEXT("%d:%06.3f"), Min, T - Min * 60.f) : FString::Printf(TEXT("%.3f"), T);
	}
}
using namespace VmaxStil;

// un rand nou aparut sub cursorul nemiscat nu fura selectia facuta cu tastatura
static FVector2D GCursorVazut(-1.0, -1.0);
static void TineMinteCursorul() { if (FSlateApplication::IsInitialized()) GCursorVazut = FSlateApplication::Get().GetCursorPos(); }
static bool CursorulS_aMiscat()
{
	if (!FSlateApplication::IsInitialized()) return true;
	const FVector2D C = FSlateApplication::Get().GetCursorPos();
	const bool b = FVector2D::DistSquared(C, GCursorVazut) > 9.0;
	GCursorVazut = C;
	return b;
}

void SVmaxMeniu::Construct(const FArguments& InArgs)
{
	Mod = InArgs._Mod;
	ChildSlot
	[
		SNew(SOverlay)
		+ SOverlay::Slot()
		[
			SNew(SBorder).BorderImage(Pensula())
			.BorderBackgroundColor_Lambda([this]() { return FSlateColor(FLinearColor(0.f, 0.f, 0.f, (Pagina == EVmaxPagina::Pauza || Pagina == EVmaxPagina::Final) ? 0.4f : 0.f)); })
		]
		+ SOverlay::Slot().HAlign(HAlign_Left).VAlign(VAlign_Fill)
		[
			SNew(SBox).WidthOverride(680.f)
			[
				SNew(SBackgroundBlur).BlurStrength(16.f).Padding(FMargin(0))
				[
					SNew(SBorder).BorderImage(Pensula()).BorderBackgroundColor(FLinearColor(0.006f, 0.006f, 0.008f, 0.78f)).Padding(FMargin(76.f, 64.f, 56.f, 44.f))
					[
						SNew(SVerticalBox)
						+ SVerticalBox::Slot().AutoHeight()
						[
							SNew(SHorizontalBox)
							+ SHorizontalBox::Slot().AutoWidth()[SNew(STextBlock).Text(T(TEXT("VMAX"))).Font(Font("Black", 64)).ColorAndOpacity(Rosu)]
							+ SHorizontalBox::Slot().AutoWidth().Padding(14.f, 0.f, 0.f, 0.f)[SNew(STextBlock).Text(T(TEXT("TITAN"))).Font(Font("Light", 64)).ColorAndOpacity(Alb)]
						]
						+ SVerticalBox::Slot().AutoHeight().Padding(2.f, 0.f, 0.f, 0.f)
						[
							SNew(STextBlock).Text(T(TEXT("ELECTRIC INDOOR KARTING"))).Font(Font("Regular", 13, 420)).ColorAndOpacity(Gri)
						]
						+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left).Padding(2.f, 22.f, 0.f, 0.f)
						[
							SNew(SBox).WidthOverride(84.f).HeightOverride(4.f)[SNew(SBorder).BorderImage(Pensula()).BorderBackgroundColor(Rosu)]
						]
						+ SVerticalBox::Slot().AutoHeight().Padding(0.f, 40.f, 0.f, 2.f)
						[
							SNew(STextBlock).Text_Lambda([this]() { return Titlu; }).Font(Font("Bold", 30)).ColorAndOpacity(Alb)
						]
						+ SVerticalBox::Slot().AutoHeight().Padding(0.f, 0.f, 0.f, 24.f)
						[
							SNew(STextBlock).Text_Lambda([this]() { return Subtitlu; }).Font(Font("Regular", 15)).ColorAndOpacity(Gri).AutoWrapText(true)
						]
						+ SVerticalBox::Slot().AutoHeight()[SAssignNew(Lista, SVerticalBox)]
						+ SVerticalBox::Slot().AutoHeight().Padding(0.f, 20.f, 0.f, 0.f)[SAssignNew(Tabel, SVerticalBox)]
						+ SVerticalBox::Slot().FillHeight(1.f)[SNew(SSpacer)]
						+ SVerticalBox::Slot().AutoHeight()
						[
							SNew(STextBlock).Text(T(TEXT("S\u0103ge\u021Bi / stick: alege     Enter / A: confirm\u0103     Esc / B: \u00EEnapoi"))).Font(Font("Regular", 12)).ColorAndOpacity(Gri)
						]
					]
				]
			]
		]
		+ SOverlay::Slot().HAlign(HAlign_Right).VAlign(VAlign_Bottom).Padding(FMargin(0.f, 0.f, 64.f, 64.f))
		[
			SNew(SBox).WidthOverride(540.f)
			.Visibility_Lambda([this]() { return Elemente.IsValidIndex(Ales) && !Elemente[Ales].Descriere.IsEmpty() ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed; })
			[
				SNew(SBackgroundBlur).BlurStrength(12.f).Padding(FMargin(0))
				[
					SNew(SBorder).BorderImage(Colturi()).BorderBackgroundColor(FLinearColor(0.f, 0.f, 0.f, 0.62f)).Padding(FMargin(30.f, 24.f))
					[
						SNew(SVerticalBox)
						+ SVerticalBox::Slot().AutoHeight()
						[
							SNew(STextBlock).Font(Font("Bold", 19)).ColorAndOpacity(Alb)
							.Text_Lambda([this]() { return Elemente.IsValidIndex(Ales) ? Elemente[Ales].Text : FText(); })
						]
						+ SVerticalBox::Slot().AutoHeight().Padding(0.f, 10.f, 0.f, 0.f)
						[
							SNew(STextBlock).Font(Font("Regular", 15)).ColorAndOpacity(GriDeschis).AutoWrapText(true)
							.Text_Lambda([this]() { return Elemente.IsValidIndex(Ales) ? Elemente[Ales].Descriere : FText(); })
						]
					]
				]
			]
		]
	];
}

void SVmaxMeniu::Buton(const FText& Nume, const FText& Despre, TFunction<void()> Act, bool bSpatiu)
{
	FElement E;
	E.Text = Nume; E.Descriere = Despre; E.Actiune = MoveTemp(Act); E.bSpatiu = bSpatiu;
	Elemente.Add(MoveTemp(E));
}

void SVmaxMeniu::Setare(const FText& Nume, const FText& Despre, TFunction<FText()> Val, TFunction<void(int32)> Sch)
{
	FElement E;
	E.Text = Nume; E.Descriere = Despre; E.Valoare = MoveTemp(Val); E.Schimba = MoveTemp(Sch);
	Elemente.Add(MoveTemp(E));
}

void SVmaxMeniu::ArataPagina(EVmaxPagina P)
{
	AVmaxGameMode* G = Mod.Get();
	UVmaxSetari* S = G ? G->Setari.Get() : nullptr;
	if (!G || !S) return;
	if (P == EVmaxPagina::Setari && Pagina != EVmaxPagina::Setari) PaginaInapoi = (Pagina == EVmaxPagina::Pauza) ? EVmaxPagina::Pauza : EVmaxPagina::Principal;
	Pagina = P;
	Elemente.Reset();
	Ales = 0;
	TineMinteCursorul();
	Aparitie = 0;
	TWeakObjectPtr<AVmaxGameMode> W = Mod;
	auto Salveaza = [W]() { if (W.IsValid()) { W->AplicaSetari(); W->SalveazaSetari(); } };
	auto Ciclu = [](int32& V, int32 Pas, int32 Min, int32 Max) { const int32 N = Max - Min + 1; V = Min + (((V - Min + Pas) % N) + N) % N; };
	auto DaNu = [](bool b) { return T(b ? TEXT("Da") : TEXT("Nu")); };
	const FString NrAdv = FString::FromInt(S->Adversari), NrTure = FString::FromInt(S->Ture);

	switch (P)
	{
	case EVmaxPagina::Principal:
		Titlu = T(TEXT("Bine ai venit pe pist\u0103"));
		Subtitlu = T(TEXT("Hala VMAX Titan: 636 de metri de asfalt indoor, karturi electrice Sodi RSX2."));
		Buton(T(TEXT("JOAC\u0102")), T(TEXT("Alege modul: contra cronometru, curs\u0103 cu adversari sau VMAX, cu boost nelimitat.")), [this]() { ArataPagina(EVmaxPagina::Moduri); });
		Buton(T(TEXT("SET\u0102RI")), T(TEXT("Grafic\u0103, camer\u0103 GoPro, vibra\u021Bii, asisten\u021B\u0103, adversari \u0219i ture.")), [this]() { ArataPagina(EVmaxPagina::Setari); });
		Buton(T(TEXT("CONTROALE")), T(TEXT("Tastatur\u0103 \u0219i controller.")), [this]() { ArataPagina(EVmaxPagina::Controale); });
		Buton(T(TEXT("IE\u0218IRE")), T(TEXT("\u00CEnchide jocul.")), [W]() { if (W.IsValid()) W->Iesire(); }, true);
		break;

	case EVmaxPagina::Moduri:
	{
		Titlu = T(TEXT("Alege modul"));
		Subtitlu = T(TEXT("Adversarii, turele \u0219i dificultatea se pot schimba aici, sub moduri."));
		const AVmaxKartPawn* J = G->Jucator();
		const FString Record = (J && J->CelMaiBun > 0.f && G->ModCurent != EVmaxMod::VMAX) ? FString::Printf(TEXT(" Recordul t\u0103u: %s."), *Timp(J->CelMaiBun)) : FString();
		Buton(T(TEXT("CONTRA CRONOMETRU")), T(FString::Printf(TEXT("Singur pe pist\u0103, cu start lansat. Boost de 6 secunde pe tur, se umple la fiecare trecere peste linie. Timpii pe sectoare se compar\u0103 cu recordul t\u0103u.%s"), *Record)),
			[W]() { if (W.IsValid()) W->PornesteCursa(EVmaxMod::ContraCronometru); });
		Buton(T(TEXT("CURS\u0102")), T(FString::Printf(TEXT("Start de pe gril\u0103, cu semafor: cinci lumini ro\u0219ii, apoi verde. %s adversari, %s ture. Boost de 6 secunde pe tur. Karturile se lovesc \u00EEntre ele."), *NrAdv, *NrTure)),
			[W]() { if (W.IsValid()) W->PornesteCursa(EVmaxMod::Cursa); });
		Buton(T(TEXT("VMAX: BOOST NELIMITAT")), T(FString::Printf(TEXT("Toat\u0103 lumea la 70 km/h: boost f\u0103r\u0103 limit\u0103, \u021Bii ap\u0103sat butonul verde de pe volan c\u00E2t vrei (Shift, Space sau A). %s adversari, %s ture."), *NrAdv, *NrTure)),
			[W]() { if (W.IsValid()) W->PornesteCursa(EVmaxMod::VMAX); });
		Setare(T(TEXT("Adversari")), T(TEXT("C\u00E2te karturi conduse de calculator pleac\u0103 \u00EEn curs\u0103. 0 = singur, cu start de pe gril\u0103.")),
			[S]() { return T(FString::FromInt(S->Adversari)); }, [S, Salveaza](int32 D) { S->Adversari = FMath::Clamp(S->Adversari + D, 0, 11); Salveaza(); });
		Elemente.Last().bSpatiu = true;
		Setare(T(TEXT("Ture")), T(TEXT("Lungimea cursei. Un tur are 636 m.")),
			[S]() { return T(FString::FromInt(S->Ture)); }, [S, Salveaza](int32 D) { S->Ture = FMath::Clamp(S->Ture + D, 1, 30); Salveaza(); });
		Setare(T(TEXT("Dificultate")), T(TEXT("C\u00E2t de repede merg adversarii. Extrem = turul de referin\u021B\u0103 al pistei.")),
			[S]() { static const TCHAR* N[] = { TEXT("U\u0219or"), TEXT("Normal"), TEXT("Greu"), TEXT("Extrem") }; return T(N[FMath::Clamp(S->Dificultate, 0, 3)]); },
			[S, Salveaza, Ciclu](int32 D) { Ciclu(S->Dificultate, D, 0, 3); Salveaza(); });
		Buton(T(TEXT("\u00CENAPOI")), FText(), [this]() { ArataPagina(EVmaxPagina::Principal); }, true);
		break;
	}

	case EVmaxPagina::Setari:
		Titlu = T(TEXT("Set\u0103ri"));
		Subtitlu = T(TEXT("Se aplic\u0103 pe loc \u0219i se p\u0103streaz\u0103 pentru data viitoare."));
		Setare(T(TEXT("Calitate grafic\u0103")), T(TEXT("Epic \u0219i Cinematic: Lumen cu ray tracing, reflexii la rezolu\u021Bie \u00EEntreag\u0103, umbre virtuale. Cinematic\u0103 e cea mai frumoas\u0103, dar de dou\u0103 ori mai grea. Lumina volumetric\u0103 de la Medie \u00een sus. Coboar\u0103 dac\u0103 nu e fluid.")),
			[S]() { static const TCHAR* N[] = { TEXT("Sc\u0103zut\u0103"), TEXT("Medie"), TEXT("Ridicat\u0103"), TEXT("Epic\u0103"), TEXT("Cinematic\u0103") }; return T(N[FMath::Clamp(S->Calitate, 0, 4)]); },
			[S, Salveaza, Ciclu](int32 D) { Ciclu(S->Calitate, D, 0, 4); Salveaza(); });
		Setare(T(TEXT("Rezolu\u021Bie intern\u0103")), T(TEXT("Sub 100%, TSR reconstruie\u0219te imaginea: mai multe cadre pe secund\u0103, aproape aceea\u0219i claritate.")),
			[S]() { return T(FString::Printf(TEXT("%d%%"), S->Rezolutie)); }, [S, Salveaza](int32 D) { S->Rezolutie = FMath::Clamp(S->Rezolutie + D * 5, 50, 100); Salveaza(); });
		Setare(T(TEXT("Limit\u0103 cadre")), T(TEXT("Limita de cadre pe secund\u0103.")),
			[S]() { return S->LimitaFps > 0 ? T(FString::Printf(TEXT("%d fps"), S->LimitaFps)) : T(TEXT("F\u0103r\u0103")); },
			[S, Salveaza](int32 D) { static const int32 V[] = { 0, 60, 120, 144, 165, 240 }; int32 i = 0; for (int32 k = 0; k < 6; k++) if (V[k] == S->LimitaFps) i = k; S->LimitaFps = V[(i + D + 6) % 6]; Salveaza(); });
		Setare(T(TEXT("V-Sync")), T(TEXT("F\u0103r\u0103 rupturi \u00EEn imagine, cu pu\u021Bin\u0103 \u00EEnt\u00E2rziere la comenzi.")),
			[S, DaNu]() { return DaNu(S->bVSync); }, [S, Salveaza](int32) { S->bVSync = !S->bVSync; Salveaza(); });
		Setare(T(TEXT("Motion blur")), T(TEXT("Neclaritatea de mi\u0219care a unei camere reale.")),
			[S, DaNu]() { return DaNu(S->bNeclaritate); }, [S, Salveaza](int32) { S->bNeclaritate = !S->bNeclaritate; Salveaza(); });
		Setare(T(TEXT("Camer\u0103")), T(TEXT("GoPro pe casc\u0103 (ca \u00EEn film\u0103rile reale), ochii pilotului, sau din spatele kartului. \u00CEn curs\u0103: C sau Y.")),
			[S]() { static const TCHAR* N[] = { TEXT("Din spate"), TEXT("Departe"), TEXT("Cockpit"), TEXT("GoPro casc\u0103") }; return T(N[FMath::Clamp(S->Camera, 0, 3)]); },
			[S, Salveaza, Ciclu](int32 D) { Ciclu(S->Camera, D, 0, 3); Salveaza(); });
		Elemente.Last().bSpatiu = true;
		Setare(T(TEXT("Unghi GoPro")), T(TEXT("C\u00E2mpul vizual orizontal. 110-120 de grade = modul Wide/SuperView al unei GoPro.")),
			[S]() { return T(FString::Printf(TEXT("%d\u00B0"), FMath::RoundToInt32(S->FovGoPro))); }, [S, Salveaza](int32 D) { S->FovGoPro = FMath::Clamp(S->FovGoPro + D * 4.f, 84.f, 128.f); Salveaza(); });
		Setare(T(TEXT("Lentil\u0103 GoPro")), T(TEXT("Distorsiunea de lentil\u0103 ultra-wide, abera\u021Bia cromatic\u0103 \u0219i vignetarea camerei.")),
			[S, DaNu]() { return DaNu(S->bLentila); }, [S, Salveaza](int32) { S->bLentila = !S->bLentila; Salveaza(); });
		Setare(T(TEXT("Vibra\u021Bii camer\u0103")), T(TEXT("Vibra\u021Bia de la asfalt, borduri \u0219i lovituri, \u0219i mi\u0219carea capului la fr\u00E2nare \u0219i \u00EEn viraje.")),
			[S]() { return T(FString::Printf(TEXT("%d%%"), FMath::RoundToInt32(S->Tremur * 100.f))); }, [S, Salveaza](int32 D) { S->Tremur = FMath::Clamp(S->Tremur + D * 0.25f, 0.f, 2.f); Salveaza(); });
		Setare(T(TEXT("Asisten\u021B\u0103")), T(TEXT("Volan ajutat \u0219i fr\u00E2n\u0103 care nu blocheaz\u0103 ro\u021Bile. Oprit\u0103 = fizica pur\u0103, ca \u00EEn realitate (\u00EEn curs\u0103: T).")),
			[S, DaNu]() { return DaNu(S->bAsistat); }, [S, Salveaza](int32) { S->bAsistat = !S->bAsistat; Salveaza(); });
		Elemente.Last().bSpatiu = true;
		Buton(T(TEXT("\u00CENAPOI")), FText(), [this]() { Inapoi(); }, true);
		break;

	case EVmaxPagina::Controale:
		Titlu = T(TEXT("Controale"));
		Subtitlu = T(TEXT("Tastatur\u0103 / controller"));
		Buton(T(TEXT("\u00CENAPOI")), FText(), [this]() { ArataPagina(EVmaxPagina::Principal); });
		break;

	case EVmaxPagina::Pauza:
		Titlu = T(TEXT("Pauz\u0103"));
		Subtitlu = T(AVmaxGameMode::NumeMod(G->ModCurent));
		Buton(T(TEXT("CONTINU\u0102")), FText(), [W]() { if (W.IsValid()) W->Continua(); });
		Buton(T(TEXT("REPORNE\u0218TE")), T(TEXT("Aceea\u0219i curs\u0103, de la \u00EEnceput.")), [W]() { if (W.IsValid()) W->Reporneste(); });
		Buton(T(TEXT("SET\u0102RI")), FText(), [this]() { ArataPagina(EVmaxPagina::Setari); });
		Buton(T(TEXT("MENIU PRINCIPAL")), FText(), [W]() { if (W.IsValid()) W->InapoiLaMeniu(); }, true);
		break;

	case EVmaxPagina::Final:
	{
		Titlu = T(TEXT("Rezultate"));
		const TArray<FVmaxLoc> C = G->Clasament();
		int32 Loc = 0;
		for (int32 i = 0; i < C.Num(); i++) if (C[i].bJucator) Loc = i + 1;
		Subtitlu = T(FString::Printf(TEXT("%s \u00B7 %d ture \u00B7 ai terminat pe locul %d din %d"), *AVmaxGameMode::NumeMod(G->ModCurent), G->TureTotal(), Loc, C.Num()));
		Buton(T(TEXT("CURS\u0102 NOU\u0102")), FText(), [W]() { if (W.IsValid()) W->Reporneste(); });
		Buton(T(TEXT("MENIU PRINCIPAL")), FText(), [W]() { if (W.IsValid()) W->InapoiLaMeniu(); });
		break;
	}
	}
	Construieste();
	ConstruiesteTabel();
}

void SVmaxMeniu::Construieste()
{
	Lista->ClearChildren();
	for (int32 i = 0; i < Elemente.Num(); i++)
	{
		const bool bOpt = (bool)Elemente[i].Valoare;
		auto Culoare = [this, i]() { return FSlateColor(i == Ales ? Alb : GriDeschis); };
		TSharedRef<SHorizontalBox> Rand = SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().FillWidth(1.f).VAlign(VAlign_Center).Padding(22.f, 0.f, 0.f, 0.f)
			[
				SNew(STextBlock).Text(Elemente[i].Text).Font(Font("Bold", bOpt ? 18 : 25, bOpt ? 0 : 60)).ColorAndOpacity_Lambda(Culoare)
			];
		if (bOpt)
		{
			auto Sageata = [this, i](const TCHAR* Semn, int32 Pas)
			{
				return SNew(SButton).ButtonStyle(Gol()).IsFocusable(false).ContentPadding(FMargin(8.f, 0.f))
					.OnClicked_Lambda([this, i, Pas]() { Ales = i; Schimba(Pas); return FReply::Handled(); })
					[
						SNew(STextBlock).Text(T(Semn)).Font(Font("Bold", 20)).ColorAndOpacity_Lambda([this, i]() { return FSlateColor(i == Ales ? Rosu : FLinearColor(0.3f, 0.3f, 0.32f)); })
					];
			};
			Rand->AddSlot().AutoWidth().VAlign(VAlign_Center)
			[
				SNew(SHorizontalBox)
				+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[Sageata(TEXT("<"), -1)]
				+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)
				[
					SNew(SBox).WidthOverride(190.f).HAlign(HAlign_Center)
					[
						SNew(STextBlock).Font(Font("Regular", 18)).ColorAndOpacity_Lambda(Culoare)
						.Text_Lambda([this, i]() { return Elemente.IsValidIndex(i) && Elemente[i].Valoare ? Elemente[i].Valoare() : FText(); })
					]
				]
				+ SHorizontalBox::Slot().AutoWidth().VAlign(VAlign_Center)[Sageata(TEXT(">"), 1)]
			];
		}
		Lista->AddSlot().AutoHeight().Padding(0.f, Elemente[i].bSpatiu ? 18.f : 3.f, 0.f, 3.f)
		[
			SNew(SButton).ButtonStyle(Gol()).IsFocusable(false).ContentPadding(FMargin(0))
			.OnHovered_Lambda([this, i]() { if (CursorulS_aMiscat()) Ales = i; })
			.OnClicked_Lambda([this, i]()
			{
				if (Aparitie <= 0.3) return FReply::Handled();
				Ales = i;
				if (Elemente.IsValidIndex(i)) { if (Elemente[i].Actiune) Activeaza(); else Schimba(1); }
				return FReply::Handled();
			})
			[
				SNew(SBorder).BorderImage(Colturi()).Padding(FMargin(0.f, bOpt ? 10.f : 16.f, 16.f, bOpt ? 10.f : 16.f))
				.BorderBackgroundColor_Lambda([this, i, bOpt]() { return FSlateColor(i != Ales ? FLinearColor(1.f, 1.f, 1.f, bOpt ? 0.025f : 0.055f) : bOpt ? FLinearColor(1.f, 1.f, 1.f, 0.13f) : Rosu); })
				[
					Rand
				]
			]
		];
	}
}

void SVmaxMeniu::ConstruiesteTabel()
{
	Tabel->ClearChildren();
	auto Rand = [this](const FString& A, const FString& B, const FString& C, const FString& D, const FLinearColor& Cul, const char* Fel)
	{
		Tabel->AddSlot().AutoHeight().Padding(0.f, 3.f)
		[
			SNew(SHorizontalBox)
			+ SHorizontalBox::Slot().AutoWidth()[SNew(SBox).WidthOverride(56.f)[SNew(STextBlock).Text(T(A)).Font(Font(Fel, 17)).ColorAndOpacity(Cul)]]
			+ SHorizontalBox::Slot().AutoWidth()[SNew(SBox).WidthOverride(200.f)[SNew(STextBlock).Text(T(B)).Font(Font(Fel, 17)).ColorAndOpacity(Cul)]]
			+ SHorizontalBox::Slot().AutoWidth()[SNew(SBox).WidthOverride(150.f)[SNew(STextBlock).Text(T(C)).Font(Font(Fel, 17)).ColorAndOpacity(Cul)]]
			+ SHorizontalBox::Slot().AutoWidth()[SNew(SBox).WidthOverride(130.f)[SNew(STextBlock).Text(T(D)).Font(Font(Fel, 17)).ColorAndOpacity(Cul)]]
		];
	};
	if (Pagina == EVmaxPagina::Final)
	{
		const AVmaxGameMode* G = Mod.Get();
		if (!G) return;
		Rand(TEXT("POZ"), TEXT("PILOT"), TEXT("TIMP"), TEXT("CEL MAI BUN"), Gri, "Bold");
		const TArray<FVmaxLoc> C = G->Clasament();
		float Primul = 0.f;
		for (int32 i = 0; i < C.Num(); i++)
		{
			const FVmaxLoc& L = C[i];
			if (i == 0 && L.bTerminat) Primul = L.Timp;
			const FString Tm = !L.bTerminat ? FString::Printf(TEXT("tur %d"), FMath::Max(1, L.Tur)) : (i == 0 || Primul <= 0.f) ? Timp(L.Timp) : FString::Printf(TEXT("+%.3f"), L.Timp - Primul);
			Rand(FString::FromInt(i + 1), L.Nume, Tm, Timp(L.CelMaiBun), L.bJucator ? Rosu : Alb, L.bJucator ? "Bold" : "Regular");
		}
	}
	else if (Pagina == EVmaxPagina::Controale)
	{
		const TCHAR* R[][3] = {
			{ TEXT("Accelera\u021Bie"), TEXT("W / Sus"), TEXT("RT") },
			{ TEXT("Fr\u00E2n\u0103, mar\u0219arier"), TEXT("S / Jos"), TEXT("LT") },
			{ TEXT("Volan"), TEXT("A D / St\u00E2nga Dreapta"), TEXT("stick st\u00E2nga") },
			{ TEXT("Boost (butonul verde)"), TEXT("Shift / Space"), TEXT("A") },
			{ TEXT("Camer\u0103"), TEXT("C"), TEXT("Y") },
			{ TEXT("Reporne\u0219te"), TEXT("R"), TEXT("B") },
			{ TEXT("Pauz\u0103"), TEXT("P / Esc"), TEXT("Start") },
			{ TEXT("Asisten\u021B\u0103"), TEXT("T"), TEXT("") },
			{ TEXT("Comenzi pe ecran"), TEXT("I"), TEXT("View") },
		};
		for (const auto& L : R)
		{
			Tabel->AddSlot().AutoHeight().Padding(0.f, 4.f)
			[
				SNew(SHorizontalBox)
				+ SHorizontalBox::Slot().AutoWidth()[SNew(SBox).WidthOverride(230.f)[SNew(STextBlock).Text(T(L[0])).Font(Font("Regular", 16)).ColorAndOpacity(GriDeschis)]]
				+ SHorizontalBox::Slot().AutoWidth()[SNew(SBox).WidthOverride(210.f)[SNew(STextBlock).Text(T(L[1])).Font(Font("Bold", 16)).ColorAndOpacity(Alb)]]
				+ SHorizontalBox::Slot().AutoWidth()[SNew(STextBlock).Text(T(L[2])).Font(Font("Bold", 16)).ColorAndOpacity(Alb)]
			];
		}
	}
}

void SVmaxMeniu::Muta(int32 Pas)
{
	if (Elemente.Num() == 0) return;
	Ales = (Ales + Pas + Elemente.Num()) % Elemente.Num();
}

void SVmaxMeniu::Activeaza()
{
	if (!Elemente.IsValidIndex(Ales)) return;
	if (Elemente[Ales].Actiune) { TFunction<void()> A = Elemente[Ales].Actiune; A(); }
	else Schimba(1);
}

void SVmaxMeniu::Schimba(int32 Pas)
{
	if (Elemente.IsValidIndex(Ales) && Elemente[Ales].Schimba) Elemente[Ales].Schimba(Pas);
}

void SVmaxMeniu::Inapoi()
{
	AVmaxGameMode* G = Mod.Get();
	switch (Pagina)
	{
	case EVmaxPagina::Moduri:
	case EVmaxPagina::Controale: ArataPagina(EVmaxPagina::Principal); break;
	case EVmaxPagina::Setari: ArataPagina(PaginaInapoi); break;
	case EVmaxPagina::Pauza: if (G) G->Continua(); break;
	default: break;
	}
}

FReply SVmaxMeniu::OnKeyDown(const FGeometry& MyGeometry, const FKeyEvent& InKeyEvent)
{
	const FKey K = InKeyEvent.GetKey();
	if (K == EKeys::Up || K == EKeys::W || K == EKeys::Gamepad_DPad_Up || K == EKeys::Gamepad_LeftStick_Up) { Muta(-1); return FReply::Handled(); }
	if (K == EKeys::Down || K == EKeys::S || K == EKeys::Gamepad_DPad_Down || K == EKeys::Gamepad_LeftStick_Down) { Muta(1); return FReply::Handled(); }
	if (K == EKeys::Left || K == EKeys::A || K == EKeys::Gamepad_DPad_Left || K == EKeys::Gamepad_LeftStick_Left) { Schimba(-1); return FReply::Handled(); }
	if (K == EKeys::Right || K == EKeys::D || K == EKeys::Gamepad_DPad_Right || K == EKeys::Gamepad_LeftStick_Right) { Schimba(1); return FReply::Handled(); }
	if (K == EKeys::Enter || K == EKeys::SpaceBar || K == EKeys::Gamepad_FaceButton_Bottom)
	{
		// o tasta tinuta apasata (repetare) sau ramasa apasata din pagina anterioara nu trece prin doua meniuri deodata
		if (!InKeyEvent.IsRepeat() && Aparitie > 0.3) Activeaza();
		return FReply::Handled();
	}
	if (InKeyEvent.IsRepeat() && Aparitie <= 0.3) return FReply::Handled();
	if (K == EKeys::Escape || K == EKeys::BackSpace || K == EKeys::Gamepad_FaceButton_Right || K == EKeys::P || K == EKeys::Gamepad_Special_Right) { Inapoi(); return FReply::Handled(); }
	return FReply::Unhandled();
}

FReply SVmaxMeniu::OnMouseWheel(const FGeometry& MyGeometry, const FPointerEvent& MouseEvent)
{
	Muta(MouseEvent.GetWheelDelta() > 0 ? -1 : 1);
	return FReply::Handled();
}

void SVmaxMeniu::Tick(const FGeometry& AllottedGeometry, const double InCurrentTime, const float InDeltaTime)
{
	SCompoundWidget::Tick(AllottedGeometry, InCurrentTime, InDeltaTime);
	Aparitie += InDeltaTime;
	SetRenderOpacity((float)FMath::Clamp(Aparitie * 5.0, 0.0, 1.0));
}
