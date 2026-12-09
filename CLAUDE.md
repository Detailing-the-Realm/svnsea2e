## Battaglie Navali (Manuale Base, cap. 07 Navigazione)

Le regole navali sono implementate **nativamente** nel sistema. Non si integra `causodes-shipcombat-core`, che è un motore di combattimento spaziale (d100, scudi, power cores) con licenza GPL-3.0. Il manuale vince su qualsiasi altra fonte: non aggiungere meccaniche che il cap. 07 non ha.

### Cosa dice il manuale
- **Una battaglia navale è una normale Sequenza d'Azione:** Approcci, Tratto + Abilità, Incrementi (10+), iniziativa per numero di Incrementi. Non esiste un'iniziativa navale separata, né d20 o punti azione.
- **Traccia della nave:**
  - 5 Colpi = 1 Colpo Critico (6 per un'Origine Castille);
  - 4 Colpi Critici (5 con il Background Battaglia Famosa) = **Danneggiata**;
  - il Colpo successivo **affonda** la nave;
  - una nave Danneggiata non spara e non previene i Colpi.
- **Ciurme:** l'Equipaggio è 10 (+5 per Eisen), diviso in Ciurme che agiscono come Squadre di Bruti a fine Round. Una Ciurma tira dadi pari alla Forza e spende tutti gli Incrementi su un bersaglio: 1 Incremento = 1 Colpo o 1 Ferita. Ogni Ferita subita toglie 1 di Forza.
- **Cosa il manuale non ha:**
  - Classi/taglie con statistiche: sono solo estetiche.
  - Danni separati a vele, sartiame o scafo: timone, albero e mitraglia sono Conseguenze **narrative**.
  - Speronamento, tabelle dei danni critici, movimento, vento.
- **Ruoli a bordo** (Capitano, Nostromo, Cannoniere…): sono solo narrativi. Gli Eroi tirano con i propri Tratti e Abilità.
- **Origini, Background e Avventure:** sono bonus situazionali che decide il GM (dadi bonus, Ricchezza, Carico). Sono automatizzati solo la traccia (Castille, Battaglia Famosa) e il +1 delle Avventure di combattimento, come opzione nel dialogo della Ciurma.

### Dove sta il codice
- **Regole pure** in `src/actor/rules.js`: `shipTrack`, `shipDerived`, `shipHitsUpdate`, `crewWoundsUpdate`.
- **Modello** in `src/actor/models/shipModel.js`: `wounds` = Colpi, `dwounds` = Colpi Critici, più `crews` e `sunk`.
- **Azione della Ciurma e Colpi sulla nave** in `src/wounds-chat.js` (`crewAttack`, `resolveWounds`). La card delle Ferite viene risolta sul client del GM. Per una nave gli Incrementi di prevenzione li spende il PG del richiedente.

### UI
Usa solo i design token `--ss-*` (`src/assets/utils/_tokens.scss`): pergamena `#F4EFE6`, oceano `#1B365D`, oro `#C5A059`, cremisi `#8B2635`. `npm run check:design` deve passare.

### Compatibilità
Il sistema richiede Foundry v14 (ApplicationV2, `CONFIG.queries`, DialogV2).


### Scenario E2E Obbligatorio: Battaglie Navali (regole native 7th Sea 2e)
- **File Target:** `tests/e2e/naval-combat.e2e.js` (Playwright usa `*.e2e.js`: il suffisso `*.spec.js` è di Jest).
- **Esecuzione:** `npm run test:e2e -- tests/e2e/naval-combat.e2e.js`. Il mondo `svnsea2e-test` deve essere già avviato (`FOUNDRY_URL`, `FOUNDRY_PASSWORD`). Nessuno deve essere collegato come Gamemaster. Foundry serve `dist`: ricompila prima di lanciare il test.
- **Setup Ambiente di Test (Isolato e Pulito):**
  - Creare via API Foundry (`page.evaluate`) una Scena temporanea di test (es. `Test Naval Battle Scene`), due attori Nave (`Actor` di tipo `ship`, es. *Galeone Castigliano* e *Brigantino della Fratellanza*) con relativi Token posizionati sulla scena, e almeno un Personaggio assegnato come Capitano/Cannoniere.
  - Al termine del test (`test.afterAll` / `finally`), eliminare tutti gli attori, token, combattimenti e la scena temporanea per non sporcare il mondo Foundry locale.
- **Asserzioni Critiche da Verificare:**
  1. **Avvio Combattimento Navale:** Apertura dell'HUD navale del sistema (`CombatHud`) senza errori né warning di deprecazione in console (`console.error` / `pageerror` / `deprecated`).
  2. **Ordine di Iniziativa a Incrementi (Raises):** Esecuzione del tiro di iniziativa/approccio per entrambe le navi e verifica che il `CombatTracker` ordini i turni in base agli **Incrementi (10+)** ottenuti e NON tramite d20.
  3. **Manovra / Bordata & Calcolo Danni:** Azione di una Ciurma (es. bordata di cannoni), verifica del rendering della Chat Card con gli Incrementi spesi e dell'aggiornamento di **Colpi / Colpi Critici / Forza della Ciurma** sull'attore bersaglio.
  4. **Visual Regression:** Cattura screenshot della scena con le due navi, l'HUD navale del sistema e la Chat Card della bordata in `tests/screenshots/naval-combat-*.png`.

## Standard Tecnici Obbligatori: Compatibilità Foundry VTT v14

### 1. Architettura UI & ApplicationV2 (Eliminazione API Deprecate v11/v12)
- **ApplicationV2:** Tutte le nuove finestre, schede (`ActorSheetV2`, `ItemSheetV2`), finestre delle carte (`CardsConfig` / `CardHand` custom) e dialoghi devono estendere `foundry.applications.api.ApplicationV2` combinata con `foundry.applications.api.HandlebarsApplicationMixin`.
- **Niente jQuery (`html.find` vietato):** Nei listener e nel ciclo di vita `_onRender(context, options)`, usa esclusivamente DOM nativo (`this.element.querySelector`, `this.element.querySelectorAll`, `addEventListener`) e la mappa dichiarativa `DEFAULT_OPTIONS.actions` di ApplicationV2 (`data-action="..."`).
- **Struttura DOM & CSS ApplicationV2:** Incapsula gli stili tenendo conto del wrapper nativo `.application` e `.window-content` di ApplicationV2, evitando selettori legacy basati su `.app.window-app`.

### 2. DataModel, Combat & Audio API v14
- **DataModel:** Usa `foundry.abstract.TypeDataModel` e `foundry.data.fields` per eventuali estensioni ai dati di Navi, Vantaggi o Arcani.
- **Combat & Iniziativa:** Usa i metodi aggiornati di `Combat` e `Combatant` v14 per impostare `initiative` in base agli Incrementi (Raises), rispettando la reattività della sidebar `CombatTracker` v14.
- **Audio:** Usa esclusivamente il namespace completo `foundry.audio.AudioHelper.play(...)` (mai il globale deprecato `AudioHelper`).

### 3. Compendium Packs & JournalEntry v14
- **Manifest (`module.json` / `system.json`):** Dichiara `"compatibility": { "minimum": "14", "verified": "14" }`.
- **JournalEntry & Pagine v14:** Per i compendi di documentazione (`type: "JournalEntry"`), struttura i dati secondo lo schema `JournalEntryPage` v14 (`type: "text"`, `text.format: 1`, `text.content`) con supporti nativi per il pacchettamento LevelDB (`@foundryvtt/foundryvtt-cli` / `fvtt package pack`) o popolazione sicura tramite `JournalEntry.create` / `pack.importDocument`.

## Specifiche Funzionali & UX: Suggeritore Creazione Personaggio (7th Sea 2e — Foundry v14)

### 1. Posizionamento & Interfaccia (ApplicationV2)
- **Trigger UI:** Aggiungi un pulsante tematico nell'header o nella barra di creazione della Scheda Personaggio (es. `[data-action="suggest-build"]` con icona FontAwesome `fa-compass` o `fa-wand-magic-sparkles` e label *"Suggerisci Valori"*).
- **Architettura Foundry v14:** Implementa l'azione tramite `DEFAULT_OPTIONS.actions` di `ApplicationV2` / `ActorSheetV2` (usando `foundry.applications.api.DialogV2` per l'eventuale finestra di anteprima/conferma, mai `Dialog` v1 o jQuery).

### 2. Logica Regolistica di Suggerimento (7th Sea 2nd Edition)
- **Consapevolezza del Contesto (Context-Aware):**
  - Se il giocatore ha già selezionato una **Nazione** (es. Castiglia, Montaigne, Vodacce, Avalon, Eisen, Ussura, Vesten, Sarmatia) e/o uno o due **Background**, il suggeritore deve **rispettarli** e calcolare i punti residui secondo le regole ufficiali di creazione:
    - **5 Tratti (Vigore, Grazia, Risolutezza, Acume, Panache):** Partenza a `2` in tutti i Tratti, `+1` dal bonus della Nazione scelta, più **2 punti liberi** distribuiti in modo coerente con l'archetipo/Background selezionato (o bilanciati se non ancora scelti, max `4` alla creazione).
    - **Abilità (Skills):** Assegnazione dei gradi derivati dai Background scelti più **10 punti Abilità** distribuiti sugli ambiti chiave dell'archetipo (portando almeno 2-3 abilità core a grado `3` per sbloccare il bonus d'esplosione dei dadi).
    - **Vantaggi (Advantages):** Suggerimento di Vantaggi coerenti con l'archetipo (es. *Accademia di Scherma* per un Duellante, *Stregoneria* se ha il background adeguato, *Senso del Pericolo*, ecc.) entro il budget di **5 punti Vantaggio** (tenendo conto dei Vantaggi già inclusi nei Background).
- **Anteprima non Distruttiva (`DialogV2`):**
  - Prima di sovrascrivere i dati dell'Attore, mostra una finestra compatta `DialogV2` con il riepilogo dei valori suggeriti (con possibilità di scegliere un archetipo rapido se non ci sono Background: *Duellante / Spadaccino*, *Cortigiano / Diplomatico*, *Esploratore / Marinaio*, *Studioso / Investigatore*) e i pulsanti **"Applica alla Scheda"** o **"Rigenera Variante"**.