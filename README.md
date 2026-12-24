# VMAX Titan – Karting Simulator

Simulator de karting indoor pe pistă cu 2 niveluri, pentru joc local (neoficial).

- `index.html` – jocul complet într-un singur fișier. Se deschide în Chrome, Edge sau Firefox și merge offline.
- Moduri: contra cronometru (start lansat, reluare instant cu R, 6 puncte de control, medalii, top 10 local, fantome, provocare prin link), cursă cu adversari, 2 jucători pe ecran împărțit, online. Merge cu tastatură, controller, telefon și volan cu pedale (calibrare în Setări).
- Clase, ca la pistă: Junior 40 km/h, Adult 60 km/h cu 6 s de boost, VMAX 70 km/h cu boost permanent. VMAX se deblochează cu un tur sub 51,00 s la Adult, pragul de pe vmaxtitan.ro.
- Fizică (`src/physics.js`): 4 roți, 480 de pași pe secundă, punte spate rigidă, frână doar pe spate, transfer de greutate, aderență mai mare pe linia cauciucată. Timpul se ia exact la trecerea liniei. Masele, puterile și aderența sunt estimări, reglate după pragul de 51 s; se schimbă în `KART_SPECS`.
- Turul de referință: `node tools/reflap.mjs <cale>/three.module.js adult 600 1 adult.json` (la fel `vmax`, `junior`), apoi `node tools/pack.mjs adult.json vmax.json junior.json`. Refă-l după orice schimbare de fizică: din el ies medaliile, fantoma și ritmul AI-ului.
- Online 2–10 jucători: unul creează o cameră și primește un cod din 5 cifre, ceilalți intră cu codul (sau cu link-ul de invitație). Doar oameni, fără AI. Gazda e centrul: primește pozițiile tuturor și le trimite mai departe. Legătură directă (WebRTC prin PeerJS) sau, dacă rețeaua o blochează, printr-un releu public MQTT; modul online cere internet, restul jocului merge și offline.
- Hala e refăcută după pozele de la VMAX Titan: tavan și grinzi negre, tuburi LED suspendate, stâlpi îmbrăcați în carouri, parapete din plastic negru cu arcuri roșii și blocuri hexagonale, schelă de aluminiu la standuri (`src/hall.js`, `src/surfaces.js`). Lumina tuburilor și reflexiile lor se calculează pe fiecare pixel (`src/light.js`).
- Setarea „Grafică” din meniu: Scăzută / Medie / Înaltă / Ultra. Pe telefon pornește pe Medie; pe calculator pe Ultra dacă placa video e puternică, altfel pe Înaltă:
  - reflexii ale halei (tuburile LED, bannerele) pe karturi și pe căști;
  - asfalt cu relief fin, mai lucios pe linia ideală, unde cauciucul l-a lustruit;
  - umbre reale de la lumina din tavan, pentru karturi, parapete și poduri;
  - lămpi și LED-uri care strălucesc (bloom), plus antialiasing;
  - urme de cauciuc care rămân pe pistă la derapaje și frânări, fum fin de cauciuc și scântei când freci parapetul;
  - kartul se înclină în viraje și la frânare, iar pilotul se apleacă;
  - lumina halei calculată o dată la pornire: pete de lumină sub lămpi, umbră pe pista de jos, sub pod (pe toate nivelurile);
  - ocluzie ambientală (GTAO), cu umbre de contact sub karturi și la baza parapetelor (Ultra);
  - efect de lentilă (Înaltă/Ultra): neclaritate la marginile imaginii la viteză mare, aberație cromatică, nuanță de culoare, vignetă, granulație fină;
  - pilot cu cască lăcuită, vizor fumuriu, dungi, umeri și guler;
  - sunet de motor electric (ca la karturile VMAX) și zgomot de rulare al pneurilor.
- `assets/rsx2_lod*.glb` – modelul 3D Sodi RSX2 (convertit din FBX-ul pentru Unreal: șasiu, 4 roți, volan, cu texturi), în 3 niveluri de detaliu, ales după calitatea grafică: Medie = 16k triunghiuri, Înaltă = 41k, Ultra = 96k. Culoarea roșie se înlocuiește cu culoarea fiecărui kart, iar „10” de pe bot cu numărul lui. Volanul e cel Tekneex, construit separat. Modelul se încarcă doar de pe site; dacă deschizi `index.html` ca fișier local sau alegi grafica Scăzută, jocul folosește kartul desenat din cod.
- `src/` – codul sursă. Pentru rebuild: `node build.mjs <cale>/node_modules/three/build/three.module.min.js <cale>/node_modules/peerjs/dist/peerjs.min.js`. Folosește three.js 0.170 și PeerJS 1.5; în același `node_modules` trebuie să fie și `esbuild`, `@fontsource/saira`, `@fontsource/saira-condensed`, care împachetează post-procesarea din `three/examples`.
- `unreal/VMAXTitan/` – proiect de pornire pentru Unreal Engine 5.9: hala, kartul, pilotul, luminile și fizica jocului. Pașii sunt în `unreal/VMAXTitan/CITESTE-MA.md`.

### Pilotul 3D și volanul
- `assets/pilot/`: pilotul VMAX (schelet de 15 oase) și volanul RSX2 cu placă de carbon, în trei niveluri de detaliu, pregătite din modelele Blender cu `tools/pilot/export.py`.
- `src/pilot.js` le încarcă, le îmbracă și ține mâinile pe mânere când se rotește volanul. Deschis ca fișier local, jocul folosește pilotul sculptat, mai simplu.
- Vederea din cockpit se reglează din `COCK` (`src/main.js`): poziția ochilor, înclinarea privirii, unghiul camerei și locul umerilor. În cockpit trunchiul e ascuns, iar brațele se întind natural spre volan.
- Asfaltul e mat, fără oglindire (`ground` din `src/surfaces.js`).

### Interfața și ghidajul
- HUD-ul (`src/hud.js`, stilurile în `src/index.template.html`) se măsoară în `--u`, o unitate care crește cu ecranul. Sus: timpul, sectoarele și bara de diferență (capătul barei = o secundă). Dreapta jos: viteza, pedalele și boost-ul, o celulă = o secundă.
- Linia ajutătoare (`aidPlan` în `src/look.js`) calculează din viteza ta de acum și din boost-ul rămas: verde = accelerează, albastru = boost, galben = ridică piciorul, roșu = frânează. Zonele de boost vin din turul de referință și apar și pe hartă.

### Texturi foto și pilot
- Relieful texturilor se calculează la pornire din poze (`src/photo.js`), ca pante pe pixel de textură, deci rămâne neted și de aproape.
- `assets/tex/*.jpg`: texturi fotografice (generate), incluse în `index.html` de `build.mjs`; se aplică din `src/photo.js` și `src/surfaces.js`.
- Pilotul e sculptat în `tools/driver` (`sculpt.c` + `mesh.py`), iar rezultatul e în `src/driverdata.js`; scheletul brațelor e în `src/driver.js`.
