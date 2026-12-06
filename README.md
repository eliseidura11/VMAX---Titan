# VMAX Titan – Karting Simulator

Simulator de karting indoor pe pistă cu 2 niveluri, pentru joc local (neoficial).

- `index.html` – jocul complet într-un singur fișier. Se deschide în Chrome, Edge sau Firefox și merge offline.
- Moduri: cursă cu adversari, antrenament cu fantomă, 2 jucători pe ecran împărțit, comenzi tactile, first person.
- Online 2–10 jucători: unul creează o cameră și primește un cod din 5 cifre, ceilalți intră cu codul (sau cu link-ul de invitație). Doar oameni, fără AI. Gazda e centrul: primește pozițiile tuturor și le trimite mai departe. Legătură directă (WebRTC prin PeerJS) sau, dacă rețeaua o blochează, printr-un releu public MQTT; modul online cere internet, restul jocului merge și offline.
- `src/` – codul sursă. Pentru rebuild: `node build.mjs <cale>/three.module.min.js <cale>/peerjs.min.js` (three.js 0.170, PeerJS 1.5).
- `unreal/` – pista exportată pentru Unreal Engine 5 (`VMAX_Pista.glb`, linia de centru) și pașii de import în `unreal/CITESTE-MA.md`.
