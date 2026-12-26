<p align="center">
  <img src="docs/banner.png" alt="Photo Sorter" width="100%">
</p>

<p align="center">
  <a href="https://davidbabjarcik.github.io/photo-sorter/"><b>▶ Otvoriť appku</b></a>
  &nbsp;·&nbsp;
  <a href="#-spustenie-lokálne">Spustiť lokálne</a>
  &nbsp;·&nbsp;
  <a href="SYNOLOGY.md">Nasadiť na Synology</a>
</p>

<p align="center">
  <img alt="PWA" src="https://img.shields.io/badge/PWA-inštalovateľná-ffd60a?style=flat-square&labelColor=141414">
  <img alt="Offline" src="https://img.shields.io/badge/offline-po_prvom_spustení-ffd60a?style=flat-square&labelColor=141414">
  <img alt="AI" src="https://img.shields.io/badge/AI-CLIP_·_WebGPU-ffd60a?style=flat-square&labelColor=141414">
  <img alt="Súkromie" src="https://img.shields.io/badge/fotky-neopúšťajú_počítač-ffd60a?style=flat-square&labelColor=141414">
</p>

---

**Photo Sorter** vezme priečinok plný neporiadku (fotky z mobilu, screenshoty, memy z WhatsAppu, bločky, kópie kópií) a roztriedi ho do prehľadných priečinkov podľa obsahu a dátumu. Všetko beží **lokálne v prehliadači**. Žiadny server, žiadny upload, žiadne konto.

<p align="center">
  <img src="docs/screenshot.png" alt="Photo Sorter – roztriedené fotky" width="860">
</p>

## ✨ Čo vie

| | |
| --- | --- |
| 🧠 **AI triedenie** | CLIP (transformers.js) rozpozná, čo je na fotke: selfie, rodina, jedlo, cestovanie, príroda, doklady… Beží na **WebGPU**, inak automaticky na WASM. |
| 🎛️ **Vlastné kategórie** | Kategórie aj ich textové prompty si upravíš v Nastaveniach. Pripravená je aj sada pre eventy: stage a svetlá, publikum, DJ pult, technika, backstage, plagáty. |
| 📱 **Screenshoty** | AI + heuristiky: PNG, chýbajúci EXIF fotoaparátu, rozlíšenie displeja, „Screenshot“ v názve. Vnútri sa delia na podpriečinky: **názvy skladieb, DJ tipy, AI tipy**, chaty, banka, nákupy, mapy, lístky, kód… |
| 🔤 **Čítanie textu (OCR)** | Tesseract prečíta text zo screenshotov a videí priamo v prehliadači. Rozhoduje podľa kľúčových slov, ktoré si upravíš v Nastaveniach, a podľa názvu appky v súbore (Samsung, Xiaomi). |
| 🎬 **Videá a TikToky** | `mp4`, `mov`, `webm`… sa triedia podľa záberov a titulkov v obraze do tém: DJ tipy, AI tipy, hudba, recepty, cvičenie, návody… Zvuk sa neanalyzuje. |
| 👯 **Duplikáty** | Presné kópie (SHA-256) aj takmer rovnaké fotky (perceptual hash + CLIP). Ponechá najkvalitnejšiu verziu a ukáže, koľko GB ušetríš. |
| 📷 **Čím bolo fotené** | Z EXIF rozpozná telefón alebo fotoaparát (aj Samsung kódy ako `SM-S918B` → Galaxy S23) a objektív. Fotky bez údajov odhadne podľa názvu (WhatsApp, screenshot…). Dá sa triediť aj do priečinkov `Fotoaparát/…`. |
| 📅 **Podľa dátumu** | EXIF → dátum v názve súboru → dátum zmeny. Fotky zoskupí do eventov podľa časových medzier (`RRRR-MM-DD`). |
| 🍏 **HEIC z iPhonu** | Dekóduje sa cez libheif (WebAssembly), Chrome to sám nevie. |
| 🔍 **Vyhľadávanie** | Stlač <kbd>/</kbd> a napíš „torta“, „pes“ alebo „svetlá na stage“. Nájde najpodobnejšie fotky a hľadá aj v texte prečítanom zo screenshotov a videí. |
| 🚀 **Desaťtisíce fotiek** | Web Workery, dávkové spracovanie, pauza a pokračovanie. Výsledky sa ukladajú do IndexedDB, takže ďalšie spustenie je rýchle. |
| 🛡️ **Bezpečný výstup** | Najprv náhľad bez zápisu, potom zápis do **nového** priečinka. Predvolene kopíruje, originály nemaže a nič neprepíše. Pribudne aj CSV report. |
| 🌗 **Svetlý aj tmavý režim** | Podľa systému alebo ručne. |

## 🧭 Ako to funguje

1. **Vybrať priečinok**: appka rekurzívne nájde fotky (`jpg`, `png`, `webp`, `heic`) a videá (`mp4`, `mov`, `webm`…).
2. **Roztriediť**: fotky odlietajú z gule do kariet priečinkov. Prvýkrát sa stiahne AI model (raz, potom je v cache).
3. **Náhľad a zápis**: vyberieš štruktúru `Kategória/…`, `Dátum/…`, `Kategória/Dátum/…` alebo `Fotoaparát/…`, skontroluješ ju a zapíšeš do nového priečinka.

```
Roztriedené/
├── Cestovanie/
│   ├── 2024-08-10/
│   └── 2024-08-12/
├── Rodina a priatelia/
│   └── 2024-05-01/
├── Screenshoty/
│   ├── AI tipy/
│   ├── DJ tipy/
│   └── Názvy skladieb/
├── Videá/
│   ├── AI tipy/
│   └── DJ tipy/
├── _Duplikáty/
└── photo-sorter-report-2024-11-21.csv
```

## 🌐 Podporované prehliadače

| Chrome / Edge (Windows, macOS) | Firefox | Safari |
| :---: | :---: | :---: |
| ✅ | ❌ | ❌ |

Appka potrebuje File System Access API, ktoré majú len prehliadače na báze Chromium. Musí bežať cez **HTTPS** alebo `localhost`.

## 💻 Spustenie lokálne

Potrebuješ [Node.js](https://nodejs.org) 20+.

```bash
git clone https://github.com/davidbabjarcik/photo-sorter.git
cd photo-sorter
npm install
npm run dev
```

Otvor **http://localhost:5173** v Chrome alebo Edge.

| Príkaz | Čo robí |
| --- | --- |
| `npm run dev` | vývojový server |
| `npm run build` | produkčný build do `dist/` |
| `npm run app` | spustí desktopovú appku bez balenia |
| `npm run app:mac` | zostaví appku pre macOS do `release/` |
| `npm run preview` | spustí produkčný build na `localhost:4173` |
| `npm run synology:zip` | ZIP na nahratie na Synology ([návod](SYNOLOGY.md)) |
| `npm run synology:copy -- <cieľ>` | build a kopírovanie priamo na NAS |

## 🖥️ Aplikácia pre macOS

Tá istá appka vo vlastnom okne, bez prehliadača (Mac s čipom Apple).

**[⬇️ Stiahnuť najnovšiu verziu](https://github.com/davidbabjarcik/photo-sorter/releases/latest)** (súbor `.dmg`)

Alebo si ju zostav:

```bash
npm install
npm run app:mac
```

Inštalátor vznikne v `release/`. Otvor `.dmg` a presuň Photo Sorter do Aplikácií. Appka nie je podpísaná certifikátom Apple, takže na inom Macu ju treba pri prvom spustení povoliť v *Nastavenia systému → Súkromie a bezpečnosť → Napriek tomu otvoriť*.

## 🚀 Nasadenie

- **GitHub Pages**: po každom pushi do `main` sa appka automaticky nasadí na **https://davidbabjarcik.github.io/photo-sorter/**.
- **Synology NAS**: pozri [SYNOLOGY.md](SYNOLOGY.md).
- **Akýkoľvek statický hosting**: nahraj obsah `dist/`. Cesty sú relatívne, takže funguje aj v podpriečinku.

## 🔒 Súkromie

- Fotky, videá, náhľady, prečítaný text a AI embeddingy zostávajú **v tvojom prehliadači** (IndexedDB). Vymažeš ich v Nastaveniach.
- Z internetu sa sťahuje iba AI model z Hugging Face, a to raz. Dáta na čítanie textu sú súčasťou appky.
- Žiadna analytika, žiadne cookies, žiadny backend.

## 🧩 Technológie

[Vite](https://vite.dev) · [transformers.js](https://github.com/huggingface/transformers.js) + [CLIP](https://huggingface.co/Xenova/clip-vit-base-patch32) · [ONNX Runtime Web](https://onnxruntime.ai) · [Tesseract.js](https://github.com/naptha/tesseract.js) · [exifr](https://github.com/MikeKovarik/exifr) · [libheif-js](https://github.com/catdad-experiments/libheif-js) · [idb](https://github.com/jakearchibald/idb) · [vite-plugin-pwa](https://vite-pwa-org.netlify.app)

<details>
<summary><b>Štruktúra projektu</b></summary>

| Súbor | Účel |
| --- | --- |
| `src/main.js` | UI, stav, dialógy, vyhľadávanie |
| `src/engine.js` | orchestrácia: pool workerov, CLIP, cache, pauza |
| `src/workers/process.worker.js` | SHA-256, EXIF, rozmery, náhľad, dHash, HEIC |
| `src/workers/clip.worker.js` | CLIP embeddingy (WebGPU / WASM) |
| `src/classify.js` | zero-shot klasifikácia, heuristiky screenshotov, dátum |
| `src/subtypes.js` | typy screenshotov a témy videí (text, appka v názve, CLIP) |
| `src/ocr.js` | čítanie textu (Tesseract) |
| `src/video.js` | zábery z videa, dátum nakrútenia, odtlačok |
| `src/dupes.js` | presné a takmer rovnaké duplikáty |
| `src/output.js` | eventy, plán (dry run), zápis, CSV report |
| `src/settings.js` | predvolené kategórie a prompty |
| `src/ball.js` | animovaná guľa z náhľadov |
| `electron/main.mjs` | okno desktopovej appky, menu, oprávnenia |
| `scripts/synology.mjs` | ZIP a kopírovanie na Synology |

</details>

<details>
<summary><b>Testovací priečinok (vývoj)</b></summary>

Vo vývojovom režime otvor `http://localhost:5173/?demo` a klikni *Načítať testovací priečinok*. Súbory z `dev-fixtures/` (zoznam v `dev-fixtures/manifest.json`) sa skopírujú do súkromného úložiska prehliadača (OPFS) a výstup sa zapíše tiež tam. Priečinok `dev-fixtures/` nie je v gite, vlož doň vlastné testovacie fotky.

</details>
