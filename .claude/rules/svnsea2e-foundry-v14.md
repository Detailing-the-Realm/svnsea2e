---
paths:
  - "src/**"
  - "tests/**"
  - "public/system.json"
---

# svnsea2e: Foundry VTT v14 e 7th Sea 2e

Questa regola vale per ogni agente ECC che lavora su questa repository (`architect`, `planner`, `tdd-guide`, `code-reviewer`, `e2e-runner`…). Se la regola e `CLAUDE.md` non coincidono, vince `CLAUDE.md`. Su qualsiasi meccanica di gioco vince il Manuale Base (cap. 04 Azione e cap. 07 Navigazione).

## 1. Solo Foundry v14

- Target: solo Foundry VTT v14 (`system.json` → `compatibility.minimum: "14"`). Non scrivere shim per v12 o v13.
- **Dati:** usa `foundry.abstract.TypeDataModel` con `foundry.data.fields.*`, registrati in `CONFIG.Actor.dataModels` / `CONFIG.Item.dataModels` e in `documentTypes` di `public/system.json`. Non usare `template.json`: non esiste e non va ricreato.
- **UI:** usa `HandlebarsApplicationMixin(ActorSheetV2 | ItemSheetV2 | ApplicationV2)` con `DEFAULT_OPTIONS.actions` e `data-action`. I dialoghi passano per `foundry.applications.api.DialogV2`.
- **Vietato:**
  - jQuery: `html.find`, `$(...)`, `activateListeners`. Nel `_onRender` usa solo il DOM nativo.
  - `Dialog` v1 e `getData`.
  - Hook `renderChatMessage`: usa `renderChatMessageHTML`, che riceve un `HTMLElement`.
- **Altre API v14:**
  - audio solo con `foundry.audio.AudioHelper.play`;
  - per i messaggi `messageMode`, non `rollMode`;
  - `foundry.applications.handlebars.loadTemplates`.
- **Stile:** solo i token `--ss-*` di `src/assets/utils/_tokens.scss`. `npm run check:design` deve passare.
- **Iniziativa:** il valore di `Combatant.initiative` è il numero di Incrementi. L'ordine segue `compareInitiative` (`src/actor/rules.js`). Non usare mai una formula d20.

## 2. Meccaniche 7th Sea 2e, non 1e

- **Niente 1e:** niente Roll & Keep, nessun TN, nessun `XkY`.
- **Tiro:** un pool di `Xd10` con X = Tratto + Abilità + bonus (`computePool`). I dadi si raggruppano in somme:
  - una somma di **10** vale 1 Incremento;
  - con Abilità ≥ 4 si possono comporre somme di **15** per 2 Incrementi;
  - con Abilità 5 i 10 esplodono.
- **Riuso:** la logica dei gruppi sta già in `src/roll/` (`parseGroups`, `findBestPartition`). Riusala e non riscriverla.
- **Punti:**
  - i **Punti Eroe** sono degli Eroi, non della nave. Non creare un campo "Punti Eroe della nave";
  - i **Punti Pericolo** sono del GM (`ActorSheetSS2eDangerPts`).
- **Battaglia navale:** è una normale Sequenza d'Azione (cap. 07):
  - Approccio, Tratto + Abilità dell'Eroe, iniziativa per Incrementi;
  - traccia della nave: 5 Colpi = 1 Colpo Critico (6 per Castille); 4 Critici (5 con Battaglia Famosa) = Danneggiata; il Colpo successivo la affonda;
  - le Ciurme agiscono come Squadre di Bruti a fine Round: 1 Incremento = 1 Colpo o 1 Ferita, e ogni Ferita toglie 1 di Forza.
- **Non implementare** (il manuale non le ha):
  - danni separati a Scafo, Vele e Sartiame;
  - tabelle dei critici;
  - distanza o movimento in Incrementi, vento;
  - speronamento;
  - propagazione degli incendi;
  - una sottosequenza di abbordaggio con regole proprie (l'abbordaggio è un normale combattimento con Bruti e Ciurme).

  Timone, albero e incendio sono Conseguenze o Opportunità **narrative** del GM. Se una richiesta chiede una di queste meccaniche, fermati e segnalalo all'utente prima di scrivere codice.

## 3. TDD obbligatorio (`tdd-guide`)

- Ogni funzione di regole va in `src/actor/rules.js`, o in un modulo puro accanto. È pura: niente `game`, niente `foundry`. Va scritta **prima con un test Jest che fallisce** (`*.spec.js` accanto al file), poi implementata.
- Servizi coperti:
  - traccia della nave (`shipTrack`, `shipDerived`, `shipHitsUpdate`);
  - Ferite alla Ciurma (`crewWoundsUpdate`);
  - prevenzione dei Colpi con gli Incrementi (`takeWounds`);
  - conteggio degli Incrementi (`parseGroups`, `findBestPartition`);
  - ordine di iniziativa (`compareInitiative`);
  - spesa degli Incrementi della Ciurma (`crewAttack` in `src/wounds-chat.js`).
- **Comandi:**
  - unit: `npm test`;
  - lint: `npm run lint`;
  - design: `npm run check:design`;
  - E2E: `npm run test:e2e -- tests/e2e/naval-combat.e2e.js`, con Foundry v14 avviato. Lo scenario e i prerequisiti sono descritti in `CLAUDE.md`.
- **Nomi dei file:**
  - Jest usa `*.spec.js`, Playwright `*.e2e.js`;
  - gli screenshot vanno in `tests/screenshots/naval-combat-*.png`.
- Un bug si corregge con un test che lo riproduce, poi con la correzione nella funzione condivisa, non nel chiamante.
