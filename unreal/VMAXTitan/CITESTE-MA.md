# VMAX Titan în Unreal Engine 5.9

Proiect de pornire: hala, pista, kartul și pilotul tău 3D, luminile și fizica din jocul web.

**Important:** proiectul a fost scris și verificat în afara Unreal. Nu a fost încă deschis în editor, deci la prima rulare pot apărea lucruri de corectat. Vezi „Dacă ceva nu merge”.

## 1. Instalează Unreal

1. Instalează **Unreal Engine 5.9** din Epic Games Launcher (actualizează întâi launcherul).
2. La *Options* bifează și **Engine Source** și **Templates and Feature Packs**.

## 2. Construiește hala (fără cod, fără Visual Studio)

1. Pune dosarul `VMAXTitan` într-un loc scurt, de exemplu `D:\Unreal\VMAXTitan`.
2. Deschide `VMAXTitan.uproject`.
3. La întrebarea „O construiesc acum?” apasă **Yes**. Mai târziu o găsești în meniul **VMAX > Construieste hala**.
4. Așteaptă importul, apoi compilarea shaderelor (dreapta jos). Prima dată poate dura mult.

Rezultatul e nivelul `/Game/VMAX/Harti/VMAX_Titan`. Dacă rulezi din nou, se face un nivel nou, iar al tău rămâne neatins.

## 3. Pornește kartul care se conduce

1. Instalează **Visual Studio 2026 Community** (gratuit) cu *Desktop development with C++* și *Game development with C++*. La *Individual components* adaugă **MSVC v14.50** (x64/x86): Unreal 5.9 nu merge cu 14.51. Dacă lipsește, scriptul de mai jos te întreabă și îl instalează.
2. Închide Unreal și rulează `Compileaza_fizica.bat`.
3. Deschide proiectul, apoi **VMAX > Pune kartul care se conduce**, apoi **Play**.

| Comandă | Taste | Controller |
|---|---|---|
| Accelerație, frână | W, S | RT, LT |
| Volan | A, D | stick stânga |
| Boost | Shift sau Space | A |
| Camera | C | Y |
| De la capăt | R | B |
| Asistat / pur | T | |

**VMAX > Adauga un adversar** pune un kart care merge singur. Deocamdată karturile trec unul prin altul.

## 4. Ce urmează pentru super-realism

1. **Asfaltul:** pornește pluginul *Fab* (Edit > Plugins; în proiect e oprit, vezi mai jos), apoi ia un asfalt Megascans și pune-l în locul lui `M_Asfalt`. E schimbarea care se vede cel mai mult.
2. **Lumina:** **VMAX > Imagine: calitate maxima** (sau **mai rapida**) reface materialele, lumina și expunerea pe nivelul deschis. Valorile se schimbă la începutul lui `Content/Python/vmax_imagine.py`.
3. **Decalcomanii:** urme de cauciuc, zgârieturi pe parapeți, praf la margine.
4. **Pilotul:** materiale de țesătură cu *Cloth shading* pe combinezon.
5. **Sunetul:** motor electric și cauciucuri, în MetaSounds.

## Efectele și de unde se reglează

Toate se aplică din **VMAX > Imagine: calitate maxima**. Reglajele sunt la începutul lui `Content/Python/vmax_imagine.py`; după ce le schimbi, repornește Unreal și apasă din nou butonul.

| Efect | Cum e făcut | Reglaj |
|---|---|---|
| Instanțiere procedurală | actorul `Detalii instantiate`: firimituri de cauciuc și stive de anvelope | în *Details*: Firimituri, Anvelope Pe Stiva, Samanta |
| Texturi PBR | asfalt și beton la 4096 px (`Surse/Texturi`) | tabelul `MATERIALE` |
| Reflexii | Lumen cu ray tracing (*hit lighting*) | `raze_reflexii` |
| Bloom | convoluție, pornit de LED-uri și lămpi | `BLOOM` |
| Lumină volumetrică | ceață fină și reflectoare pe stâlpi | `CEATA`, `RAZE`, `PROIECTOR_LM` |
| Gradare de culoare | umbre puțin reci, alb neutru | `CULOARE` |

Reflexiile planare nu sunt folosite: Unreal nu le desenează cât timp Lumen e pornit.

## Unde e fiecare lucru

- `Surse/Modele`: modelele GLB. `Surse/pozitii.json`: pozițiile stâlpilor, lămpilor și karturilor.
- `Content/Python/vmax_hala.py`: scriptul care construiește nivelul.
- `Content/Python/vmax_imagine.py`: materialele, lumina și claritatea.
- `Plugins/VMAXKart`: kartul. Reglajele fizicii sunt în `Private/Fizica/VmaxPhysics.h` (`SpecRSX2`: viteză, masă, aderență, frână).

## Dacă ceva nu merge

- **VMAX > Verifica proiectul** spune ce lipsește și dacă axele sunt corecte.
- Trimite-i lui Claude rândurile roșii din *Window > Output Log* sau fișierul `Erori_compilare.txt`, dacă nu merge compilarea.
- **„Missing Modules: Fab, FabToolset”:** instalarea Unreal are pluginul Fab incomplet. Proiectul îl ține oprit, ca să se poată deschide. Ca să-l repari: Epic Games Launcher > Library > cele trei puncte de lângă Launch la 5.9 > *Manage modules and plugins* (sau *Verify*), apoi pornește-l din Edit > Plugins.
- Imagine prea lentă: *Settings > Engine Scalability > High*. Prea întunecată sau prea albă: așteaptă shaderele, apoi schimbă `EXPUNERE` în `vmax_imagine.py`.
- În *Project Settings > Rendering* trebuie să fie pornite **Support Hardware Ray Tracing** și **MegaLights**.

## Ce nu e încă aici

Coliziuni între karturi, sunet, ghidajul de pe jos, meniul și clasamentul din jocul web.
