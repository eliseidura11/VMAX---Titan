# VMAX Titan în Unreal Engine 5.9

Proiect de pornire: hala, pista, kartul și pilotul tău 3D, luminile și fizica din jocul web.

**Important:** proiectul a fost scris și verificat în afara Unreal. Nu a fost încă deschis în editor, deci la prima rulare pot apărea lucruri de corectat. Vezi „Dacă ceva nu merge”.

## Nivelul VMAX Test: grafica din jocul de test

Meniul **VMAX > Construieste nivelul VMAX Test** face un nivel nou, `/Game/VMAX/Harti/VMAX_Test`, cu pista și hala scoase exact din jocul de test: asfaltul cu linia de cauciuc, bordurile, parapetele cu siglă, etajul, schela de start, bannerele, anvelopele și lămpile. Nivelul vechi `VMAX_Titan` rămâne neatins.

Pe calculator:

1. Închide Unreal.
2. Descarcă ultima versiune de pe GitHub și copiaz-o peste proiect (sau pune dosarul `VMAXTitan` într-un loc nou, de exemplu `D:\Unreal\VMAXTitan`).
3. Dacă ai construit proiectul înainte de 29 decembrie, mută dosarul `Content\VMAX` în afara proiectului, ca să se importe kartul V10.
4. Rulează `Compileaza_fizica.bat`.
5. Deschide `VMAXTitan.uproject` și apasă **Yes** la întrebarea despre VMAX Test (sau alege-l din meniul VMAX).
6. Așteaptă shaderele, apoi **Play**.

Dacă e prea întunecat sau prea luminos, schimbă `INTUNERIC` în `Content/Python/vmax_test.py` (mai mare = mai întunecat) și construiește nivelul din nou. În joc, pune **Setări > Motion blur** pe Oprit: altfel roțile și marginile se văd în dâre.

## Actualizare: kartul și pilotul V10 (dacă ai deja proiectul construit)

Kartul și pilotul sunt acum versiunea V10 din VMAX Test (textură 4K, costum din piele întoarsă, matlasat și tricot, cască nouă). Unreal nu reimportă singur modelele, așa că:

1. Închide Unreal.
2. Ia ultima versiune de pe GitHub (`git pull`, sau descarcă din nou arhiva și copiaz-o peste proiect).
3. Mută dosarul `VMAXTitan\Content\VMAX` în afara proiectului (de exemplu pe Desktop). E copia ta de siguranță; dacă ai modificat ceva de mână în nivel, rămâne acolo. Totul din el se reface din scripturi.
4. Rulează `Compileaza_fizica.bat` (s-au schimbat camera din cockpit și poziția pilotului).
5. Deschide proiectul, răspunde **Yes** la „O construiesc acum?”, apoi **VMAX > Imagine: calitate maxima** și **VMAX > Pune kartul care se conduce**.

Modelele se pot regenera cu `Surse/converteste_v10.py`.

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

La **Play** apare meniul: **Joacă** (Contra cronometru, Cursă, **VMAX: boost nelimitat**), **Setări** (grafică, rezoluție, limită de cadre, V-Sync, motion blur, cameră, unghi și lentilă GoPro, vibrații, asistență) și **Controale**. Adversarii, turele și dificultatea se aleg sub moduri. Setările se păstrează.

| Comandă | Taste | Controller |
|---|---|---|
| Accelerație, frână | W, S | RT, LT |
| Volan | A, D | stick stânga |
| Boost (pilotul apasă butonul verde de pe volan) | Shift sau Space | A |
| Camera: GoPro pe cască, cockpit, din spate, departe | C | Y |
| De la capăt | R | B |
| Pauză | P (Esc în jocul pornit separat) | Start |
| Asistat / pur | T | |

În editor, Esc oprește Play; pentru pauză folosește P.

Karturile se lovesc între ele. Adversarii depășesc pe partea liberă.

## 4. Ce urmează pentru super-realism

1. **Asfaltul:** pornește pluginul *Fab* (Edit > Plugins; în proiect e oprit, vezi mai jos), apoi ia un asfalt Megascans și pune-l în locul lui `M_Asfalt`. E schimbarea care se vede cel mai mult.
2. **Lumina:** **VMAX > Imagine: calitate maxima** (sau **mai rapida**) reface materialele, lumina și expunerea pe nivelul deschis. Valorile se schimbă la începutul lui `Content/Python/vmax_imagine.py`.
   Tot de aici vin:
   - hărțile PBR (normală + ORM) pe parapeți, borduri, vopsea, bannere;
   - bloom-ul pe LED-uri;
   - color grading-ul (umbre reci, lumini calde, curbă de film);
   - aerul volumetric din hală.

   Reflexia planară e scoasă. Pe asfaltul și betonul aspre nu schimba niciun pixel față de reflexiile Lumen, dar costa ~4 ms. Dacă faci o podea lucioasă (rugozitate sub 0.2), pune `planar=50` în `PROFILE['max']`.
   Lămpile, stâlpii și karturile parcate sunt instanțiate (un singur actor `Instante_...` pentru fiecare model, în dosarul VMAX/Instante).
   În joc, **Setări > Calitate grafică** pornește lumina volumetrică de la *Medie* în sus. *Epică* merge la ~70 fps (13 ms pe placa video). *Cinematică* merge la ~40 fps (24 ms).
3. **Decalcomanii:** urme de cauciuc, zgârieturi pe parapeți, praf la margine.
4. **Pilotul:** materiale de țesătură cu *Cloth shading* pe combinezon.
5. **Sunetul:** motor electric și cauciucuri, în MetaSounds.

## Efectele și de unde se reglează

Toate se aplică din **VMAX > Imagine: calitate maxima**. Reglajele sunt la începutul lui `Content/Python/vmax_imagine.py`; după ce le schimbi, repornește Unreal și apasă din nou butonul.

| Efect | Cum e făcut | Reglaj |
|---|---|---|
| Instanțiere procedurală | actorul `Detalii instantiate`: firimituri de cauciuc și stive de anvelope | în *Details*: Firimituri, Anvelope Pe Stiva, Samanta |
| Texturi PBR | asfalt și beton la 4096 px (`Surse/Texturi`) | tabelul `MATERIALE` |
| Reflexii | Lumen cu ray tracing | *Setări > Calitate grafică* în joc |
| Bloom | pornit de LED-uri, lămpi și ecran | `bloom_intensity` în `_camera` |
| Lumină volumetrică | ceață fină și reflectoare pe stâlpi | `ceata` în `PROFILE`, `RAZE`, `PROIECTOR_LM` |
| Uzura pistei | cauciuc pe linia de cursă și praf la margini (`T_Uzura_Pista`) | `CAUCIUC_PISTA`, `PRAF_PISTA` |
| Parapeți loviți | frecături, zgârieturi și praf (`T_Uzura_Parapet`) | `URME_PARAPET` |
| Murdărie | pereți, stâlpi și anvelope mai prăfuite spre podea | `MURDARIE` |
| Kart folosit | praf, pete mate și zgârieturi fine | `KART_FOLOSIT` |
| Costum din stofă | piele întoarsă, flex, matlasat și tricot, cu umbrire Cloth | funcția `_pilot` |
| Lămpi diferite | fiecare puțin mai rece sau mai caldă, câteva mai slabe | `LAMPI_DIFERITE` |
| Umbre | cât de mult se vede hala în zonele întunecate | `UMBRE` (0 = negru, 1 = normal, 1.5 = foarte deschis) |
| Gradare de culoare | umbre reci, lumini calde | `color_...` în `_camera` |

Reflexia planară e oprită: măsurată în joc, nu schimba nimic vizibil și costa ~4 ms.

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

Sunetul (motor electric, cauciucuri) și ghidajul de pe jos din jocul web. Pilotul e modelul din jocul web: pentru un pilot fotorealist e nevoie de un model nou (de exemplu un MetaHuman așezat în kart).
