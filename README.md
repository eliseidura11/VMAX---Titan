# VMAX Titan – Karting Simulator

Simulator de karting indoor pe pistă cu 2 niveluri, pentru joc local (neoficial).

- `index.html` – jocul complet într-un singur fișier. Se deschide în Chrome, Edge sau Firefox și merge offline.
- Moduri: cursă cu adversari, antrenament cu fantomă, 2 jucători pe ecran împărțit, comenzi tactile, first person.
- Online 2–10 jucători: unul creează o cameră și primește un cod din 5 cifre, ceilalți intră cu codul (sau cu link-ul de invitație). Doar oameni, fără AI. Gazda e centrul: primește pozițiile tuturor și le trimite mai departe. Legătură directă (WebRTC prin PeerJS) sau, dacă rețeaua o blochează, printr-un releu public MQTT; modul online cere internet, restul jocului merge și offline.
- Grafică realistă, cu setarea „Grafică” din meniu (Scăzută / Medie / Înaltă / Ultra; pe telefon pornește pe Medie, pe calculator pe Înaltă):
  - reflexii ale halei (lămpile din tavan, banda LED) pe asfalt, pe karturi și pe căști;
  - asfalt cu relief fin, mai lucios pe linia ideală, unde cauciucul l-a lustruit;
  - umbre reale de la lumina din tavan, pentru karturi, parapete și poduri;
  - lămpi și LED-uri care strălucesc (bloom), plus antialiasing;
  - urme de cauciuc care rămân pe pistă la derapaje și frânări, fum fin de cauciuc și scântei când freci parapetul;
  - kartul se înclină în viraje și la frânare, iar pilotul se apleacă;
  - sunet de motor electric (ca la karturile VMAX) și zgomot de rulare al pneurilor.
- `src/` – codul sursă. Pentru rebuild: `node build.mjs <cale>/node_modules/three/build/three.module.min.js <cale>/node_modules/peerjs/dist/peerjs.min.js`. Folosește three.js 0.170 și PeerJS 1.5; în același `node_modules` trebuie să fie și `esbuild`, care împachetează post-procesarea din `three/examples`.
- `unreal/` – pista exportată pentru Unreal Engine 5 (`VMAX_Pista.glb`, linia de centru) și pașii de import în `unreal/CITESTE-MA.md`.
