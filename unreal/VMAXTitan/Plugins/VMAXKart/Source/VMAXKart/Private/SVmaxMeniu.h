// Meniul jocului: se conduce cu mouse, tastatura sau controller.
#pragma once

#include "CoreMinimal.h"
#include "Widgets/SCompoundWidget.h"

class AVmaxGameMode;
class SVerticalBox;

enum class EVmaxPagina : int32
{
	Principal,
	Moduri,
	Setari,
	Controale,
	Pauza,
	Final
};

class SVmaxMeniu : public SCompoundWidget
{
public:
	SLATE_BEGIN_ARGS(SVmaxMeniu) {}
		SLATE_ARGUMENT(TWeakObjectPtr<AVmaxGameMode>, Mod)
	SLATE_END_ARGS()

	void Construct(const FArguments& InArgs);
	void ArataPagina(EVmaxPagina P);

	virtual bool SupportsKeyboardFocus() const override { return true; }
	virtual FReply OnKeyDown(const FGeometry& MyGeometry, const FKeyEvent& InKeyEvent) override;
	virtual FNavigationReply OnNavigation(const FGeometry& MyGeometry, const FNavigationEvent& InNavigationEvent) override { return FNavigationReply::Stop(); }
	virtual FReply OnMouseWheel(const FGeometry& MyGeometry, const FPointerEvent& MouseEvent) override;

private:
	struct FElement
	{
		FText Text;
		FText Descriere;
		TFunction<void()> Actiune;                 // buton
		TFunction<FText()> Valoare;                // optiune: textul valorii
		TFunction<void(int32)> Schimba;            // optiune: -1 / +1
		bool bSpatiu = false;                      // un mic spatiu inainte
	};

	TWeakObjectPtr<AVmaxGameMode> Mod;
	TSharedPtr<SVerticalBox> Lista;
	TSharedPtr<SVerticalBox> Tabel;
	TArray<FElement> Elemente;
	int32 Ales = 0;
	EVmaxPagina Pagina = EVmaxPagina::Principal;
	EVmaxPagina PaginaInapoi = EVmaxPagina::Principal;
	FText Titlu;
	FText Subtitlu;
	double Aparitie = 0;

	void Construieste();
	void ConstruiesteTabel();
	void Muta(int32 Pas);
	void Activeaza();
	void Schimba(int32 Pas);
	void Inapoi();
	void Setare(const FText& Nume, const FText& Despre, TFunction<FText()> Val, TFunction<void(int32)> Sch);
	void Buton(const FText& Nume, const FText& Despre, TFunction<void()> Act, bool bSpatiu = false);
	virtual void Tick(const FGeometry& AllottedGeometry, const double InCurrentTime, const float InDeltaTime) override;
};
