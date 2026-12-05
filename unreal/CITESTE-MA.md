# VMAX Titan în Unreal Engine 5.9

Pista din jocul web, exportată ca model 3D pentru Unreal.

| Fișier | Ce e |
|---|---|
| `VMAX_Pista.glb` | Pista pe 2 niveluri și hala: asfalt, borduri, parapete cu anvelope, podul cu sticlă, grila de start, linia de sosire, bannere, LED-uri, lămpi, coloane, zona de parcare. Fiecare parte e o piesă separată (de exemplu `Asfalt`, `Anvelope_Rosii`, `LED_Rosu`), ca să-i poți pune materiale noi. |
| `Linie_Centru_Pista.csv` | Mijlocul pistei, câte un punct pe metru, de la linia de start în sensul cursei (636 m, lățime 7 m). Îl folosim mai târziu pentru linia de cursă a adversarilor AI. |

Unitățile sunt metri. Unreal le transformă singur în centimetri la import.

## 1. Proiectul
1. Epic Games Launcher → Unreal Engine 5.9 → **Launch**.
2. **Games → Vehicle**, varianta **Blueprint**, Quality **Maximum**, bifează **Starter Content**. Numele: `VMAXTitan`.
3. Pentru RTX 4070 Super: *Edit → Project Settings → Rendering* și activează **Support Hardware Ray Tracing**. Reflexiile pe asfaltul ud ies mult mai bine. Repornește editorul când îți cere.

## 2. Importul pistei
1. Descarcă `VMAX_Pista.glb` din repo (pe GitHub: fișierul → **Download raw file**).
2. În Unreal: Content Browser → folder nou `Pista` → trage fișierul `.glb` înăuntru.
3. La opțiunile de import lasă totul implicit și apasă **Import**.
4. Creează un nivel gol (*File → New Level → Empty Open World* sau *Basic*) și trage piesele în scenă. Pune-le pe toate la poziția **0, 0, 0**, ca să se potrivească între ele.

## 3. Coliziune (ca mașina să meargă pe pistă)
Pentru `Asfalt`, `Borduri_*`, `Pod_Placa`, `Parapet_Panouri`, `Anvelope_Rosii` și `Hala_Podea`:
deschide mesh-ul → *Details → Collision → Collision Complexity* → **Use Complex Collision As Simple** → Save.

## 4. Primele retușuri pentru look-ul din poză
- **Asfalt ud:** deschide materialul `M_Asfalt`, pune *Roughness* pe aproximativ **0.15–0.25**. Mai târziu îl înlocuim cu un asfalt de pe Fab.
- **LED-uri și lămpi** (`M_LED_Rosu`, `M_Lampi_Tavan`, `M_Lumini_Sub_Pod`, `M_Bannere_VMAX`): înmulțește culoarea emisivă cu **10–30**, ca să lumineze cu Lumen.
- **Lumină:** hala e închisă, deci șterge sau micșorează *Directional Light* și *Sky Atmosphere*. Adaugă câteva **Rect Light** sub lămpile din tavan.
- **Ceață:** *Exponential Height Fog* cu **Volumetric Fog** pornit, densitate mică.
- **Post Process Volume** cu *Infinite Extent* bifat: Bloom ~1, Motion Blur ~0.5, Exposure manual.

## 5. Kartul
Pentru început folosește mașina din șablonul Vehicle: pune *Player Start* pe linia de start (lângă cifra 1 de pe grilă). Apoi o înlocuim cu un kart: model de pe Fab sau din Blender, cu setări de grip mare.
