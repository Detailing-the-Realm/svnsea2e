# Mappe e scene: fonti, licenze, attribuzioni

Fonti controllate il 30/11/2026. Prezzi e compatibilità possono cambiare: ricontrolla prima di un rilascio.

## Regola del sistema

**Nessuna immagine di terzi è inclusa nel pacchetto.**

Il sistema contiene:
- l'Atlante (pagine di diario brevi, scritte da noi, con il rimando al Manuale Base, cap. 2);
- la scena "Théah" senza sfondo, con i segnaposti;
- la finestra **Importa Mappa** (directory Scene, solo GM).

Ogni GM scarica e importa le immagini da solo.

Il motivo sta nella Fan Material Policy di Chaosium (rev. 13/10/2023), punto 5. La policy dice che *"Software, apps, and virtual tabletops (VTTs) … are not included in the Fan Material policy"*. Per questi strumenti serve la [Commercial License](https://www.chaosium.com/commercial-licensing/). La policy permette di usare le mappe pubblicate su chaosium.com, ma senza modificarle e con «© Chaosium Inc» accanto all'immagine. Non permette di inserirle in un VTT.

## Mappa del mondo (Chaosium)

| Risorsa | Link | Note |
|---|---|---|
| Map of Théah (PDF) | [download](https://www.chaosium.com/content/FreePDFs/7th%20Sea/7th%20Sea%20-%20Map%20of%20Th%C3%A9ah.pdf), elencata in [Core Rulebook 2e PDF](https://www.chaosium.com/7th-sea-core-rulebook-second-edition-pdf) | Una pagina con un'immagine da 2453×1589 px, senza testo selezionabile |
| Sfondi per il gioco online | [7th Sea online play](https://chaosium.com/7th-sea-online-play): Nighttime Row, Sailing at Sunset, The Key, Thaeh | Presentati come sfondi virtuali; importali con il preset "Scena di attesa" |
| Scheda personaggio | [PDF](https://www.chaosium.com/content/FreePDFs/7th%20Sea/7th%20Sea%20Character%20Sheet.pdf) | |

Procedura:
1. `pip install pymupdf pillow`, poi `python tools/convert-map.py --download -o theah.webp`. Il risultato è un WebP di 2453×1589 px, circa 0,7 MB.
2. Carica `theah.webp` nella cartella Data di Foundry, per esempio `svnsea2e-maps/`. Fuori dalla cartella del sistema, l'immagine sopravvive agli aggiornamenti.
3. Scene → **Importa Mappa** → scegli l'immagine → **Installa l'Atlante di Théah**.

L'installazione importa il diario e la scena mantenendo gli ID, perché le Note puntano alle pagine per ID. Aggiunge anche il credito «Map of Théah © Chaosium Inc.» in un angolo. I giocatori vedono i segnaposti solo se il GM dà loro il permesso di Osservatore sul diario.

I segnaposti sono 11 capitali, 6 città, 10 porti e 9 mari, posizionati sui simboli della mappa ufficiale. Le rovine sillane non compaiono sulla mappa e quindi non hanno segnaposti.

## Moduli Foundry

| Pacchetto | ID | Prezzo | Compatibilità | Uso |
|---|---|---|---|---|
| Free Map & Content Pack – The MAD Cartographer | `mad-freecontent` | gratuito | v14.6.0, verificato 14 | `relationships.recommends`, facoltativo. Contenuto esclusivo Foundry, installabile solo dall'app. Usa direttamente le sue scene (Dockside Tavern, Whirlpool, Baker's Row, Warehouse) dal suo compendium: conservano muri, luci e audio |
| Pirate Cove – Map Pack (Walled), MmpApps | `mmp-pirate-map-pack-walled` | a pagamento (prezzo sul marketplace) | v1.0.0, verificato 14 | Solo un suggerimento. Dichiara l'uso di AI generativa |
| Baileywiki Free Maps Pack | `baileywiki-maps` | gratuito | non disponibile | Scartato |
| 7th Sea 2e (Unofficial), chew827 | `svnsea2e` | gratuito | v4.0.0, verificato 13.341 | È l'upstream di questo repository (stesso ID) |

## Archivi di immagini (da importare con Importa Mappa)

| Fonte | Licenza | Attribuzione da inserire |
|---|---|---|
| 2-Minute Tabletop | CC BY-NC 4.0: niente uso commerciale | "Map by 2-Minute Tabletop", licenza CC BY-NC 4.0 |
| Dyson Logos | Commerciale gratuita solo per le mappe in `dysonlogos.blog/maps/commercial-maps/`: verifica la singola mappa | "Maps by Dyson Logos" |
| BirdieMaps, Limithron (Patreon) | Licenza dell'autore, da verificare | come richiesto dall'autore |
| r/battlemaps | Licenza diversa per ogni autore | come richiesto dall'autore |

Le linee guida di Explorer's Society (DriveThruRPG) vanno lette a mano prima di usare quei materiali.

## Preset d'ambiente

Tutte le scene sono senza griglia (`grid.type = 0`, anche come default del sistema in `system.json`) e senza visione dei token.

| Preset | Oscurità | Luce globale |
|---|---|---|
| Mappa del mondo, Ponte di nave, Porto, Scena di attesa | 0 | sì |
| Sala da ballo | 0,1 | sì |
| Taverna, Cattedrale | 0,3 | sì |
| Vicoli di notte | 0,6 | no |
